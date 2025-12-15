// src/app/routes.tsx
import { BrowserRouter, Routes, Route, Navigate, Outlet } from "react-router-dom";
import { useEffect, useState } from "react";
import Login from "../pages/Login";
import Dashboard from "../pages/Dashboard";
import NewReservation from "../pages/NewReservation";
import Resources from "../pages/Resources";
import MyReservations from "../pages/MyReservation";
import History from "../pages/History"; // nova página admin (ver abaixo)
import { isAdmin, requireAdmin, signOutAdmin } from "./admin";
import Layout from "./Layout";

/* Guards */
function RequireAuth() {
  const token = localStorage.getItem("auth");
  return token ? <Outlet /> : <Navigate to="/login" replace />;
}
function RequireAdmin() {
  if (!isAdmin()) {
    const ok = requireAdmin();
    if (!ok) return <Navigate to="/" replace />;
  }
  return <Outlet />;
}
function AdminSignout() {
  useEffect(() => { signOutAdmin(); }, []);
  return <Navigate to="/" replace />;
}

export default function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        {/* público */}
        <Route path="/login" element={<Login />} />

        {/* autenticado + layout com sidebar */}
        <Route element={<RequireAuth />}>
          <Route element={<Layout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/new" element={<NewReservation />} />
            <Route path="/my" element={<MyReservations />} />

            {/* admin */}
            <Route element={<RequireAdmin />}>
              <Route path="/resources" element={<Resources />} />
              <Route path="/history" element={<History />} />
              <Route path="/admin/signout" element={<AdminSignout />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
