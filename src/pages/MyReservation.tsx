import { useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../app/firebase";
import {
  cancelReservation,
  listUserReservations,
  markReturned,
  ReservationDoc,
} from "../services/reservation";

function fmt(dt?: number) {
  return dt ? new Date(dt).toLocaleString() : "—";
}
function fmtRange(start?: number, end?: number) {
  return `${fmt(start)} → ${fmt(end)}`;
}
function isBetween(start?: number, end?: number, now = Date.now()) {
  const s = typeof start === "number" ? start : 0;
  const e = typeof end === "number" ? end : s;
  return s <= now && now < e;
}

type Badge = { label: string; bg: string; color: string; border: string };

function derivedBadge(r: ReservationDoc, now: number): Badge {
  if (r.status === "canceled") {
    return { label: "cancelada", bg: "#fee2e2", color: "#991b1b", border: "#fecaca" };
  }
  if (r.status === "returned") {
    return { label: "entregue", bg: "#f3f4f6", color: "#374151", border: "#e5e7eb" };
  }
  const inUse = isBetween(r.start, r.end, now);
  if (inUse) {
    return { label: "em uso", bg: "#d1e7dd", color: "#0f5132", border: "#badbcc" };
  }
  const end = r.end ?? r.start;
  if (end <= now) {
    return { label: "pendente", bg: "#fef9c3", color: "#92400e", border: "#fde68a" };
  }
  return { label: "agendada", bg: "#dbeafe", color: "#1e40af", border: "#bfdbfe" };
}

export default function MyReservations() {
  const [rows, setRows] = useState<ReservationDoc[]>([]);
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState<number>(Date.now());

  async function loadFor(uid: string) {
    setLoading(true);
    try {
      const list = await listUserReservations(uid);
      setRows(list);
      setMsg("");
    } catch (e: any) {
      setMsg(e?.message || "Erro ao carregar reservas.");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      if (!u) {
        setRows([]);
        setMsg("Faça login.");
        setLoading(false);
        return;
      }
      loadFor(u.uid);
    });
    return () => unsub();
  }, []);

  // Atualiza “now” a cada 30s
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  async function onCancel(id: string) {
    if (!confirm("Confirmar cancelamento?")) return;
    await cancelReservation(id);
    setMsg("Reserva cancelada.");
    const u = auth.currentUser;
    if (u?.uid) await loadFor(u.uid);
  }

  async function onDeliver(id: string) {
    if (!confirm("Confirmar entrega do recurso?")) return;
    await markReturned(id);
    setMsg("Recurso entregue.");
    const u = auth.currentUser;
    if (u?.uid) await loadFor(u.uid);
  }

  const content = useMemo(() => {
    if (loading) return <p>Carregando…</p>;
    if (msg) return <p>{msg}</p>;

    return (
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr>
            <th style={{ textAlign: "left", borderBottom: "1px solid #eee" }}>Recurso</th>
            <th style={{ textAlign: "left", borderBottom: "1px solid #eee" }}>Período</th>
            <th style={{ textAlign: "left", borderBottom: "1px solid #eee" }}>Status</th>
            <th style={{ borderBottom: "1px solid #eee" }} />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const badge = derivedBadge(r, now);
            const canCancel = r.status === "active" && now < (r.start ?? 0);
            const isInUse = r.status === "active" && isBetween(r.start, r.end, now);
            const isPending = r.status === "active" && (r.end ?? r.start) <= now;

            return (
              <tr key={r.id}>
                <td style={{ borderBottom: "1px solid #f3f3f3" }}>
                  {r.resourceName}
                  {isInUse && (
                    <span
                      style={{
                        marginLeft: 8,
                        fontSize: 12,
                        fontWeight: 700,
                        padding: "2px 6px",
                        borderRadius: 8,
                        color: "#0f5132",
                        background: "#d1e7dd",
                        border: "1px solid #badbcc",
                      }}
                    >
                      Em uso agora
                    </span>
                  )}
                </td>
                <td style={{ borderBottom: "1px solid #f3f3f3" }}>
                  {fmtRange(r.start, r.end ?? r.start)}
                </td>
                <td style={{ borderBottom: "1px solid #f3f3f3" }}>
                  <span
                    style={{
                      padding: "2px 8px",
                      borderRadius: 999,
                      background: badge.bg,
                      color: badge.color,
                      border: `1px solid ${badge.border}`,
                      fontWeight: 700,
                      fontSize: 12,
                      textTransform: "uppercase",
                    }}
                  >
                    {badge.label}
                  </span>
                </td>
                <td style={{ borderBottom: "1px solid #f3f3f3", textAlign: "right" }}>
                  {canCancel && <button onClick={() => onCancel(r.id)}>Cancelar</button>}
                  {(isPending || isInUse) && (
                    <button onClick={() => onDeliver(r.id)} style={{ marginLeft: 8 }}>
                      Entregar
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
          {rows.length === 0 && (
            <tr>
              <td colSpan={4} style={{ padding: 12 }}>
                Nenhuma reserva.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    );
  }, [rows, loading, msg, now]);

  return (
    <div style={{ padding: 24 }}>
      <h1>Minhas Reservas</h1>
      {content}
    </div>
  );
}
