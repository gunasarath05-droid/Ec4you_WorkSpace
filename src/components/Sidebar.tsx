"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { getBadges, logout, type Badges } from "@/app/actions";
import { Avatar } from "./Avatar";
import { InstallApp } from "./InstallApp";
import { IconBell, IconCalendar, IconChat, IconContent, IconGrid, IconLogout, IconPlus, IconReport, IconSearch, IconShield, IconSun, IconUsers } from "./icons";

const NAV = [
  { href: "/dashboard", label: "Dashboard", Icon: IconGrid },
  { href: "/meeting", label: "Morning Meeting", Icon: IconSun },
  { href: "/team-tasks", label: "Team Tasks", Icon: IconUsers },
  { href: "/self-report", label: "Self Task Report", Icon: IconReport },
  { href: "/content", label: "Content Calendar", Icon: IconContent },
  { href: "/attendance", label: "Attendance", Icon: IconCalendar },
  { href: "/chat", label: "Chat", Icon: IconChat, badge: "chat" as const },
];

const POLL_MS = 30_000;

/** Keeps the bell / chat counts fresh: on navigation, every 30 s while the tab is visible, and when it comes back. */
function useBadges(initial: Badges) {
  const pathname = usePathname();
  const [badges, setBadges] = useState(initial);
  useEffect(() => setBadges(initial), [initial]);
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      getBadges()
        .then((b) => alive && setBadges(b))
        .catch(() => {});
    };
    // The layout already rendered fresh counts; poll from here on.
    const t = setInterval(refresh, POLL_MS);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("ec4u:badges", refresh); // pages can ask for a refresh (e.g. after reading chat)
    return () => {
      alive = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("ec4u:badges", refresh);
    };
  }, [pathname]);
  return badges;
}

const Badge = ({ n, label }: { n: number; label: string }) =>
  n > 0 ? (
    <span className="nav-badge" aria-label={`${n} ${label}`}>
      {n > 99 ? "99+" : n}
    </span>
  ) : null;

export function Sidebar({ user, isAdmin = false, badges: initial }: { user: { name: string; teamName: string; color: string }; isAdmin?: boolean; badges: Badges }) {
  const pathname = usePathname();
  const badges = useBadges(initial);
  const bellActive = pathname.startsWith("/notifications");
  return (
    <nav className="sidebar" aria-label="Main">
      <form action="/team-tasks" className="search-pill" role="search">
        <IconSearch size={16} />
        <input type="search" name="q" placeholder="Search tasks" aria-label="Search tasks" />
      </form>
      <Link href="/notifications" className={bellActive ? "nav-item active" : "nav-item"} aria-current={bellActive ? "page" : undefined}>
        <IconBell />
        <span className="nav-label">Notifications</span>
        <Badge n={badges.notifications} label="unread notifications" />
      </Link>
      <hr className="divider" />
      {NAV.map(({ href, label, Icon, badge }) => {
        const active = pathname.startsWith(href);
        return (
          <Link key={href} href={href} className={active ? "nav-item active" : "nav-item"} aria-current={active ? "page" : undefined}>
            <Icon />
            <span className="nav-label">{label}</span>
            {badge ? <Badge n={badges[badge]} label="unread messages" /> : null}
          </Link>
        );
      })}
      {isAdmin ? (
        <Link href="/admin" className={pathname.startsWith("/admin") ? "nav-item active" : "nav-item"} aria-current={pathname.startsWith("/admin") ? "page" : undefined}>
          <IconShield />
          Admin
        </Link>
      ) : null}
      <hr className="divider" />
      <Link href="/meeting" className="nav-item">
        <IconPlus />
        New Task Update
      </Link>
      <InstallApp />
      <div className="grow" />
      <div className="user-card">
        <Avatar name={user.name} color={user.color} size={38} />
        <div className="grow">
          <div className="user-name">{user.name}</div>
          <div className="user-team">{user.teamName}</div>
        </div>
      </div>
      <form action={logout}>
        <button type="submit" className="nav-item danger">
          <IconLogout />
          Log out
        </button>
      </form>
    </nav>
  );
}
