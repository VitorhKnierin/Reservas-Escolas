import { useEffect, useState } from "react";
import { listAvailableResourcesNow } from "../services/resources";

type Props = {
  onSubmit: (data: { resourceId: string; start: string; end: string }) => void;
  submitting?: boolean;
};

export default function ReservationForm({ onSubmit, submitting }: Props) {
  const [resources, setResources] = useState<any[]>([]);
  const [resourceId, setResourceId] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const freeNow = await listAvailableResourcesNow();
      setResources(freeNow);
      setLoading(false);
    })();
  }, []);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ resourceId, start, end });
      }}
      style={{ display: "grid", gap: 12, maxWidth: 420 }}
    >
      <label>Recurso (apenas livres agora)
        <select
          value={resourceId}
          onChange={(e) => setResourceId(e.target.value)}
          required
          disabled={loading}
        >
          <option value="">{loading ? "Carregando..." : "Selecione o recurso"}</option>
          {resources.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>

      <label>Início
        <input
          type="datetime-local"
          value={start}
          onChange={(e) => setStart(e.target.value)}
          required
        />
      </label>

      <label>Término
        <input
          type="datetime-local"
          value={end}
          onChange={(e) => setEnd(e.target.value)}
          required
        />
      </label>

      <button type="submit" disabled={submitting || loading}>
        {submitting ? "Salvando..." : "Reservar"}
      </button>
    </form>
  );
}
