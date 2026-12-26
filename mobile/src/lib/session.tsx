import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { adminStore, api, setAdminToken, setSignedOutHandler, setToken, tokenStore } from "./api";
import { unregisterPush, usePushNotifications } from "./push";
import type { Badges, ContentLists, Me, Team } from "./types";

type Session = {
  ready: boolean; // finished reading the saved token
  me: Me | null;
  teams: Team[];
  lists: ContentLists | null;
  badges: Badges;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshBadges: () => Promise<void>;
  /** Admins only: unlocked with the admin password on this phone (lasts 12 h). */
  adminUnlocked: boolean;
  unlockAdmin: (password: string) => Promise<void>;
  lockAdmin: () => Promise<void>;
};

const Ctx = createContext<Session | null>(null);
type MeReply = { me: Me; teams: Team[]; badges: Badges; content: ContentLists };

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [lists, setLists] = useState<ContentLists | null>(null);
  const [badges, setBadges] = useState<Badges>({ notifications: 0, chat: 0 });
  const [adminUnlocked, setAdminUnlocked] = useState(false);

  const lockAdmin = useCallback(async () => {
    setAdminToken(null);
    setAdminUnlocked(false);
    await adminStore.clear();
  }, []);

  const signOut = useCallback(async () => {
    await unregisterPush(); // while the sign-in token still works
    setToken(null);
    await tokenStore.clear();
    await lockAdmin();
    setMe(null);
  }, [lockAdmin]);

  const load = useCallback(async () => {
    const r = await api<MeReply>("/me");
    setMe(r.me);
    setTeams(r.teams);
    setLists(r.content);
    setBadges(r.badges);
  }, []);

  useEffect(() => {
    setSignedOutHandler(() => void signOut());
    (async () => {
      const saved = await tokenStore.get();
      const [adminTok, adminExp] = ((await adminStore.get()) ?? "").split("|");
      if (adminTok && Number(adminExp) > Date.now()) {
        setAdminToken(adminTok);
        setAdminUnlocked(true);
      }
      if (saved) {
        setToken(saved);
        try {
          await load();
        } catch (e) {
          // Offline at start: keep the token, the screens show their own error and retry.
          if ((e as { status?: number }).status === 401) await signOut();
        }
      }
      setReady(true);
    })();
  }, [load, signOut]);

  const signIn = useCallback(
    async (t: string) => {
      setToken(t);
      await tokenStore.set(t);
      await load();
    },
    [load],
  );

  const refreshBadges = useCallback(async () => {
    try {
      const r = await api<Badges>("/badges");
      setBadges({ notifications: r.notifications, chat: r.chat });
    } catch {
      /* keep the old counts */
    }
  }, []);

  // Unread counts refresh every 30 s while signed in.
  useEffect(() => {
    if (!me) return;
    const t = setInterval(refreshBadges, 30_000);
    return () => clearInterval(t);
  }, [me, refreshBadges]);

  usePushNotifications(Boolean(me), () => void refreshBadges());

  const unlockAdmin = useCallback(async (password: string) => {
    const r = await api<{ token: string; expiresAt: number }>("/admin/unlock", { body: { password } });
    setAdminToken(r.token);
    setAdminUnlocked(true);
    await adminStore.set(`${r.token}|${r.expiresAt}`);
  }, []);

  const value = useMemo(
    () => ({ ready, me, teams, lists, badges, signIn, signOut, refreshBadges, adminUnlocked, unlockAdmin, lockAdmin }),
    [ready, me, teams, lists, badges, signIn, signOut, refreshBadges, adminUnlocked, unlockAdmin, lockAdmin],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): Session {
  const s = useContext(Ctx);
  if (!s) throw new Error("useSession outside SessionProvider");
  return s;
}
