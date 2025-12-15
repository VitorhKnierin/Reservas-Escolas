import { useEffect, useMemo, useState } from "react";
import { listReservationsOverlappingDay, ReservationDoc } from "../services/reservation";
import { listResources } from "../services/resources";
import { toDayKey } from "../utils/time";
import { Link } from "react-router-dom";

/** ======= CONTROLES DE ESCALA ======= */
const UI = {
  dayStart: 7,
  dayEnd: 22,
  axis: { height: 44, tickWidth: 72, fontSize: 13 },
  row: {
    height: 54,
    barPadY: 8,
    barRadius: 10,
    border: "#e9e9ef",
    bg: "#fafafb",
    barBorder: "#19875455",         // em uso (verde) - borda
    barFill: "#19875422",           // em uso (verde) - fill
    barReturnedBorder: "#E0A80088", // devolvido (amarelo) - borda
    barReturnedFill: "#E0A80033",   // devolvido (amarelo) - fill
    now: "#ff4136",
  },
  agenda: { minHeight: 620, height: "calc(100vh - 240px)" },
  fonts: { title: 22, itemLabel: 15, rightInfo: 13 },
};
/** =================================== */

type Group<T> = Record<string, T[]>;
const FRESH_MIN = 15;

/* ===== Datas ===== */
const DT_OPTS: Intl.DateTimeFormatOptions = {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
};
const fmtDateTime = (ms: number) => new Date(ms).toLocaleString(undefined, DT_OPTS);

/** Converte Firestore Timestamp | number | undefined para ms */
function toMs(v: any | undefined): number | undefined {
  if (typeof v === "number") return v;
  if (v && typeof v.toMillis === "function") return v.toMillis();
  if (v instanceof Date) return v.getTime();
  return undefined;
}

/** Fim efetivo da reserva (considera retorno antecipado) em ms */
function endEffectiveMs(r: ReservationDoc): number {
  // Se devolvida, usa returnedAt (Timestamp do servidor) -> end -> start
  if (r.status === "returned") {
    const ret = toMs((r as any).returnedAt);
    if (ret) return ret;
  }
  const end = toMs(r.end);
  return end ?? r.start;
}

function pctFromMs(ms: number, day: Date) {
  const d = new Date(day);
  d.setHours(UI.dayStart, 0, 0, 0);
  const start = d.getTime();
  const end = start + (UI.dayEnd - UI.dayStart) * 3600000;
  return Math.max(0, Math.min(100, ((ms - start) / (end - start)) * 100));
}
function groupBy<T>(arr: T[], key: (x: T) => string): Group<T> {
  return arr.reduce((acc, cur) => ((acc[key(cur)] ||= []).push(cur), acc), {} as Group<T>);
}

