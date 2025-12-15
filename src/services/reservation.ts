// src/services/reservation.ts
import {
  addDoc,
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  limit as qlimit,
} from "firebase/firestore";
import { db } from "../app/firebase";
import { toDayKey, overlaps } from "../utils/time";

/** ===== Tipos ===== */
export type ReservationDoc = {
  id: string;
  resourceId: string;
  resourceName: string;
  ownerId: string;
  ownerName: string;
  dayKey: string;
  start: number;        // epoch ms
  end?: number;         // epoch ms (pode ser definido depois)
  status: "active" | "canceled" | "returned";
  createdAt?: any;
  canceledAt?: any;
  returnedAt?: any;     // Firestore Timestamp (server clock) para auditoria
};

export type NewReservation = {
  resourceId: string;
  resourceName: string;
  ownerId: string;
  ownerName: string;
  start: Date;
  end: Date;
};

/** ===== Criar reserva com checagem de conflito ===== */
export async function createReservation(input: NewReservation) {
  if (input.end <= input.start) throw new Error("Horário inválido");

  // 🚫 Bloqueia reservas no passado (tolerância de 1 minuto)
  const now = Date.now();
  if (input.start.getTime() < now - 60_000) {
    throw new Error("Não é possível criar reservas em horários passados.");
  }

  const dayKey = toDayKey(input.start);
  const startMs = input.start.getTime();
  const endMs = input.end.getTime();

  // Candidatas: mesmo recurso, mesmo dia, que começam antes do fim solicitado
  const qy = query(
    collection(db, "reservations"),
    where("resourceId", "==", input.resourceId),
    where("dayKey", "==", dayKey),
    where("start", "<", endMs),
    orderBy("start", "asc")
  );
  const snap = await getDocs(qy);

  // ⚠️ Conflito só com reservas ATIVAS
  const hasConflict = snap.docs.some((d) => {
    const r = d.data() as ReservationDoc;
    if (r.status !== "active") return false;
    return overlaps(new Date(r.start), new Date(r.end ?? r.start), input.start, input.end);
  });

  if (hasConflict) throw new Error("Conflito: já existe reserva ativa nesse intervalo.");

  await addDoc(collection(db, "reservations"), {
    resourceId: input.resourceId,
    resourceName: input.resourceName,
    ownerId: input.ownerId,
    ownerName: input.ownerName,
    dayKey,
    start: startMs,
    end: endMs,
    status: "active",
    createdAt: serverTimestamp(),
  });
}

/** ===== Listagens ===== */

/** Reservas do usuário (mais novas primeiro) */
export async function listUserReservations(ownerId: string): Promise<ReservationDoc[]> {
  const qy = query(
    collection(db, "reservations"),
    where("ownerId", "==", ownerId),
    orderBy("start", "desc")
  );
  const snap = await getDocs(qy);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as ReservationDoc[];
}

/** Alias mais semântico (igual acima, com limite opcional) */
export async function listMyReservations(ownerId: string, max = 200): Promise<ReservationDoc[]> {
  const qy = query(
    collection(db, "reservations"),
    where("ownerId", "==", ownerId),
    orderBy("start", "desc"),
    qlimit(max)
  );
  const snap = await getDocs(qy);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as ReservationDoc[];
}

/** Reservas do dia (para dashboards/feeds) — sem filtro de status */
export async function listTodayReservations(dayKey: string): Promise<ReservationDoc[]> {
  const qy = query(collection(db, "reservations"), where("dayKey", "==", dayKey));
  const snap = await getDocs(qy);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as ReservationDoc[];
}

/** Histórico por intervalo de datas (baseado em dayKey) */
export async function listHistoryByRange(from: Date, to: Date, max = 1000): Promise<ReservationDoc[]> {
  const fromKey = toDayKey(from);
  const toKey = toDayKey(to);
  const col = collection(db, "reservations");
  const qy = query(
    col,
    where("dayKey", ">=", fromKey),
    where("dayKey", "<=", toKey),
    orderBy("dayKey", "desc"),
    orderBy("start", "asc"),
    qlimit(max)
  );
  const snap = await getDocs(qy);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as ReservationDoc[];
}

