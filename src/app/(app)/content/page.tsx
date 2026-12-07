import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isMonth, monthDays, shiftMonth, thisMonth, weekday } from "@/lib/attendance";
import { getCurrentMember } from "@/lib/auth";
import { getClients } from "@/lib/clients";
import { canEditContent, countsForMonth, entriesForDay, entriesForMonth, TYPES, type ContentEntry } from "@/lib/content";
import { mongoEnabled } from "@/lib/db";
import { allMembers } from "@/lib/members";
import { dateKey, formatDate, shiftDateKey } from "@/lib/time";
import { PageHeader } from "@/components/PageHeader";
import { NavSelect } from "@/components/NavSelect";
import { AddEntryButton, EntryItem, InlineStatus, InlineYesNo, TypeBadge, type ClientOption, type EntryView } from "./ContentUI";

export const metadata: Metadata = { title: "Content Calendar – Workspace EC4U" };
export const dynamic = "force-dynamic";

const VIEWS = { day: "Daily deliverables", client: "Client calendar", master: "Master calendar", list: "Master deliverables" } as const;
type ViewKey = keyof typeof VIEWS;
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const isDay = (v?: string): v is string => Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v));
const monthLabel = (m: string) => new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`));

type SP = Promise<{ view?: string; date?: string; client?: string; month?: string; type?: string }>;
type Ctx = { canEdit: boolean; options: ClientOption[]; toView: (e: ContentEntry) => EntryView };

/** "2 posters · 1 reel · 1 shoot" style summary. */
function summary(entries: { type: string; shootRequired: boolean }[]) {
  const parts = TYPES.map((t) => [t, entries.filter((e) => e.type === t).length] as const)
    .filter(([, n]) => n)
    .map(([t, n]) => `${n} ${t.toLowerCase()}${n === 1 ? "" : "s"}`);
  const shoots = entries.filter((e) => e.shootRequired).length;
  if (shoots) parts.push(`${shoots} ${shoots === 1 ? "shoot" : "shoots"}`);
  return parts.join(" · ");
}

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
  const view: ViewKey = sp.view && sp.view in VIEWS ? (sp.view as ViewKey) : "day";
  const canEdit = canEditContent(me);
  const [clients, members] = await Promise.all([getClients(), allMembers()]);
  const clientName = new Map(clients.map((c) => [c.id, c.name]));
  const memberName = new Map(members.map((m) => [m.id, m.name]));
  const options = clients.filter((c) => !c.hidden).map((c) => ({ id: c.id, name: c.name }));
  const toView = (e: ContentEntry): EntryView => ({
    ...e,
    clientName: clientName.get(e.clientId) ?? "—",
    dateLabel: formatDate(e.date, true),
    byLine: `Added by ${memberName.get(e.createdBy) ?? "someone"}${e.updatedBy ? ` · last updated by ${memberName.get(e.updatedBy) ?? "someone"}` : ""}`,
  });
  const ctx: Ctx = { canEdit, options, toView };
  const month = isMonth(sp.month) ? sp.month : thisMonth();

  return (
    <>
      <PageHeader title="Content Calendar" status={canEdit ? "You can plan and update deliverables" : "Everyone can update statuses; Content & Admin teams plan"}>
        <div className="m-show">
          <NavSelect label="View" value={view} searchable={false} options={(Object.keys(VIEWS) as ViewKey[]).map((k) => ({ value: k, label: VIEWS[k], href: k === "day" ? "/content" : `/content?view=${k}` }))} />
        </div>
        <nav className="tabs m-hide" aria-label="View">
          {(Object.keys(VIEWS) as ViewKey[]).map((k) => (
            <Link key={k} href={k === "day" ? "/content" : `/content?view=${k}`} className={view === k ? "tab active" : "tab"} aria-current={view === k ? "page" : undefined}>
              {VIEWS[k]}
            </Link>
          ))}
        </nav>
      </PageHeader>
      {view === "day" ? (
        <DayView date={isDay(sp.date) ? sp.date : dateKey()} {...ctx} />
      ) : view === "client" ? (
        <ClientView clientId={sp.client && clientName.has(sp.client) ? sp.client : (options[0]?.id ?? "")} month={month} {...ctx} />
      ) : view === "master" ? (
        <MasterCalendar month={month} type={TYPES.find((t) => t === sp.type)} {...ctx} />
      ) : (
        <MasterList month={month} clientId={sp.client && clientName.has(sp.client) ? sp.client : undefined} type={TYPES.find((t) => t === sp.type)} {...ctx} />
      )}
    </>
  );
}

function MonthNav({ month, href }: { month: string; href: (m: string) => string }) {
  return (
    <nav className="tabs" aria-label="Month">
      <Link className="tab" href={href(shiftMonth(month, -1))} aria-label="Previous month">
        ←
      </Link>
      <span className="tab active">{monthLabel(month)}</span>
      <Link className="tab" href={href(shiftMonth(month, 1))} aria-label="Next month">
        →
      </Link>
    </nav>
  );
}

/** Monday-first month grid; `cell` renders each day's content. */
function MonthGrid({ month, cell }: { month: string; cell: (d: string) => React.ReactNode }) {
  const days = monthDays(month);
  const blanks = (weekday(days[0]!) + 6) % 7;
  const today = dateKey();
  return (
    <div className="cal-scroll m-hide">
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
              {cell(d)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const Legend = () => (
  <p className="muted small att-legend">
    {TYPES.map((t) => (
      <span key={t} className="legend-item">
        <TypeBadge type={t} /> {t}
      </span>
    ))}
    <span className="legend-item">
      <span className="ce-shoot-dot" aria-hidden="true" /> Shoot required
    </span>
  </p>
);

/** Phones: the month as a date-wise list (only days with deliverables) instead of the 7-column grid. */
function Agenda({ entries, clients, canEdit, empty }: { entries: EntryView[]; clients: ClientOption[]; canEdit: boolean; empty: string }) {
  const days = [...new Set(entries.map((e) => e.date))].sort();
  const today = dateKey();
  return (
    <div className="m-show agenda">
      {days.length === 0 ? <p className="empty">{empty}</p> : null}
      {days.map((d) => (
        <section key={d} className="agenda-day" aria-label={formatDate(d, true)}>
          <h3 className={d === today ? "agenda-date today" : "agenda-date"}>
            <Link href={`/content?date=${d}`}>
              {d === today ? "Today · " : ""}
              {formatDate(d, true)}
            </Link>
          </h3>
          <ul className="ce-list">
            {entries
              .filter((e) => e.date === d)
              .map((e) => (
                <li key={e.id}>
                  <EntryItem entry={e} clients={clients} canEdit={canEdit} />
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/* ---------- daily deliverables ---------- */

async function DayView({ date, canEdit, options, toView }: { date: string } & Ctx) {
  const entries = (await entriesForDay(date)).map(toView).sort((a, b) => a.clientName.localeCompare(b.clientName) || a.type.localeCompare(b.type));
  const today = dateKey();
  return (
    <section className="card grow-card" aria-labelledby="day-title">
      <div className="row-between wrap">
        <div>
          <h2 id="day-title" className="h-light h-sm">
            {date === today ? "Today · " : ""}
            {formatDate(date, true)}
          </h2>
          <p className="muted small">{entries.length ? summary(entries) : "Nothing planned for this day."}</p>
        </div>
        <div className="admin-filters">
          <nav className="tabs" aria-label="Day">
            <Link className="tab" href={`/content?date=${shiftDateKey(date, -1)}`} aria-label="Previous day">
              ←
            </Link>
            {date !== today ? (
              <Link className="tab" href="/content">
                Today
              </Link>
            ) : null}
            <Link className="tab" href={`/content?date=${shiftDateKey(date, 1)}`} aria-label="Next day">
              →
            </Link>
          </nav>
          <form action="/content" className="admin-filters m-hide">
            <label className="pill-field">
              Date
              <input type="date" name="date" defaultValue={date} />
            </label>
            <button type="submit" className="btn btn-secondary">
              Show
            </button>
          </form>
          {canEdit ? <AddEntryButton clients={options} date={date} fab /> : null}
        </div>
      </div>
      <ul className="ce-list">
        {entries.map((e) => (
          <li key={e.id}>
            <EntryItem entry={e} clients={options} canEdit={canEdit} />
          </li>
        ))}
      </ul>
      {entries.length === 0 ? <p className="empty">No deliverables planned for {formatDate(date)}.{canEdit ? " Use “Add deliverable”, or plan a month in Client calendar." : ""}</p> : null}
    </section>
  );
}

/* ---------- client calendar ---------- */

async function ClientView({ clientId, month, canEdit, options, toView }: { clientId: string; month: string } & Ctx) {
  const [entries, counts] = await Promise.all([clientId ? entriesForMonth(month, { clientId }) : Promise.resolve([]), countsForMonth(month)]);
  const byDay = new Map<string, EntryView[]>();
  for (const e of entries.map(toView)) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
  const today = dateKey();
  return (
    <section className="card grow-card" aria-labelledby="cc-title">
      <div className="row-between wrap">
        <div>
          <h2 id="cc-title" className="h-light h-sm">
            {options.find((c) => c.id === clientId)?.name ?? "Client"} · {monthLabel(month)}
          </h2>
          <p className="muted small">{entries.length ? summary(entries) : "Nothing planned this month yet."}</p>
        </div>
        <div className="admin-filters">
          <NavSelect
            label="Client"
            value={clientId}
            options={options.map((c) => ({ value: c.id, label: c.name, hint: counts.get(c.id) ? String(counts.get(c.id)) : undefined, href: `/content?view=client&client=${c.id}&month=${month}` }))}
          />
          <MonthNav month={month} href={(m) => `/content?view=client&client=${clientId}&month=${m}`} />
          {canEdit && clientId ? <AddEntryButton clients={options} clientId={clientId} date={month === thisMonth() ? today : `${month}-01`} lockClient fab /> : null}
        </div>
      </div>
      <Legend />
      <Agenda entries={[...byDay.values()].flat()} clients={options} canEdit={canEdit} empty="Nothing planned for this client this month yet." />
      <MonthGrid
        month={month}
        cell={(d) => (
          <>
            <div className="ce-cell-head">
              <Link href={`/content?date=${d}`} className="cal-day" title="See all clients for this day">
                {Number(d.slice(8))}
              </Link>
              {canEdit ? <AddEntryButton clients={options} clientId={clientId} date={d} small lockClient /> : null}
            </div>
            {(byDay.get(d) ?? []).map((e) => (
              <EntryItem key={e.id} entry={e} clients={options} canEdit={canEdit} variant="chip" />
            ))}
          </>
        )}
      />
    </section>
  );
}

/* ---------- master calendar (all clients) ---------- */

async function MasterCalendar({ month, type, canEdit, options, toView }: { month: string; type?: string } & Ctx) {
  const entries = (await entriesForMonth(month, { type })).map(toView);
  const byDay = new Map<string, EntryView[]>();
  for (const e of entries) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
  for (const list of byDay.values()) list.sort((a, b) => a.clientName.localeCompare(b.clientName));
  const href = (m: string, t = type) => `/content?view=master&month=${m}${t ? `&type=${t}` : ""}`;
  return (
    <section className="card grow-card" aria-labelledby="mc-title">
      <div className="row-between wrap">
        <div>
          <h2 id="mc-title" className="h-light h-sm">
            Master calendar · {monthLabel(month)}
          </h2>
          <p className="muted small">{entries.length ? `${summary(entries)} across ${new Set(entries.map((e) => e.clientId)).size} clients` : "Nothing planned this month yet."}</p>
        </div>
        <div className="admin-filters">
          <nav className="tabs" aria-label="Type">
            <Link className={!type ? "tab active" : "tab"} href={href(month, "")}>
              All
            </Link>
            {TYPES.map((t) => (
              <Link key={t} className={type === t ? "tab active" : "tab"} href={href(month, t)}>
                {t}
              </Link>
            ))}
          </nav>
          <MonthNav month={month} href={(m) => href(m)} />
          {canEdit ? <AddEntryButton clients={options} date={month === thisMonth() ? dateKey() : `${month}-01`} fab /> : null}
        </div>
      </div>
      <Legend />
      <Agenda entries={[...byDay.values()].flat().sort((a, b) => a.date.localeCompare(b.date))} clients={options} canEdit={canEdit} empty="Nothing planned this month yet." />
      <MonthGrid
        month={month}
        cell={(d) => (
          <>
            <div className="ce-cell-head">
              <Link href={`/content?date=${d}`} className="cal-day" title="Open this day's deliverables">
                {Number(d.slice(8))}
              </Link>
              {canEdit ? <AddEntryButton clients={options} date={d} small /> : null}
            </div>
            {(byDay.get(d) ?? []).map((e) => (
              <EntryItem key={e.id} entry={e} clients={options} canEdit={canEdit} variant="client" />
            ))}
          </>
        )}
      />
    </section>
  );
}

/* ---------- master deliverables (table) ---------- */

async function MasterList({ month, clientId, type, canEdit, options, toView }: { month: string; clientId?: string; type?: string } & Ctx) {
  const rows = (await entriesForMonth(month, { clientId, type })).map(toView);
  const listHref = (m: string, c: string, t: string) => `/content?view=list&month=${m}${c ? `&client=${c}` : ""}${t ? `&type=${t}` : ""}`;
  const q = (m: string) => `/content?view=list&month=${m}${clientId ? `&client=${clientId}` : ""}${type ? `&type=${type}` : ""}`;
  const done = rows.filter((r) => r.posted).length;
  return (
    <section className="card grow-card" aria-labelledby="ml-title">
      <div className="row-between wrap">
        <div>
          <h2 id="ml-title" className="h-light h-sm">
            Master deliverables · {monthLabel(month)}
          </h2>
          <p className="muted small">{rows.length ? `${rows.length} deliverables · ${done} posted · change a status right in the table` : "No deliverables match."}</p>
        </div>
        <div className="admin-filters">
          <NavSelect
            label="Client"
            value={clientId ?? ""}
            options={[{ value: "", label: "All clients", href: listHref(month, "", type ?? "") }, ...options.map((c) => ({ value: c.id, label: c.name, href: listHref(month, c.id, type ?? "") }))]}
          />
          <NavSelect
            label="Type"
            value={type ?? ""}
            searchable={false}
            options={[{ value: "", label: "All types", href: listHref(month, clientId ?? "", "") }, ...TYPES.map((t) => ({ value: t, label: t, href: listHref(month, clientId ?? "", t) }))]}
          />
          <MonthNav month={month} href={q} />
          {canEdit ? <AddEntryButton clients={options} date={month === thisMonth() ? dateKey() : `${month}-01`} fab /> : null}
        </div>
      </div>
      <Agenda entries={[...rows].sort((a, b) => a.date.localeCompare(b.date) || a.clientName.localeCompare(b.clientName))} clients={options} canEdit={canEdit} empty="No deliverables match." />
      <div className="table-wrap m-hide">
        <table className="table ce-table">
          <thead>
            <tr>
              <th scope="col" className="ce-pin">
                Deliverable
              </th>
              <th scope="col">Date</th>
              <th scope="col">Type</th>
              <th scope="col">Niche</th>
              <th scope="col">Shoot req.</th>
              <th scope="col">Shoot status</th>
              <th scope="col">Script status</th>
              <th scope="col">Deliverable status</th>
              <th scope="col">Shared</th>
              <th scope="col">Confirmed</th>
              <th scope="col">Posted</th>
              <th scope="col">
                <span className="sr-only">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <th scope="row" className="ce-pin">
                  <span className="ce-pin-client">{r.clientName}</span>
                  <span className="ce-pin-title">{r.title}</span>
                </th>
                <td className="nowrap">{formatDate(r.date)}</td>
                <td>
                  <span className="nowrap">
                    <TypeBadge type={r.type} /> {r.type}
                  </span>
                </td>
                <td>{r.niche || <span className="muted">—</span>}</td>
                <td>{r.shootRequired ? "Yes" : "No"}</td>
                <td>
                  <InlineStatus id={r.id} field="shootStatus" options="shoot" value={r.shootStatus} label={`Shoot status: ${r.clientName}, ${r.title}`} />
                </td>
                <td>
                  <InlineStatus id={r.id} field="scriptStatus" options="script" value={r.scriptStatus} label={`Script status: ${r.clientName}, ${r.title}`} />
                </td>
                <td>
                  <InlineStatus id={r.id} field="deliverableStatus" options="deliverable" value={r.deliverableStatus} label={`Deliverable status: ${r.clientName}, ${r.title}`} />
                </td>
                <td>
                  <InlineYesNo id={r.id} field="shared" value={r.shared} label={`Shared with client: ${r.clientName}, ${r.title}`} />
                </td>
                <td>
                  <InlineYesNo id={r.id} field="confirmed" value={r.confirmed} label={`Confirmed by client: ${r.clientName}, ${r.title}`} />
                </td>
                <td>
                  <InlineYesNo id={r.id} field="posted" value={r.posted} label={`Posted: ${r.clientName}, ${r.title}`} />
                </td>
                <td>
                  <EntryItem entry={r} clients={options} canEdit={canEdit} variant="button" />
                </td>
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={12} className="empty">
                  No deliverables for {monthLabel(month)}
                  {clientId ? ` · ${options.find((c) => c.id === clientId)?.name}` : ""}.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}
