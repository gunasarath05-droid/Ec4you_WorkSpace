import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { api } from "./api";

/**
 * Loads `path` when the screen comes into focus (and again when `path` changes).
 * `loading` is only true until the first load finishes; `reload` fetches again quietly.
 */
export function useLoad<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState(0); // HTTP status of the last failure (403 = admin panel locked)
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);

  const run = useCallback(async () => {
    if (!path) return;
    const n = ++seq.current;
    try {
      const r = await api<T>(path);
      if (n === seq.current) {
        setData(r);
        setError("");
        setStatus(0);
      }
    } catch (e) {
      if (n === seq.current) {
        setError((e as Error).message);
        setStatus((e as { status?: number }).status ?? 0);
      }
    } finally {
      if (n === seq.current) setLoading(false);
    }
  }, [path]);

  useFocusEffect(
    useCallback(() => {
      void run();
    }, [run]),
  );

  return { data, setData, error, status, loading, reload: run };
}