/** ===== Cancelamento / Entrega ===== */
export async function cancelReservation(id: string) {
  const now = Date.now();
  await updateDoc(doc(db, "reservations", id), {
    status: "canceled",
    end: now, // garante fechamento imediato do período
    canceledAt: serverTimestamp(),
  });
}

/** Marca como ENTREGUE (returned) — encurta a reserva para agora */
export async function markReturned(id: string) {
  const now = Date.now();
  await updateDoc(doc(db, "reservations", id), {
    status: "returned",
    end: now,                 // encurta a barra imediatamente
    returnedAt: serverTimestamp(), // timestamp de servidor para auditoria
  });
}

/** ===== Helpers ao vivo / agenda ===== */
export function isNowBetween(startMs: number, endMs?: number, now = Date.now()) {
  const e = endMs ?? startMs;
  return startMs <= now && now < e;
}

/** util: início e fim do dia em ms */
function startOfDayMs(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x.getTime();
}
function endOfDayMs(d: Date) {
  return startOfDayMs(d) + 24 * 3600 * 1000;
}

/** fim efetivo: se devolvida, usa `end` (que gravamos no markReturned) */
function endEffectiveMs(r: ReservationDoc): number {
  return typeof r.end === "number" ? r.end : r.start;
}

/**
 * Lista reservas que SOBREPÕEM o dia informado (00:00–23:59),
 * usando o campo `start` (não depende só de dayKey).
 * Assim reservas de vários dias continuam aparecendo em todos os dias
 * em que ainda estão valendo.
 */
export async function listReservationsOverlappingDay(
  day: Date,
  opts?: { statuses?: ReservationDoc["status"][]; max?: number }
): Promise<ReservationDoc[]> {
  const statuses = opts?.statuses ?? ["active", "returned"];
  const max = opts?.max ?? 2000;

  const S = startOfDayMs(day); // início do dia em ms
  const E = endOfDayMs(day);   // fim do dia em ms

  const col = collection(db, "reservations");

  // Busca todas as reservas que COMEÇAM antes do fim do dia
  const qy = query(
    col,
    where("start", "<", E),
    orderBy("start", "asc"),
    qlimit(max)
  );
  const snap = await getDocs(qy);
  const all = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as ReservationDoc[];

  // Filtra em memória:
  // 1) status desejado
  // 2) intervalo [start, endEffective] intersecta [S, E]
  return all.filter((r) => {
    if (!statuses.includes(r.status)) return false;
    const endEff = endEffectiveMs(r);
    return endEff > S && r.start < E;
  });
}

/** Quais recursos estão em uso agora (ids) */
export async function listInUseNow(
  dayKeyOrDay: string | Date,
  now = Date.now()
): Promise<Set<string>> {
  // aceita tanto string dayKey quanto Date
  const day =
    typeof dayKeyOrDay === "string"
      ? (() => {
          const [y, m, d] = dayKeyOrDay.split("-").map(Number);
          return new Date(y, (m ?? 1) - 1, d ?? 1);
        })()
      : dayKeyOrDay;

  // busca reservas que sobrepõem o dia e só status active
  const rows = await listReservationsOverlappingDay(day, { statuses: ["active"] });

  const set = new Set<string>();
  rows.forEach((r) => {
    const endMs = typeof r.end === "number" ? r.end : r.start;
    if (r.start <= now && endMs > now) {
      set.add(r.resourceId);
    }
  });
  return set;
}

/** Histórico completo (ordenado por início desc) */
export async function listAllReservations(): Promise<ReservationDoc[]> {
  const q = query(collection(db, "reservations"), orderBy("start", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as ReservationDoc[];
}
