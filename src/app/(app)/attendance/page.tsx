import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { attendance, getHolidays, getLeaves, isMonth, monthDays, shiftMonth, summarize, thisMonth, weekday } from "@/lib/attendance";
import { getCurrentMember } from "@/lib/auth";
import { teamById } from "@/lib/data";
import { mongoEnabled } from "@/lib/db";
import { dateKey, formatDate, formatTime, shiftDateKey } from "@/lib/time";
import { PageHeader } from "@/components/PageHeader";
import { statusClass } from "@/lib/attendance-style";
import { ApplyLeaveButton, CancelLeaveButton } from "./AttendanceUI";

export const metadata: Metadata = { title: "Attendance – Workspace EC4U" };
export const dynamic = "force-dynamic";

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const monthLabel = (m: string) => new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`));

type SP = Promise<{ month?: string }>;

export default async function AttendancePage({ searchParams }: { searchParams: SP }) {
  const me = await getCurrentMember();
  if (!me) redirect("/login");
  if (!mongoEnabled()) {
    return (
      <>
        <PageHeader title="Attendance" status="Setup needed" />
        <section className="card">Attendance needs MongoDB (MONGODB_URI) on the server.</section>
      </>
    );
  }

  const sp = await searchParams;
  const month = isMonth(sp.month) ? sp.month : thisMonth();
  const days = monthDays(month);
  const today = dateKey();
  const [map, leaves, holidays] = await Promise.all([
    attendance([me.id], days[0]!, days[days.length - 1]!),
    getLeaves(me.id, shiftDateKey(today, -7), shiftDateKey(today, 120)),
    getHolidays(today, shiftDateKey(today, 90)),
  ]);
  const mine = map.get(me.id) ?? [];
  const sum = summarize(mine);
  const blanks = (weekday(days[0]!) + 6) % 7; // Monday-first grid

  return (
    <>
      <PageHeader title="Attendance" status={`${me.name} · ${teamById(me.teamId)?.name ?? ""}`}>
        <ApplyLeaveButton today={today} min={shiftDateKey(today, -7)} max={shiftDateKey(today, 120)} />
      </PageHeader>

      <div className="stats">
        <div className="stat card">
          <span className="stat-label">Present</span>
          <span className="stat-value">{sum.Present}</span>
          <span className="stat-note good">of {sum["Working days"]} working days so far</span>
        </div>
        <div className="stat card">
          <span className="stat-label">Leave</span>
          <span className="stat-value">{sum.Leave + sum["Half day"] / 2}</span>
          <span className="stat-note info">
            {sum.Leave} full · {sum["Half day"]} half {sum["Half day"] === 1 ? "day" : "days"}
          </span>
        </div>
        <div className="stat card">
          <span className="stat-label">Not updated</span>
          <span className="stat-value">{sum["Not updated"] + sum.Absent}</span>
          <span className="stat-note warn">{sum.Absent ? `${sum.Absent} marked absent by Admin` : "days without an update or leave"}</span>
        </div>
        <div className="stat card">
          <span className="stat-label">Holidays</span>
          <span className="stat-value">{sum.Holiday}</span>
          <span className="stat-note info">this month</span>
        </div>
      </div>

      <div className="split">
        <section className="card grow-card" aria-labelledby="cal-title">
          <div className="row-between wrap">
            <h2 id="cal-title" className="h-light h-sm">
              {monthLabel(month)}
            </h2>
            <nav className="tabs" aria-label="Month">
              <Link className="tab" href={`/attendance?month=${shiftMonth(month, -1)}`}>
                ← {monthLabel(shiftMonth(month, -1)).split(" ")[0]}
              </Link>
              {month !== thisMonth() ? (
                <Link className="tab" href="/attendance">
                  This month
                </Link>
              ) : null}
              <Link className="tab" href={`/attendance?month=${shiftMonth(month, 1)}`}>
                {monthLabel(shiftMonth(month, 1)).split(" ")[0]} →
              </Link>
            </nav>
          </div>
          <div className="cal-scroll">
            <div className="cal" role="table" aria-label={`Attendance for ${monthLabel(month)}`}>
              <div className="cal-row" role="row">
                {WEEK.map((w) => (
                  <div key={w} className="cal-head" role="columnheader">
                    {w}
                  </div>
                ))}
              </div>
              <div className="cal-grid">
                {Array.from({ length: blanks }, (_, i) => (
                  <div key={`b${i}`} className="cal-cell cal-blank" aria-hidden="true" />
                ))}
                {mine.map((d) => (
                  <div key={d.date} className={`cal-cell ${d.date === today ? "cal-today" : ""}`} data-att={statusClass(d.status)} role="cell" aria-label={`${formatDate(d.date)}: ${d.status ?? "no status yet"}`}>
                    <span className="cal-day">{Number(d.date.slice(8))}</span>
                    {d.status ? <span className={`att ${statusClass(d.status)}`}>{d.status}</span> : null}
                    {d.status === "Present" && d.detail ? <span className="cal-note">{formatTime(d.detail)}</span> : null}
                    {d.status === "Holiday" || d.source === "leave" || d.source === "admin" ? (
                      <span className="cal-note" title={d.detail}>
                        {d.source === "admin" ? `Admin${d.detail ? `: ${d.detail}` : ""}` : d.detail}
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          </div>
          {/* Phones: the grid shows colours only; the days with a status are listed here, newest first. */}
          <p className="m-show muted small att-legend att-key">
            {(["Present", "Half day", "Leave", "Not updated", "Holiday"] as const).map((s) => (
              <span key={s} className="legend-item">
                <span className={`att-swatch ${statusClass(s)}`} aria-hidden="true" /> {s}
              </span>
            ))}
          </p>
          <ul className="m-show att-days">
            {mine
              .filter((d) => d.date <= today && d.status && d.status !== "Week off")
              .reverse()
              .map((d) => (
                <li key={d.date} className="att-day">
                  <span className="att-day-date">{formatDate(d.date, true)}</span>
                  <span className="att-day-note">
                    {d.status === "Present" && d.detail ? formatTime(d.detail) : d.source === "admin" ? `Admin${d.detail ? `: ${d.detail}` : ""}` : d.status === "Holiday" || d.source === "leave" ? d.detail : ""}
                  </span>
                  <span className={`att ${statusClass(d.status)}`}>{d.status}</span>
                </li>
              ))}
          </ul>
        </section>

        <aside className="timeline" aria-label="Leaves and holidays">
          <h2 className="h-light h-sm">My leaves</h2>
          {leaves.filter((l) => l.date >= today).length === 0 ? (
            <p className="muted small">No upcoming leave. Use “Apply leave” to add one.</p>
          ) : (
            <ul className="timeline-list">
              {leaves
                .filter((l) => l.date >= shiftDateKey(today, -7))
                .map((l) => (
                  <li key={l.date} className="timeline-item">
                    <div className="grow min0">
                      <div className="ti-title">
                        {formatDate(l.date, true)} · {l.kind === "half" ? "Half day" : "Full day"}
                      </div>
                      {l.reason ? <div className="ti-meta">{l.reason}</div> : null}
                    </div>
                    <CancelLeaveButton date={l.date} label={formatDate(l.date, true)} />
                  </li>
                ))}
            </ul>
          )}
          <h2 className="h-light h-sm">Upcoming holidays</h2>
          {holidays.length === 0 ? (
            <p className="muted small">None in the next 3 months.</p>
          ) : (
            <ul className="timeline-list">
              {holidays.map((h) => (
                <li key={h.date} className="timeline-item">
                  <div className="grow min0">
                    <div className="ti-title">{h.name}</div>
                    <div className="ti-meta">{formatDate(h.date, true)}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </>
  );
}
