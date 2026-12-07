"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { logout, type Badges } from "@/app/actions";
import { Avatar } from "./Avatar";
import { useBadges } from "./badges";
import { InstallApp } from "./InstallApp";
import { IconBell, IconCalendar, IconChat, IconContent, IconGrid, IconLogout, IconReport, IconSun, IconUsers, IconX } from "./icons";

/* Phone-only navigation (hidden above 720px by CSS): a bottom tab bar like a native app,
   with "More" opening a bottom sheet for everything else. */

const TABS = [
  { href: "/meeting", label: "Today", Icon: IconSun },
  { href: "/team-tasks", label: "Team Tasks", Icon: IconUsers },
  { href: "/self-report", label: "Self Report", Icon: IconReport },
  { href: "/chat", label: "Chat", Icon: IconChat, badge: "chat" as const },
];

/** Pages that don't get the floating "+ New task update" button (they have their own main action). */
const NO_FAB = ["/meeting", "/content", "/chat"];

const Count = ({ n }: { n: number }) => (n > 0 ? <span className="tab-badge">{n > 99 ? "99+" : n}</span> : null);

export function MobileTabBar({ user, badges: initial }: { user: { name: string; teamName: string; color: string }; badges: Badges }) {
  const pathname = usePathname();
  const badges = useBadges(initial);
  const [more, setMore] = useState(false);
  const inMore = !TABS.some((t) => pathname.startsWith(t.href));

  return (
    <>
      <nav className="tabbar" aria-label="Main">
        {TABS.map(({ href, label, Icon, badge }) => {
          const active = pathname.startsWith(href);
          return (
            <Link key={href} href={href} className={active ? "tab-item active" : "tab-item"} aria-current={active ? "page" : undefined}>
              <span className="tab-icon">
                <Icon size={22} />
                {badge ? <Count n={badges[badge]} /> : null}
              </span>
              <span className="tab-label">{label}</span>
            </Link>
          );
        })}
        <button type="button" className={inMore ? "tab-item active" : "tab-item"} aria-haspopup="dialog" aria-expanded={more} onClick={() => setMore(true)}>
          <span className="tab-icon">
            <IconGrid size={22} />
            {badges.notifications > 0 ? <span className="tab-dot" aria-hidden="true" /> : null}
          </span>
          <span className="tab-label">More</span>
        </button>
      </nav>
      {NO_FAB.some((p) => pathname.startsWith(p)) ? null : (
        <Link href="/meeting" className="btn fab-btn fab-new" aria-label="New task update" title="New task update">
          <span className="fab-plus" aria-hidden="true">
            +
          </span>
        </Link>
      )}
      <MoreSheet open={more} onClose={() => setMore(false)} user={user} notifications={badges.notifications} />
    </>
  );
}

function MoreSheet({ open, onClose, user, notifications }: { open: boolean; onClose: () => void; user: { name: string; teamName: string; color: string }; notifications: number }) {
  const ref = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();

  useLayoutEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  // Navigating from the sheet closes it.
  useEffect(() => onClose(), [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  const links = [
    { href: "/notifications", label: "Notifications", Icon: IconBell, count: notifications },
    { href: "/content", label: "Content Calendar", Icon: IconContent },
    { href: "/attendance", label: "Attendance", Icon: IconCalendar },
  ];

  return (
    <dialog ref={ref} className="sheet" aria-label="More" onClose={onClose} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet-panel">
        <div className="sheet-grip" aria-hidden="true" />
        <div className="sheet-head">
          <Avatar name={user.name} color={user.color} size={42} />
          <div className="grow min0">
            <div className="user-name">{user.name}</div>
            <div className="user-team">{user.teamName}</div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <IconX size={18} />
          </button>
        </div>
        <ul className="sheet-list">
          {links.map(({ href, label, Icon}) => (
            <li key={href + label}>
              <Link href={href} className={pathname.startsWith(href) ? "sheet-item active" : "sheet-item"} onClick={onClose}>
                <Icon size={20} />
                <span className="grow">{label}</span>
              </Link>
            </li>
          ))}
          <li>
            <InstallApp />
          </li>
        </ul>
        <form action={logout}>
          <button type="submit" className="sheet-item danger">
            <IconLogout size={20} />
            <span className="grow">Log out</span>
          </button>
        </form>
      </div>
    </dialog>
  );
}

/** Bell in the phone's top bar (the sidebar has its own on desktop). */
export function TopBell({ badges: initial }: { badges: Badges }) {
  const badges = useBadges(initial);
  const n = badges.notifications;
  return (
    <Link href="/notifications" className="top-bell" aria-label={n ? `Notifications, ${n} unread` : "Notifications"}>
      <IconBell size={21} />
      {n > 0 ? <span className="tab-badge">{n > 99 ? "99+" : n}</span> : null}
    </Link>
  );
}
