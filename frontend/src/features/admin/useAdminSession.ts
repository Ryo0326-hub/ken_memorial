import { useCallback, useRef, useState } from "react";

const ADMIN_TOKEN_KEY = "ken_admin_token";

/** Keep the existing storage key. A callback belongs to the session that created it. */
export function useAdminSession(navigate: (path: string) => void) {
  const [session, setSession] = useState(() => ({ token: localStorage.getItem(ADMIN_TOKEN_KEY) ?? "", version: 0 }));
  const current = useRef(session);

  const login = useCallback((token: string) => {
    localStorage.setItem(ADMIN_TOKEN_KEY, token);
    const next = { token, version: current.current.version + 1 };
    current.current = next;
    setSession(next);
    navigate("/admin/tributes");
  }, [navigate]);

  const logout = useCallback(() => {
    // A late 401/403 from a previous session must not sign out a new login.
    if (current.current !== session) return;
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    const next = { token: "", version: session.version + 1 };
    current.current = next;
    setSession(next);
    navigate("/admin/login");
  }, [session, navigate]);

  return { ...session, login, logout };
}
