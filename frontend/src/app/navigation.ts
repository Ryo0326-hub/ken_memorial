import { useCallback, useEffect, useRef, useState } from "react";

export function normalizePath(pathname: string): string {
  if (!pathname) return "/";
  return pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
}

/** Keep existing history-based routing, including back/forward and trailing slash aliases. */
export function useNavigation() {
  const [path, setPath] = useState(() => normalizePath(window.location.pathname));
  const pathRef = useRef(path);
  useEffect(() => {
    const onPopState = () => {
      pathRef.current = normalizePath(window.location.pathname);
      setPath(pathRef.current);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  const navigate = useCallback((nextPath: string) => {
    const normalized = normalizePath(nextPath);
    if (normalized === pathRef.current) return;
    window.history.pushState({}, "", normalized);
    pathRef.current = normalized;
    setPath(normalized);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);
  return { path, navigate };
}
