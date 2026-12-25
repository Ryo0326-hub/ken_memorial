import { useCallback, useRef, useState } from "react";

const ADMIN_TOKEN_KEY = "ken_admin_token";

function readAdminToken() {
  try { return localStorage.getItem(ADMIN_TOKEN_KEY) ?? ""; }
  catch { return ""; }
}

/** Keep the existing storage key. A callback belongs to the session that created it. */
export function useAdminSession(navigate: (path: string) => void) {
  const [session, setSession] = useState(() => ({ token: readAdminToken(), version: 0 }));
  const current = useRef(session);

  const login = useCallback((token: string) => {
    try { localStorage.setItem(ADMIN_TOKEN_KEY, token); } catch { /* Use memory only. */ }
    const next = { token, version: current.current.version + 1 };
    current.current = next;
    setSession(next);
    navigate("/admin/tributes");
  }, [navigate]);

  const logout = useCallback(() => {
    // A late 401/403 from a previous session must not sign out a new login.
    if (current.current !== session) return;
    try { localStorage.removeItem(ADMIN_TOKEN_KEY); } catch { /* Still end the in-memory session. */ }
    const next = { token: "", version: session.version + 1 };
    current.current = next;
    setSession(next);
    navigate("/admin/login");
  }, [session, navigate]);

  return { ...session, login, logout };
}