export default function Dashboard() {
  const [reservas, setReservas] = useState<ReservationDoc[]>([]);
  const [resources, setResources] = useState<any[]>([]);
  const [now, setNow] = useState(Date.now());

  const day = useMemo(() => new Date(), []);
  const dayKey = useMemo(() => toDayKey(day), [day]);

  useEffect(() => {
    (async () => {
      const [rsv, res] = await Promise.all([
        // trás active + returned que sobrepõem o dia
        listReservationsOverlappingDay(day, { statuses: ["active", "returned"] }),
        listResources(true),
      ]);
      setReservas(rsv);
      setResources(res);
    })();

    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, [dayKey, day]);

  // métricas (ignora returned para "em uso")
  const usingNow = useMemo(
    () =>
      reservas.filter((r) => {
        if (r.status === "returned") return false;
        const e = endEffectiveMs(r);
        return r.start <= now && e > now;
      }),
    [reservas, now]
  );

  const freedRecently = useMemo(
    () =>
      reservas.filter((r) => {
        const e = endEffectiveMs(r);
        return e <= now && now - e <= FRESH_MIN * 60000;
      }),
    [reservas, now]
  );

  const byUser = useMemo(() => groupBy(reservas, (r) => r.ownerName || "Usuário"), [reservas]);
  const byRes = useMemo(() => groupBy(reservas, (r) => r.resourceId), [reservas]);

  const ticks = useMemo(() => {
    const a: number[] = [];
    for (let h = UI.dayStart; h <= UI.dayEnd; h++) a.push(h);
    return a;
  }, []);

  const resNameById = useMemo(
    () => Object.fromEntries(resources.map((r: any) => [r.id, r.name])),
    [resources]
  );

  // ✅ NOVO: recursos em uso agora sobem pra cima da lista da agenda
  const usingNowResourceIds = useMemo(() => {
    const s = new Set<string>();
    usingNow.forEach((r) => s.add(r.resourceId));
    return s;
  }, [usingNow]);

  const sortedResources = useMemo(
    () =>
      [...resources].sort((a, b) => {
        const aBusy = usingNowResourceIds.has(a.id) ? 1 : 0;
        const bBusy = usingNowResourceIds.has(b.id) ? 1 : 0;
        if (aBusy !== bBusy) return bBusy - aBusy; // em uso primeiro
        // fallback: ordena por nome pra ficar estável
        return String(a.name || "").localeCompare(String(b.name || ""));
      }),
    [resources, usingNowResourceIds]
  );

  return (
    <div
      style={{
        width: "100%",
        maxWidth: "1500px",
        margin: "0 auto",
        marginLeft: "10px",
        padding: "24px 40px",
        display: "grid",
        gap: 20,
      }}
    >
      <h1>Reservas — Painel</h1>

      {/* KPIs */}
      <div
        style={{
          display: "grid",
          gap: 12,
          gridTemplateColumns: "repeat(auto-fit, minmax(220px,1fr))",
        }}
      >
        <Card
          title="Recursos movimentados hoje"
          value={new Set(reservas.map((r) => r.resourceId)).size}
        />
        <Card title="Usando agora" value={usingNow.length} />
        <Card title={`Liberados há ${FRESH_MIN} min`} value={freedRecently.length} />
      </div>

      {/* 2 colunas: esquerda (agenda) | direita (usuários + notícias) */}
      <div
        style={{
          display: "grid",
          gap: 56,
          gridTemplateColumns: "1.8fr 1.1fr",
          alignItems: "start",
        }}
      >
        {/* COLUNA ESQUERDA — AGENDA (por recurso) */}
        <section>
          <h2 style={{ margin: "8px 0 12px", fontSize: UI.fonts.title }}>
            Agenda do Dia (por recurso)
          </h2>
          <TimeAxis ticks={ticks} />
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 18,
              height: UI.agenda.height,
              minHeight: UI.agenda.minHeight,
              overflowY: "auto",
              padding: 14,
              paddingRight: 8,
              border: "1px solid #f0f0f0",
              borderRadius: 14,
              background: "#fff",
            }}
          >
            {sortedResources.map((r) => {
              const items = (byRes[r.id] || []).sort((a, b) => a.start - b.start);
              return (
                <div key={r.id} style={{ width: "100%" }}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontWeight: 700,
                      fontSize: UI.fonts.itemLabel,
                      marginBottom: 6,
                    }}
                  >
                    <span>{r.name}</span>
                    <span style={{ opacity: 0.6, fontSize: UI.fonts.rightInfo }}>
                      {r.type} • cap: {r.capacidade ?? "-"}
                    </span>
                  </div>
                  <Track>
                    {items.map((x) => {
                      const endPlanned = toMs(x.end) ?? x.start;
                      const endEff = endEffectiveMs(x); // horário real (usa returnedAt quando houver)
                      const left = pctFromMs(x.start, day);

                      // 👉 se devolvida, para a barra no endEff; senão, vai até o fim planejado
                      const isReturned = x.status === "returned" || now >= endEff;
                      const rightMs = isReturned ? endEff : endPlanned;
                      const width = Math.max(1, pctFromMs(rightMs, day) - left);

                      return (
                        <Bar
                          key={x.id}
                          left={`${left}%`}
                          width={`${width}%`}
                          title={`${x.ownerName} • Retirada: ${fmtDateTime(
                            x.start
                          )} — Devolução: ${fmtDateTime(endEff)}`}
                          returned={isReturned}
                        />
                      );
                    })}
                    <NowLine left={`${pctFromMs(now, day)}%`} />
                  </Track>
                </div>
              );
            })}
            {resources.length === 0 && (
              <div style={{ opacity: 0.7 }}>Sem recursos cadastrados.</div>
            )}
          </div>
        </section>

        {/* COLUNA DIREITA — USUÁRIOS + NOTÍCIAS */}
        <div style={{ display: "grid", gap: 24, paddingLeft: 8 }}>
          {/* Usuários */}
          <section>
            <h2 style={{ margin: "8px 0 12px", fontSize: UI.fonts.title }}>
              Reservas de hoje por usuário
            </h2>

            <TimeAxis ticks={ticks} />

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 18,
                height: UI.agenda.height,
                minHeight: UI.agenda.minHeight,
                overflowY: "auto",
                padding: 30,
                paddingRight: 8,
                border: "1px solid #f0f0f0",
                borderRadius: 14,
                background: "#fff",
              }}
            >
              {Object.entries(byUser).map(([user, items]) => {
                const itemsByRes = groupBy(items, (r) => r.resourceId);
                const recursoIds = Object.keys(itemsByRes);

                return (
                  <div key={user} style={{ width: "100%" }}>
                    <div
                      style={{
                        fontSize: UI.fonts.itemLabel,
                        fontWeight: 700,
                        marginBottom: 6,
                        display: "flex",
                        justifyContent: "space-between",
                      }}
                    >
                      <span>{user}</span>
                      <span style={{ opacity: 0.6, fontSize: UI.fonts.rightInfo }}>
                        {items.length} reserva{items.length === 1 ? "" : "s"}
                      </span>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      {recursoIds.map((resId) => {
                        const rsvs = itemsByRes[resId].sort((a, b) => a.start - b.start);
                        const nomeRecurso =
                          resNameById[resId] || rsvs[0]?.resourceName || "Recurso";

                        return (
                          <div key={resId}>
                            <div
                              style={{
                                fontSize: 13,
                                opacity: 0.8,
                                margin: "0 0 6px 4px",
                                display: "flex",
                                gap: 8,
                                alignItems: "center",
                              }}
                            >
                              <span>{nomeRecurso}</span>
                              <span style={{ opacity: 0.6 }}>
                                • {rsvs.length} reserva{rsvs.length === 1 ? "" : "s"}
                              </span>
                            </div>

                            <Track>
                              {rsvs.map((r) => {
                                const endPlanned = toMs(r.end) ?? r.start;
                                const endEff = endEffectiveMs(r);
                                const left = pctFromMs(r.start, day);

                                // 👉 mesma lógica: se devolvida, usa fim efetivo
                                const isReturned = r.status === "returned" || now >= endEff;
                                const rightMs = isReturned ? endEff : endPlanned;
                                const width = Math.max(
                                  1,
                                  pctFromMs(rightMs, day) - left
                                );

                                const durMs = Math.max(0, endEff - r.start);
                                const durH = Math.floor(durMs / 3600000);
                                const durM = Math.round(
                                  (durMs % 3600000) / 60000
                                );
                                const dur = `${durH ? durH + "h" : ""}${
                                  durM ? durM + "m" : ""
                                }`;

                                return (
                                  <Bar
                                    key={r.id}
                                    left={`${left}%`}
                                    width={`${width}%`}
                                    title={`${r.resourceName} • Retirada: ${fmtDateTime(
                                      r.start
                                    )} — Devolução: ${fmtDateTime(
                                      endEff
                                    )} • Usuário: ${r.ownerName}`}
                                    label={`${r.resourceName} • ${dur}`}
                                    labelInside
                                    returned={isReturned}
                                  />
                                );
                              })}
                              <NowLine left={`${pctFromMs(now, day)}%`} />
                            </Track>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {Object.keys(byUser).length === 0 && (
                <div style={{ opacity: 0.7 }}>Nenhuma reserva hoje.</div>
              )}
            </div>
          </section>

          {/* Notícias */}
          <section>
            <h2 style={{ margin: "8px 0 12px", fontSize: UI.fonts.title }}>
              Notícias do momento
            </h2>
            <div style={{ display: "grid", gap: 12 }}>
              <NewsBox
                title="Recursos em uso agora"
                items={usingNow.map((r) => {
                  const e = endEffectiveMs(r);
                  return `${r.resourceName} — ${r.ownerName} até ${fmtDateTime(e)}`;
                })}
                empty="Nenhum recurso em uso no momento."
              />
              <NewsBox
                title={`Recursos liberados nos últimos ${FRESH_MIN} minutos`}
                items={freedRecently.map((r) => {
                  const e = endEffectiveMs(r);
                  return `${r.resourceName} — estava com ${r.ownerName} até ${fmtDateTime(
                    e
                  )}`;
                })}
                empty="Nenhum recurso liberado recentemente."
              />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

/* ---------- Subcomponentes ---------- */
function Card({ title, value }: { title: string; value: number | string }) {
  return (
    <div
      style={{
        padding: 18,
        border: "1px solid #eee",
        borderRadius: 12,
        background: "linear-gradient(180deg,#ffffff,#fafafa)",
      }}
    >
      <div style={{ opacity: 0.7, fontSize: 14 }}>{title}</div>
      <div style={{ fontSize: 30, fontWeight: 800 }}>{value}</div>
    </div>
  );
}

function TimeAxis({ ticks }: { ticks: number[] }) {
  return (
    <div
      style={{
        position: "relative",
        height: UI.axis.height,
        margin: "6px 0 14px",
        width: "100%",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: UI.axis.height / 2,
          height: 1,
          background: "#eee",
        }}
      />
      {ticks.map((h, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: `${(i / (ticks.length - 1)) * 100}%`,
            transform: "translateX(-50%)",
            top: 2,
            textAlign: "center",
            width: UI.axis.tickWidth,
            fontSize: UI.axis.fontSize,
          }}
        >
          <div
            style={{ width: 1, height: 10, background: "#bbb", margin: "0 auto" }}
          />
          <div style={{ opacity: 0.8 }}>{String(h).padStart(2, "0")}:00</div>
        </div>
      ))}
    </div>
  );
}

function Track({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        position: "relative",
        height: UI.row.height,
        background: UI.row.bg,
        border: `1px solid ${UI.row.border}`,
        borderRadius: 12,
        overflow: "hidden",
        width: "100%",
      }}
    >
      {children}
    </div>
  );
}

function Bar({
  left,
  width,
  title,
  label,
  labelInside,
  returned,
}: {
  left: string;
  width: string;
  title?: string;
  label?: string;
  labelInside?: boolean;
  returned?: boolean;
}) {
  const fill = returned ? UI.row.barReturnedFill : UI.row.barFill;
  const border = returned ? UI.row.barReturnedBorder : UI.row.barBorder;

  return (
    <div
      title={title}
      style={{
        position: "absolute",
        left,
        width,
        top: UI.row.barPadY,
        bottom: UI.row.barPadY,
        background: fill,
        border: `1px solid ${border}`,
        borderRadius: UI.row.barRadius,
        display: labelInside ? "flex" : "block",
        alignItems: "center",
        paddingLeft: labelInside ? 10 : 0,
        fontSize: 13,
        overflow: "hidden",
        whiteSpace: "nowrap",
        textOverflow: "ellipsis",
      }}
    >
      {labelInside && label}
    </div>
  );
}

function NowLine({ left }: { left: string }) {
  return (
    <div
      style={{
        position: "absolute",
        left,
        top: 0,
        bottom: 0,
        width: 3,
        background: UI.row.now,
      }}
    />
  );
}

function NewsBox({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return (
    <div style={{ border: "1px solid #eee", borderRadius: 12, padding: 14 }}>
      <div style={{ fontWeight: 800, marginBottom: 6 }}>{title}</div>
      {items.length === 0 ? (
        <div style={{ opacity: 0.7, fontSize: 14 }}>{empty}</div>
      ) : (
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          {items.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function LinkButton({ to, children }: { to: string; children: any }) {
  return (
    <Link
      to={to}
      style={{
        border: "1px solid #0d6efd",
        color: "#0d6efd",
        padding: "10px 14px",
        borderRadius: 10,
        textDecoration: "none",
        fontWeight: 700,
      }}
    >
      {children}
    </Link>
  );
}
