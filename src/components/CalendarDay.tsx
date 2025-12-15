import { useEffect, useMemo, useState } from "react";
import { listTodayReservations, ReservationDoc } from "../services/reservation";
import { toDayKey } from "../utils/time";

type Props = {
  resourceId: string;
  date?: Date; // default hoje
};

const DAY_START = 7;   // 07:00
const DAY_END   = 22;  // 22:00
const TOTAL_HRS = DAY_END - DAY_START;

function pctFromMs(ms: number, day: Date) {
  const d = new Date(day);
  d.setHours(DAY_START, 0, 0, 0);
  const startMs = d.getTime();
  const endMs = startMs + TOTAL_HRS*60*60*1000;
  const p = ((ms - startMs) / (endMs - startMs)) * 100;
  return Math.max(0, Math.min(100, p));
}

export default function CalendarDay({ resourceId, date = new Date() }: Props) {
  const [rows, setRows] = useState<ReservationDoc[]>([]);
  const dayKey = useMemo(()=> toDayKey(date), [date]);

  useEffect(() => {
    (async () => {
      const all = await listTodayReservations(dayKey);
      setRows(all.filter(r => r.resourceId === resourceId && r.status === "active"));
    })();
  }, [dayKey, resourceId]);

  // escala visual
  const dayStart = new Date(date); dayStart.setHours(DAY_START,0,0,0);
  const now = Date.now();
  const nowPct = pctFromMs(now, date);

  return (
    <div>
      <div style={{display:"flex", justifyContent:"space-between", fontSize:12, opacity:0.7, marginBottom:4}}>
        <span>{DAY_START}:00</span><span>{DAY_END}:00</span>
      </div>
      <div style={{position:"relative", height:36, background:"#f7f7f8", borderRadius:8, overflow:"hidden", border:"1px solid #eee"}}>
        {rows.map(r => {
          const left = pctFromMs(r.start, date);
          const right = pctFromMs(r.end, date);
          const width = Math.max(1, right - left);
          return (
            <div key={r.id}
                 title={`${r.ownerName} • ${new Date(r.start).toLocaleTimeString()} - ${new Date(r.end).toLocaleTimeString()}`}
                 style={{
                   position:"absolute",
                   left: `${left}%`,
                   width: `${width}%`,
                   top: 4,
                   height: 28,
                   background:"#0d6efd22",
                   border:"1px solid #0d6efd55",
                   borderRadius:6
                 }}>
            </div>
          );
        })}
        {/* marcador de “agora” */}
        {nowPct >= 0 && nowPct <= 100 && (
          <div style={{
            position:"absolute",
            left:`${nowPct}%`,
            top:0, bottom:0,
            width:2, background:"#ff4136"
          }}/>
        )}
      </div>
    </div>
  );
}
