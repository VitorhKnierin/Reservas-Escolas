import { Outlet } from "react-router-dom";
import Sidebar from "../components/SideBar";

export default function Layout() {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "260px 1fr",
        minHeight: "100dvh",
        background: "#fff",
      }}
    >
      <Sidebar />
      <main
        style={{
          padding: "24px 32px",
          width: "200%",
          maxWidth: 1600,
        }}
      >
        <Outlet />
      </main>
    </div>
  );
}
