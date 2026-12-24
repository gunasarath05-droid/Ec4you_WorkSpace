import { useEffect, useState } from "react";
import { api } from "./api";
import type { Client } from "./types";

let cache: Client[] | null = null;

/** Client list (cached for the app session; refreshed in the background on each use). */
export function useClients() {
  const [clients, setClients] = useState<Client[]>(cache ?? []);
  useEffect(() => {
    let live = true;
    api<{ clients: Client[] }>("/clients")
      .then((r) => {
        cache = r.clients;
        if (live) setClients(r.clients);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return clients;
}
