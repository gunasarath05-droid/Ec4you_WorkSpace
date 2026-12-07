import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isMonth, monthDays, shiftMonth, thisMonth, weekday } from "@/lib/attendance";
import { getCurrentMember } from "@/lib/auth";
import { getClients } from "@/lib/clients";
import { canEditContent, countsForMonth, entriesForClientMonth, entriesForDay, type ContentEntry } from "@/lib/content";
import { mongoEnabled } from "@/lib/db";
import { allMembers } from "@/lib/members";
import { dateKey, formatDate, shiftDateKey } from "@/lib/time";
import { PageHeader } from "@/components/PageHeader";
import { AddEntryButton, EntryItem, type EntryView } from "./ContentUI";

export const metadata: Metadata = { title: "Content Calendar – Workspace EC4U" };
export const dynamic = "force-dynamic";

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const isDay = (v?: string): v is string => Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v));
const monthLabel = (m: string) => new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`));

type SP = Promise<{ view?: string; date?: string; client?: string; month?: string }>;

export default async function ContentPage({ searchParams }: { searchParams: SP }) {
  const me = await getCurrentMember();
  if (!me) redirect("/login");
  if (!mongoEnabled()) {
    return (
      <>
        <PageHeader title="Content Calendar" status="Setup needed" />
        <section className="card">The content calendar needs MongoDB (MONGODB_URI) on the server.</section>
      </>
    );
  }

  const sp = await searchParams;
  const view = sp.view === "client" ? "client" : "day";
  const canEdit = canEditContent(me);
  const [clients, members] = await Promise.all([getClients(), allMembers()]);
  const clientName = new Map(clients.map((c) => [c.id, c.name]));
  const memberName = new Map(members.map((m) => [m.id, m.name]));
  const options = clients.filter((c) => !c.hidden).map((c) => ({ id: c.id, name: c.name }));
  const toView = (e: ContentEntry): EntryView => ({
    id: e.id,
    clientId: e.clientId,
    clientName: clientName.get(e.clientId) ?? "—",
    date: e.date,
    dateLabel: formatDate(e.date, true),
    creative: e.creative,
    concept: e.concept,
    shoot: e.shoot,
    byLine: `Added by ${memberName.get(e.createdBy) ?? "someone"}${e.updatedBy ? ` · last edited by ${memberName.get(e.updatedBy) ?? "someone"}` : ""}`,
  });

  return (
    <>
      <PageHeader title="Content Calendar" status={canEdit ? "You can add and edit entries" : "Planned posters and reels for every client"}>
        <nav className="tabs" aria-label="View">
          <Link href="/content" className={view === "day" ? "tab active" : "tab"} aria-current={view === "day" ? "page" : undefined}>
            Daily deliverables
          </Link>
          <Link href="/content?view=client" className={view === "client" ? "tab active" : "tab"} aria-current={view === "client" ? "page" : undefined}>
            Client calendar
          </Link>
        </nav>
      </PageHeader>
      {view === "day" ? (
        <DayView date={isDay(sp.date) ? sp.date : dateKey()} canEdit={canEdit} options={options} toView={toView} />
      ) : (
        <ClientView
          clientId={sp.client && clientName.has(sp.client) ? sp.client : (options[0]?.id ?? "")}
          month={isMonth(sp.month) ? sp.month : thisMonth()}
          canEdit={canEdit}
          options={options}
          toView={toView}
        />
      )}
    </>
  );
}

/* ---------- daily deliverables ---------- */

async function DayView({ date, canEdit, options, toView }: { date: string; canEdit: boolean; options: { id: string; name: string }[]; toView: (e: ContentEntry) => EntryView }) {
  const entries = (await entriesForDay(date)).map(toView).sort((a, b) => a.clientName.localeCompare(b.clientName) || a.creative.localeCompare(b.creative));
  const today = dateKey();
  const posters = entries.filter((e) => e.creative === "Poster").length;
  const reels = entries.length - posters;
  const shoots = entries.filter((e) => e.shoot).length;
  const nav = (d: string) => `/content?date=${d}`;
  return (
    <section className="card grow-card" aria-labelledby="day-title">
      <div className="row-between wrap">
        <div>
          <h2 id="day-title" className="h-light h-sm">
            {date === today ? "Today · " : ""}
            {formatDate(date, true)}
          </h2>
          <p className="muted small">
            {entries.length ? `${posters} ${posters === 1 ? "poster" : "posters"} · ${reels} ${reels === 1 ? "reel" : "reels"} · ${shoots} ${shoots === 1 ? "shoot" : "shoots"}` : "Nothing planned for this day."}
          </p>
        </div>
        <div className="admin-filters">
          <nav className="tabs" aria-label="Day">
            <Link className="tab" href={nav(shiftDateKey(date, -1))} aria-label="Previous day">
              ←
            </Link>
            {date !== today ? (
              <Link className="tab" href="/content">
                Today
              </Link>
            ) : null}
            <Link className="tab" href={nav(shiftDateKey(date, 1))} aria-label="Next day">
              →
            </Link>
          </nav>
          <form action="/content" className="admin-filters">
            <label className="pill-field">
              Date
              <input type="date" name="date" defaultValue={date} />
            </label>
            <button type="submit" className="btn btn-secondary">
              Show
            </button>
          </form>
          {canEdit ? <AddEntryButton clients={options} date={date} /> : null}
        </div>
      </div>
      <ul className="ce-list">
        {entries.map((e) => (
          <li key={e.id}>
            <EntryItem entry={e} clients={options} canEdit={canEdit} />
          </li>
        ))}
      </ul>
      {entries.length === 0 ? (
        <p className="empty">
          No posters or reels planned for {formatDate(date)}.{canEdit ? " Use “Add entry”, or plan a whole month in Client calendar." : ""}
        </p>
      ) : null}
    </section>
  );
}

/* ---------- client calendar ---------- */

async function ClientView({ clientId, month, canEdit, options, toView }: { clientId: string; month: string; canEdit: boolean; options: { id: string; name: string }[]; toView: (e: ContentEntry) => EntryView }) {
  const [entries, counts] = await Promise.all([clientId ? entriesForClientMonth(clientId, month) : Promise.resolve([]), countsForMonth(month)]);
  const byDay = new Map<string, EntryView[]>();
  for (const e of entries.map(toView)) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
  const days = monthDays(month);
  const blanks = (weekday(days[0]!) + 6) % 7;
  const today = dateKey();
  const posters = entries.filter((e) => e.creative === "Poster").length;
  const link = (m: string) => `/content?view=client&client=${clientId}&month=${m}`;

  return (
    <section className="card grow-card" aria-labelledby="cc-title">
      <div className="row-between wrap">
        <div>
          <h2 id="cc-title" className="h-light h-sm">
            {options.find((c) => c.id === clientId)?.name ?? "Client"} · {monthLabel(month)}
          </h2>
          <p className="muted small">
            {entries.length ? `${posters} ${posters === 1 ? "poster" : "posters"} · ${entries.length - posters} ${entries.length - posters === 1 ? "reel" : "reels"} · ${entries.filter((e) => e.shoot).length} with shoot` : "Nothing planned this month yet."}
          </p>
        </div>
        <div className="admin-filters">
          <form action="/content" className="admin-filters">
            <input type="hidden" name="view" value="client" />
            <input type="hidden" name="month" value={month} />
            <select name="client" defaultValue={clientId} className="input input-sm" aria-label="Client">
              {options.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {counts.get(c.id) ? ` (${counts.get(c.id)})` : ""}
                </option>
              ))}
            </select>
            <button type="submit" className="btn btn-secondary">
              Show
            </button>
          </form>
          <nav className="tabs" aria-label="Month">
            <Link className="tab" href={link(shiftMonth(month, -1))} aria-label="Previous month">
              ←
            </Link>
            <span className="tab active">{monthLabel(month).split(" ")[0]}</span>
            <Link className="tab" href={link(shiftMonth(month, 1))} aria-label="Next month">
              →
            </Link>
          </nav>
          {canEdit && clientId ? <AddEntryButton clients={options} clientId={clientId} date={month === thisMonth() ? today : `${month}-01`} lockClient /> : null}
        </div>
      </div>
      <div className="cal-scroll">
        <div className="cal ce-cal">
          <div className="cal-row">
            {WEEK.map((w) => (
              <div key={w} className="cal-head">
                {w}
              </div>
            ))}
          </div>
          <div className="cal-grid">
            {Array.from({ length: blanks }, (_, i) => (
              <div key={`b${i}`} className="cal-cell cal-blank" aria-hidden="true" />
            ))}
            {days.map((d) => (
              <div key={d} className={`cal-cell ce-cell ${d === today ? "cal-today" : ""}`} aria-label={formatDate(d, true)}>
                <div className="ce-cell-head">
                  <Link href={`/content?date=${d}`} className="cal-day" title="See all clients for this day">
                    {Number(d.slice(8))}
                  </Link>
                  {canEdit ? <AddEntryButton clients={options} clientId={clientId} date={d} small lockClient /> : null}
                </div>
                {(byDay.get(d) ?? []).map((e) => (
                  <EntryItem key={e.id} entry={e} clients={options} canEdit={canEdit} compact />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
