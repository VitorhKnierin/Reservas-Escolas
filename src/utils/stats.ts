import { Timestamp } from 'firebase/firestore';


export function utilizationByResource(reservations: any[]) {
// Retorna horas reservadas por recurso (soma das durações)
const map: Record<string, number> = {};
reservations.forEach((r) => {
if (r.status === 'canceled') return;
const start: Date = r.start instanceof Timestamp ? r.start.toDate() : new Date(r.start);
const end: Date = r.end instanceof Timestamp ? r.end.toDate() : new Date(r.end);
const hours = (end.getTime() - start.getTime()) / 3_600_000;
map[r.resourceName] = (map[r.resourceName] || 0) + hours;
});
return Object.entries(map)
.map(([resource, hours]) => ({ resource, hours }))
.sort((a, b) => b.hours - a.hours);
}