import { useCallback, useEffect, useState } from "react";
import type { MeResponse } from "@tele/shared";
import { getMe } from "./api.js";
import { useAuth } from "./auth.js";

/** The signed-in person and their listing. `reload` fetches it again after a change. */
export function useMe() {
  const { token, ready } = useAuth();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!token) {
      setMe(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setMe(await getMe(token));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your listing.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (ready) void reload();
  }, [ready, reload]);

  return { me, loading: loading || !ready, error, reload };
}
