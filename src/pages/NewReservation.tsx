import { useEffect, useMemo, useRef, useState } from "react";
import { listResources } from "../services/resources";
import { createReservation, listInUseNow } from "../services/reservation";
import { auth } from "../app/firebase";
import { toDayKey } from "../utils/time";

function getMinDateTimeLocal() {
  const now = new Date();
  now.setSeconds(0, 0); // zera segundos/millis
  const tzOffset = now.getTimezoneOffset(); // em minutos
  const local = new Date(now.getTime() - tzOffset * 60_000);
  return local.toISOString().slice(0, 16); // "YYYY-MM-DDTHH:MM"
}

type Recurso = {
  id: string;
  name: string;
  type?: string;        // "kit" | "lab" | etc
  active?: boolean;
  capacidade?: number;  // capacidade
  location?: string;    // localização / sala
  tags?: string[];      // ex: ["linux","projetor"]
};

export default function NewReservation() {
  const [allResources, setAllResources] = useState<Recurso[]>([]);
  const [inUseSet, setInUseSet] = useState<Set<string>>(new Set());
  const [resourceId, setResourceId] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [msg, setMsg] = useState("");
  const selectRef = useRef<HTMLSelectElement | null>(null);

  // valor mínimo permitido no input (momento atual)
  const minStart = useMemo(() => getMinDateTimeLocal(), []);

  // Carrega todos os recursos
  useEffect(() => {
    (async () => {
      const res = await listResources(true);
      setAllResources(res);
    })();
  }, []);

  // Busca “em uso agora” e atualiza a cada 30s (considera reservas que atravessam o dia)
  useEffect(() => {
    async function refresh() {
      const inUse = await listInUseNow(toDayKey(new Date()), Date.now());
      setInUseSet(inUse);
    }
    refresh();
    const id = setInterval(refresh, 30000);
    return () => clearInterval(id);
  }, []);

  // Continua usando inUseSet só para etiqueta visual
  const allResourcesWithStatus = useMemo(
    () => allResources.map((r) => ({ ...r, busy: inUseSet.has(r.id) })),
    [allResources, inUseSet]
  );

  function onPickResource(id: string) {
    setResourceId(id);
    setMsg("");
    // rola até o select pra pessoa ver que foi selecionado
    setTimeout(() => {
      selectRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      selectRef.current?.focus();
    }, 0);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user) return setMsg("Faça login.");

    const res = allResources.find((r) => r.id === resourceId);
    if (!res) return setMsg("Selecione um recurso válido.");

    if (!start || !end) return setMsg("Informe o horário de início e término.");

    const startDate = new Date(start);
    const endDate = new Date(end);
    const now = Date.now();

    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      return setMsg("Datas/horários inválidos.");
    }

    if (endDate <= startDate) {
      return setMsg("O horário de término deve ser depois do início.");
    }

    if (startDate.getTime() < now - 60_000) {
      return setMsg(
        "Não é possível criar reservas no passado. Escolha um horário a partir de agora."
      );
    }

    try {
      await createReservation({
        resourceId,
        resourceName: res?.name || "Recurso",
        ownerId: user.uid,
        ownerName: user.displayName || user.email || "Professor(a)",
        start: startDate,
        end: endDate,
      });
      setMsg("Reserva criada com sucesso!");
    } catch (err: any) {
      const raw = err?.message || "Erro ao criar reserva.";
      const lower = raw.toLowerCase();

      if (lower.includes("passad")) {
        setMsg("Não é possível criar reservas em horários passados.");
      } else if (lower.includes("conflito")) {
        setMsg(
          "Conflito de horário: já existe uma reserva ativa para este recurso nesse intervalo. Escolha outro horário."
        );
      } else {
        setMsg(raw);
      }
    }
  }

  return (
    <div style={{ padding: 24, display: "grid", gap: 24 }}>
      <h1>Nova reserva</h1>

      {/* ====== Cards dos recursos ====== */}
      <section>
        <h2 style={{ margin: "4px 0 12px" }}>Escolha um recurso</h2>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill,minmax(260px,1fr))",
            gap: 16,
          }}
        >
          {allResourcesWithStatus.map((r) => {
            const busy = r.busy;
            return (
              <div
                key={r.id}
                style={{
                  border: "1px solid #eee",
                  borderRadius: 12,
                  padding: 14,
                  background: "#fff",
                  boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
                  opacity: busy ? 0.9 : 1,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: 6,
                  }}
                >
                  <div style={{ fontWeight: 800, fontSize: 16 }}>{r.name}</div>
                  <span
                    style={{
                      padding: "2px 8px",
                      borderRadius: 999,
                      fontSize: 12,
                      fontWeight: 700,
                      border: "1px solid #e5e7eb",
                      background: busy ? "#fee2e2" : "#e7f5ff",
                      color: busy ? "#991b1b" : "#0b7285",
                    }}
                    title={
                      busy
                        ? "Em uso agora (você ainda pode reservar outro horário)"
                        : "Disponível"
                    }
                  >
                    {busy ? "Em uso" : "Livre"}
                  </span>
                </div>

                <div
                  style={{
                    fontSize: 13,
                    opacity: 0.85,
                    display: "grid",
                    gap: 4,
                  }}
                >
                  {r.type && (
                    <div>
                      <b>Tipo:</b> {r.type}
                    </div>
                  )}
                  {"capacidade" in r && r.capacidade !== undefined && (
                    <div>
                      <b>Capacidade:</b> {r.capacidade}
                    </div>
                  )}
                  {r.location && (
                    <div>
                      <b>Local:</b> {r.location}
                    </div>
                  )}
                  {Array.isArray(r.tags) && r.tags.length > 0 && (
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: 6,
                        marginTop: 4,
                      }}
                    >
                      {r.tags.map((t, i) => (
                        <span
                          key={i}
                          style={{
                            border: "1px solid #eee",
                            background: "#fafafa",
                            borderRadius: 999,
                            padding: "2px 8px",
                            fontSize: 12,
                          }}
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onPickResource(r.id)}
                  style={{
                    marginTop: 12,
                    width: "100%",
                    padding: "10px 12px",
                    borderRadius: 10,
                    border: "1px solid #0d6efd",
                    background: "#0d6efd",
                    color: "#fff",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                  title="Selecionar este recurso para reservar em outro horário"
                >
                  Reservar este
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* ====== Form (select + datas) ====== */}
      <form
        onSubmit={handleSubmit}
        style={{ display: "grid", gap: 12, paddingTop: 8, maxWidth: 520 }}
      >
        <label>
          Recurso
          <select
            ref={selectRef}
            value={resourceId}
            onChange={(e) => setResourceId(e.target.value)}
            required
            style={{
              width: "100%",
              padding: 8,
              borderRadius: 8,
              border: "1px solid #ddd",
            }}
          >
            <option value="">Selecione o recurso</option>
            {allResources.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Início
          <input
            type="datetime-local"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            required
            min={minStart}
            style={{
              width: "100%",
              padding: 8,
              borderRadius: 8,
              border: "1px solid #ddd",
            }}
          />
        </label>

        <label>
          Término
          <input
            type="datetime-local"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            required
            min={start || minStart}
            style={{
              width: "100%",
              padding: 8,
              borderRadius: 8,
              border: "1px solid #ddd",
            }}
          />
        </label>

        <button
          type="submit"
          disabled={!resourceId}
          style={{
            padding: "10px 14px",
            borderRadius: 10,
            border: "1px solid #198754",
            background: "#198754",
            color: "#fff",
            fontWeight: 800,
            width: 180,
            cursor: !resourceId ? "not-allowed" : "pointer",
          }}
        >
          Reservar
        </button>
        {msg && <p>{msg}</p>}
      </form>
    </div>
  );
}
