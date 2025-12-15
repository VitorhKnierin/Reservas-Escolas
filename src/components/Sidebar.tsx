import { NavLink, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { auth } from "../app/firebase";
import { isAdmin, requireAdmin } from "../utils/admin";

const linkBase: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 10,
  padding: "10px 12px",
  borderRadius: 10,
  textDecoration: "none",
  color: "#1f2937", // slate-800
  fontWeight: 600,
  fontSize: 15,
};

function itemStyle({ isActive }: { isActive: boolean }): React.CSSProperties {
  return {
    ...linkBase,
    background: isActive ? "rgba(13,110,253,.10)" : "transparent",
    color: isActive ? "#0d6efd" : linkBase.color,
    border: isActive ? "1px solid rgba(13,110,253,.25)" : "1px solid transparent",
  };
}

export default function Sidebar() {
  const navigate = useNavigate();
  const [user, setUser] = useState<any>(null);
  const admin = isAdmin();

  // Detecta login/logout em tempo real
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsub();
  }, []);

  async function handleLogout() {
    if (!confirm("Deseja realmente sair da conta?")) return;
    await signOut(auth);
    navigate("/login");
  }

  return (
    <aside
      style={{
        position: "sticky",
        top: 0,
        height: "100vh",
        width: 260,
        padding: 16,
        paddingTop: 22,
        borderRight: "1px solid #e5e7eb",
        background: "linear-gradient(180deg, #ffffff 0%, #f9fafb 100%)",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div style={{ fontSize: 20, fontWeight: 800, marginBottom: 14 }}>
        Reservas
      </div>

      <nav style={{ display: "grid", gap: 6, flexGrow: 1 }}>
        <NavLink to="/" style={itemStyle}>
          🏠 Painel
        </NavLink>

        <NavLink to="/new" style={itemStyle}>
          ✍️ Nova reserva
        </NavLink>

        <NavLink to="/my" style={itemStyle}>
          📒 Minhas reservas
        </NavLink>

        <div
          style={{
            marginTop: 12,
            fontSize: 12,
            letterSpacing: 0.3,
            color: "#6b7280",
          }}
        >
          ADMIN
        </div>

        {/* Histórico geral (protegido) */}
        <NavLink
          to={admin ? "/history" : "#"}
          style={itemStyle}
          onClick={(e) => {
            if (!isAdmin()) {
              e.preventDefault();
              if (requireAdmin()) navigate("/history");
            }
          }}
        >
          🗂️ Histórico geral
          {!admin && (
            <span style={{ marginLeft: "auto", fontSize: 11, color: "#9ca3af" }}>
              (bloqueado)
            </span>
          )}
        </NavLink>

        {/* Importar recursos (protegido) */}
        <NavLink
          to={admin ? "/resources" : "#"}
          style={itemStyle}
          onClick={(e) => {
            if (!isAdmin()) {
              e.preventDefault();
              if (requireAdmin()) navigate("/resources");
            }
          }}
        >
          🧩 Importar recursos
          {!admin && (
            <span style={{ marginLeft: "auto", fontSize: 11, color: "#9ca3af" }}>
              (bloqueado)
            </span>
          )}
        </NavLink>

        {/* ===== CONTA ===== */}
        <div
          style={{
            marginTop: 20,
            fontSize: 12,
            letterSpacing: 0.3,
            color: "#6b7280",
          }}
        >
          CONTA
        </div>

        {user ? (
          <button
            onClick={handleLogout}
            style={{
              ...linkBase,
              border: "none",
              background: "transparent",
              textAlign: "left",
              cursor: "pointer",
              color: "#dc2626",
              fontWeight: 700,
            }}
          >
            🚪 Logout ({user.displayName || user.email || "usuário"})
          </button>
        ) : (
          <NavLink to="/login" style={itemStyle}>
            🔐 Login
          </NavLink>
        )}
      </nav>
    </aside>
  );
}
