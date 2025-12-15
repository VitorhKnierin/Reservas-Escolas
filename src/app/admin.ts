const ADMIN_FLAG = "isAdmin";

export function isAdmin() {
  return localStorage.getItem(ADMIN_FLAG) === "true";
}

export function requireAdmin(): boolean {
  if (isAdmin()) return true;
  const expected = import.meta.env.VITE_ADMIN_PASS as string;
  if (!expected) {
    alert("Senha de admin não configurada. Defina VITE_ADMIN_PASS no .env.local");
    return false;
  }
  const typed = prompt("Senha de administrador:");
  if (typed && typed === expected) {
    localStorage.setItem(ADMIN_FLAG, "true");
    return true;
  }
  alert("Senha incorreta.");
  return false;
}

export function signOutAdmin() {
  localStorage.removeItem(ADMIN_FLAG);
}
