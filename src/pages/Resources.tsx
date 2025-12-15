import { useState } from "react";
import { collection, doc, writeBatch } from "firebase/firestore";
import { db } from "../app/firebase";

type Parsed = {
  name: string;
  type: string;
  location: string;
  capacidade: number;
  active: boolean;
  tags: string[];
};

function toBool(v: string) {
  return /^(true|1|sim|s|yes|y)$/i.test(v.trim());
}

function cleanToken(t: string) {
  // remove aspas e espaços extras
  return t.replace(/^["']|["']$/g, "").trim();
}

function parseLine(line: string): Parsed | null {
  const raw = line.trim();
  if (!raw || raw.startsWith("#")) return null; // ignora comentários/linhas vazias

  // tenta ; primeiro, senão ,
  const sep = raw.includes(";") ? ";" : ",";
  const parts = raw.split(sep).map((s) => cleanToken(s));

  if (parts.length < 5) return null;

  const [name, type, location, capStr, activeStr, tagsStr = ""] = parts;

  // capacidade com vírgula decimal
  const capacidade = Number(capStr.replace(/\./g, "").replace(",", "."));
  const capOk = Number.isFinite(capacidade) ? capacidade : 0;

  const active = toBool(activeStr);

  const tags =
    tagsStr
      ?.split(/[\|,]/)
      .map((t) => cleanToken(t))
      .filter(Boolean) ?? [];

  return { name, type, location, capacidade: capOk, active, tags };
}

export default function Resources() {
  const [input, setInput] = useState<string>(
    `# name;type;location;capacidade;active;tags
"Lab 1";lab;"Bloco B, Sala 12";20;true;"computadores|projetor|linux"
Lab 2;lab;Bloco B, Sala 14;25;true;windows|projetor
Sala de Aula 101;sala;"Bloco A, 1º andar";40;true;tv|ar-condicionado
Sala de Reunião;sala;"Bloco C, Térreo";10;true;webcam|som
Kit de Informática 01;kit;Móvel;15;true;notebooks|roteador`
  );
  const [msg, setMsg] = useState("");
  const [preview, setPreview] = useState<Parsed[] | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  function buildPreview() {
    const lines = input.split(/\r?\n/);
    const parsed: Parsed[] = [];
    const errs: string[] = [];

    lines.forEach((ln, idx) => {
      const obj = parseLine(ln);
      if (!ln.trim() || ln.trim().startsWith("#")) return;
      if (!obj) {
        errs.push(`Linha ${idx + 1}: formato inválido (esperado 5+ campos).`);
        return;
      }
      if (!obj.name) errs.push(`Linha ${idx + 1}: "name" vazio.`);
      if (!obj.type) errs.push(`Linha ${idx + 1}: "type" vazio.`);
      if (!obj.location) errs.push(`Linha ${idx + 1}: "location" vazio.`);
      parsed.push(obj);
    });

    setPreview(parsed);
    setErrors(errs);
    setMsg(
      `Pré-visualização: ${parsed.length} item(ns). ` +
        (errs.length ? `Encontrados ${errs.length} erro(s).` : "Sem erros.")
    );
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMsg("Importando…");
    setErrors([]);

    const lines = input.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const parsed = lines
      .map(parseLine)
      .filter((v): v is Parsed => !!v);

    if (parsed.length === 0) {
      setMsg("Nada válido para importar. Verifique o formato das linhas.");
      setLoading(false);
      return;
    }

    try {
      const col = collection(db, "resources");

      // Limite de 500 por batch; uso 400 para margem
      const BATCH_LIMIT = 400;
      let batch = writeBatch(db);
      let count = 0;
      let commits = 0;

      for (const r of parsed) {
        // valida campos mínimos
        if (!r.name || !r.type || !r.location) continue;

        const ref = doc(col); // id automático
        batch.set(ref, {
          name: r.name,
          type: r.type,
          location: r.location,
          capacidade: r.capacidade,
          active: r.active,
          tags: r.tags,
        });
        count++;

        if (count % BATCH_LIMIT === 0) {
          await batch.commit();
          commits++;
          batch = writeBatch(db);
        }
      }
      if (count % BATCH_LIMIT !== 0) {
        await batch.commit();
        commits++;
      }

      setMsg(
        `Importado com sucesso: ${count} recurso(s) (${commits} commit${
          commits > 1 ? "s" : ""
        }).`
      );
      setPreview(null);
    } catch (err: any) {
      console.error(err);
      setMsg(`Erro ao importar: ${err?.message ?? String(err)}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ padding: 24, maxWidth: 900 }}>
      <h1>Cadastro em massa de recursos</h1>

      <p>
        <b>Formato por linha:</b>{" "}
        <code>name;type;location;capacidade;active;tags</code>
      </p>
      <ul>
        <li>Separador pode ser <code>;</code> ou <code>,</code>.</li>
        <li>
          <b>active</b>: aceita <code>true/1/sim/yes</code> (case-insensitive).
        </li>
        <li>Tags separadas por <code>|</code> ou <code>,</code>.</li>
        <li>Campos podem estar entre aspas.</li>
      </ul>

      <form onSubmit={handleImport} style={{ display: "grid", gap: 12 }}>
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          rows={12}
          style={{ width: "100%", fontFamily: "monospace" }}
        />

        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" onClick={buildPreview}>
            Pré-visualizar
          </button>
          <button type="submit" disabled={loading}>
            {loading ? "Importando…" : "Importar"}
          </button>
        </div>
      </form>

      {msg && <p style={{ marginTop: 8 }}>{msg}</p>}

      {errors.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <b>Erros:</b>
          <ul>
            {errors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      {preview && preview.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <b>Prévia ({preview.length}):</b>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left", borderBottom: "1px solid #ddd" }}>name</th>
                <th style={{ textAlign: "left", borderBottom: "1px solid #ddd" }}>type</th>
                <th style={{ textAlign: "left", borderBottom: "1px solid #ddd" }}>location</th>
                <th style={{ textAlign: "right", borderBottom: "1px solid #ddd" }}>capacidade</th>
                <th style={{ textAlign: "center", borderBottom: "1px solid #ddd" }}>active</th>
                <th style={{ textAlign: "left", borderBottom: "1px solid #ddd" }}>tags</th>
              </tr>
            </thead>
            <tbody>
              {preview.map((r, i) => (
                <tr key={i}>
                  <td style={{ borderBottom: "1px solid #f2f2f2" }}>{r.name}</td>
                  <td style={{ borderBottom: "1px solid #f2f2f2" }}>{r.type}</td>
                  <td style={{ borderBottom: "1px solid #f2f2f2" }}>{r.location}</td>
                  <td style={{ borderBottom: "1px solid #f2f2f2", textAlign: "right" }}>
                    {r.capacidade}
                  </td>
                  <td style={{ borderBottom: "1px solid #f2f2f2", textAlign: "center" }}>
                    {r.active ? "true" : "false"}
                  </td>
                  <td style={{ borderBottom: "1px solid #f2f2f2" }}>{r.tags.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
