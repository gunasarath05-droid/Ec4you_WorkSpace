import { redirect } from "next/navigation";
import { getCurrentMember } from "@/lib/auth";
import { teamById } from "@/lib/data";
import { Sidebar } from "@/components/Sidebar";
import { isAdminEmail } from "@/lib/admin";
import { getBadges } from "@/app/actions";
import { LiveClock } from "@/components/LiveClock";
import { Avatar } from "@/components/Avatar";
import { MobileTabBar, TopBell } from "@/components/MobileNav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await getCurrentMember();
  if (!me) redirect("/login");
  const team = teamById(me.teamId)!;
  const badges = await getBadges();

  return (
    <div className="app-bg">
      <header className="topbar">
        <div className="brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="brand-mark" src="/brand/ec4you-mark.png" alt="" width={38} height={38} />
          <span className="brand-name">Workspace EC4U</span>
        </div>
        <div className="top-pill">
          <span className="desktop-only top-clock">
            <LiveClock />
          </span>
          <span className="vr desktop-only" aria-hidden="true" />
          <span className="mobile-only">
            <TopBell badges={badges} />
          </span>
          <Avatar name={me.name} color="#1F2937" size={34} />
        </div>
      </header>
      <div className="frame">
        <Sidebar user={{ name: me.name, teamName: team.name, color: team.color }} isAdmin={isAdminEmail(me.email)} badges={badges} />
        <main className="content">{children}</main>
      </div>
      <MobileTabBar user={{ name: me.name, teamName: team.name, color: team.color }} isAdmin={isAdminEmail(me.email)} badges={badges} />
    </div>
  );
}
