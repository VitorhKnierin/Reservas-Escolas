import { useEffect, useMemo, useState } from "react";
import { listAllReservations, ReservationDoc } from "../services/reservation";

function toMs(v: any | undefined) {
  if (typeof v === "number") return v;
  if (v && typeof v.toMillis === "function") return v.toMillis();
  return undefined;
}
function fmt(ms?: number) {
  if (ms == null) return "-";
  const d = new Date(ms);
  return d.toLocaleString();
}

export default function History() {
  const [rows, setRows] = useState<ReservationDoc[]>([]);
  const [resourceFilter, setResourceFilter] = useState<string>(""); // resourceId

  useEffect(() => {
    (async () => {
      const all = await listAllReservations();
      setRows(all);
    })();
  }, []);

  // Opções de recurso para o filtro (id -> name)
  const resourceOptions = useMemo(() => {
    const map = new Map<string, string>();
    rows.forEach((r) => map.set(r.resourceId, r.resourceName));
    return Array.from(map.entries()) // [id, name]
      .sort((a, b) => a[1].localeCompare(b[1]));
  }, [rows]);

  // Filtra linhas por recurso (se selecionado)
  const filtered = useMemo(() => {
    if (!resourceFilter) return rows;
    return rows.filter((r) => r.resourceId === resourceFilter);
  }, [rows, resourceFilter]);

  function exportPDF() {
    // Monta HTML simplificado para impressão/Salvar como PDF
    const title = resourceFilter
      ? `Histórico de Reservas — Recurso: ${(resourceOptions.find(([id]) => id === resourceFilter)?.[1]) || ""}`
      : "Histórico de Reservas — Todos os recursos";

    const tableRows = filtered
      .map((r) => {
        const endSafe =
          r.status === "returned"
            ? (toMs((r as any).returnedAt) ?? toMs(r.end) ?? r.start)
            : (toMs(r.end) ?? r.start);
        return `
          <tr>
            <td style="padding:6px;border-bottom:1px solid #eee">${escapeHtml(r.resourceName)}</td>
            <td style="padding:6px;border-bottom:1px solid #eee">${escapeHtml(r.ownerName)}</td>
            <td style="padding:6px;border-bottom:1px solid #eee">${fmt(r.start)}</td>
            <td style="padding:6px;border-bottom:1px solid #eee">${fmt(endSafe)}</td>
            <td style="padding:6px;border-bottom:1px solid #eee">${r.status}</td>
          </tr>`;
      })
      .join("");

    const html = `
<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(title)}</title>
    <style>
      body { font-family: system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif; padding: 24px; }
      h1 { font-size: 20px; margin: 0 0 10px; }
      .meta { color: #555; margin-bottom: 14px; }
      table { width: 100%; border-collapse: collapse; font-size: 12px; }
      th { text-align: left; border-bottom: 1px solid #ccc; padding: 6px; }
      @media print {
        button { display: none; }
      }
    </style>
  </head>
  <body>
    <h1>${escapeHtml(title)}</h1>
    <div class="meta">Gerado em: ${fmt(Date.now())} • Registros: ${filtered.length}</div>
    <table>
      <thead>
        <tr>
          <th>Recurso</th>
          <th>Usuário</th>
          <th>Início</th>
          <th>Término</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>${tableRows || `<tr><td colspan="5" style="padding:10px">Sem registros.</td></tr>`}</tbody>
    </table>
    <button onclick="window.print()" style="margin-top:16px;padding:8px 12px">Imprimir / Salvar em PDF</button>
  </body>
</html>`;

    const w = window.open("", "_blank");
    if (!w) return;
    w.document.open();
    w.document.write(html);
    w.document.close();
  }

  return (
    <div style={{ padding: 24, display: "grid", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 16, flexWrap: "wrap" }}>
        <h1 style={{ margin: 0 }}>Histórico de Reservas</h1>
        <span style={{ opacity: 0.7 }}>Todas as reservas de todos os usuários (admin)</span>
      </div>

      {/* Filtro por recurso */}
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <label>
          Recurso:&nbsp;
          <select
            value={resourceFilter}
            onChange={(e) => setResourceFilter(e.target.value)}
            style={{ padding: 8, borderRadius: 8, border: "1px solid #ddd", minWidth: 220 }}
          >
            <option value="">— Todos —</option>
            {resourceOptions.map(([id, name]) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </select>
        </label>

        <button
          onClick={exportPDF}
          style={{
            padding: "8px 12px",
            borderRadius: 8,
            border: "1px solid #111827",
            background: "#111827",
            color: "#fff",
            fontWeight: 700,
          }}
        >
          Baixar PDF
        </button>
      </div>

      {/* Tabela */}
      <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 6 }}>
        <thead>
          <tr>
            <th style={{ textAlign: "left", borderBottom: "1px solid #eee" }}>Recurso</th>
            <th style={{ textAlign: "left", borderBottom: "1px solid #eee" }}>Usuário</th>
            <th style={{ textAlign: "left", borderBottom: "1px solid #eee" }}>Início</th>
            <th style={{ textAlign: "left", borderBottom: "1px solid #eee" }}>Término</th>
            <th style={{ textAlign: "left", borderBottom: "1px solid #eee" }}>Status</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((r) => {
            const endSafe =
              r.status === "returned"
                ? (toMs((r as any).returnedAt) ?? toMs(r.end) ?? r.start)
                : (toMs(r.end) ?? r.start);
            return (
              <tr key={r.id}>
                <td style={{ borderBottom: "1px solid #f3f3f3" }}>{r.resourceName}</td>
                <td style={{ borderBottom: "1px solid #f3f3f3" }}>{r.ownerName}</td>
                <td style={{ borderBottom: "1px solid #f3f3f3" }}>{fmt(r.start)}</td>
                <td style={{ borderBottom: "1px solid #f3f3f3" }}>{fmt(endSafe)}</td>
                <td style={{ borderBottom: "1px solid #f3f3f3" }}>{r.status}</td>
              </tr>
            );
          })}
          {filtered.length === 0 && (
            <tr>
              <td colSpan={5} style={{ padding: 12 }}>
                Nada por aqui…
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

/** evitar XSS ao montar HTML do PDF */
function escapeHtml(s: string = "") {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
