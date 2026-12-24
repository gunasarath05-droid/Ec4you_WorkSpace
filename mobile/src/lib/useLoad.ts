import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { api } from "./api";

/**
 * Loads `path` when the screen comes into focus (and again when `path` changes).
 * `refreshing` is for pull-to-refresh; `loading` only for the first load.
 */
export function useLoad<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const seq = useRef(0);

  const run = useCallback(
    async (mode: "focus" | "pull") => {
      if (!path) return;
      const n = ++seq.current;
      if (mode === "pull") setRefreshing(true);
      try {
        const r = await api<T>(path);
        if (n === seq.current) {
          setData(r);
          setError("");
        }
      } catch (e) {
        if (n === seq.current) setError((e as Error).message);
      } finally {
        if (n === seq.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [path],
  );

  useFocusEffect(
    useCallback(() => {
      void run("focus");
    }, [run]),
  );

  return { data, setData, error, loading, refreshing, refresh: () => run("pull"), reload: () => run("focus") };
}
