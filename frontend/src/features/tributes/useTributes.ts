import { useEffect, useState } from "react";
import { listPublicTributes, WALL_PAGE_SIZE, type AuthorFilter } from "./api";
import { toWallTribute } from "./adapters";
import { readTributeStyleOverrides } from "./stylePreferences";
import type { WallTribute } from "./types";

/** Only the current query may update wall results, errors, or loading state. */
export function useTributes() {
  const [query, setQuery] = useState({ anonymous: "all" as AuthorFilter, page: 1 });
  const [hasMore, setHasMore] = useState(false);
  const [tributes, setTributes] = useState<WallTribute[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      try {
        const records = await listPublicTributes(query.anonymous, controller.signal, query.page);
        if (controller.signal.aborted) return;
        const overrides = readTributeStyleOverrides();
        const next = records.map(tribute => toWallTribute(tribute, overrides[tribute.id]));
        setHasMore(records.length === WALL_PAGE_SIZE);
        setTributes(current => {
          if (query.page === 1) return next;
          // A newly approved or pinned note can shift a page boundary.
          const seen = new Set(current.map(tribute => tribute.id));
          return [...current, ...next.filter(tribute => !seen.has(tribute.id))];
        });
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Unexpected error");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [query]);

  function setAnonymous(anonymous: AuthorFilter) {
    setTributes([]);
    setHasMore(false);
    setQuery({ anonymous, page: 1 });
  }

  function loadMore() {
    if (loading) return;
    setQuery({ ...query, page: error ? query.page : query.page + 1 });
  }

  return { tributes, loading, error, anonymous: query.anonymous, setAnonymous, hasMore, loadMore };
}
