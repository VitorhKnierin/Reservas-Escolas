// src/utils/admin.ts
const ADMIN_FLAG = "reservas_admin_ok"; // use a MESMA chave em toda a app

export function isAdmin(): boolean {
  return localStorage.getItem(ADMIN_FLAG) === "1";
}

export function setAdmin(): void {
  localStorage.setItem(ADMIN_FLAG, "1");
}

export function signOutAdmin(): void {
  localStorage.removeItem(ADMIN_FLAG);
}

/**
 * Pede a senha de admin e seta o flag se correta.
 * A senha vem de Vite env: VITE_ADMIN_PASS (defina em .env.local)
 */
export function requireAdmin(): boolean {
  if (isAdmin()) return true;

  const expected = (import.meta.env.VITE_ADMIN_PASS as string | undefined)?.trim();
  if (!expected) {
    alert("Senha de admin não configurada. Defina VITE_ADMIN_PASS no arquivo .env.local");
    return false;
  }

  const typed = window.prompt("Senha do administrador:")?.trim();
  if (typed && typed === expected) {
    setAdmin();
    return true;
  }

  alert("Senha incorreta.");
  return false;
}