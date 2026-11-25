import { useEffect, useState } from "react";
import { listPublicTributes, type AuthorFilter } from "./api";
import { toWallTribute } from "./adapters";
import { readTributeStyleOverrides } from "./stylePreferences";
import type { WallTribute } from "./types";

/** Only the current query may update wall results, errors, or loading state. */
export function useTributes(anonymous: AuthorFilter) {
  const [tributes, setTributes] = useState<WallTribute[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      try {
        const records = await listPublicTributes(anonymous, controller.signal);
        if (controller.signal.aborted) return;
        const overrides = readTributeStyleOverrides();
        setTributes(records.map(tribute => toWallTribute(tribute, overrides[tribute.id])));
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Unexpected error");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [anonymous]);
  return { tributes, loading, error };
}
