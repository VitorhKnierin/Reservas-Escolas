type Props = {
  name: string;
  type: string;
  location: string;
  capacidade?: number;
  tags?: string[];
};

export default function ResourceCard({ name, type, location, capacidade, tags }: Props) {
  return (
    <div style={{
      border: "1px solid #eee",
      borderRadius: 12,
      padding: 12,
      boxShadow: "0 2px 8px rgba(0,0,0,0.04)"
    }}>
      <div style={{fontWeight:700}}>{name}</div>
      <div style={{opacity:0.7, fontSize:14}}>{type} • {location}</div>
      {capacidade !== undefined && <div style={{marginTop:6}}>Capacidade: {capacidade}</div>}
      {tags && tags.length > 0 && (
        <div style={{marginTop:6, display:"flex", gap:6, flexWrap:"wrap"}}>
          {tags.map((t,i)=>(
            <span key={i} style={{border:"1px solid #ddd", borderRadius:999, padding:"2px 8px", fontSize:12}}>
              {t}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
