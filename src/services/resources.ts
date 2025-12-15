import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../app/firebase";
import { toDayKey } from "../utils/time";
import { listInUseNow } from "./reservation";

export async function listResources(activeOnly = true) {
  const q = activeOnly
    ? query(collection(db, "resources"), where("active", "==", true))
    : query(collection(db, "resources"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as any));
}

export async function listAvailableResourcesNow(): Promise<any[]> {
  const all = await listResources(true);
  const dayKey = toDayKey(new Date());
  const inUse = await listInUseNow(dayKey);
  return all.filter(r => !inUse.has(r.id));
}