"use client";

import { useEffect, useState, useTransition } from "react";
import { Dialog, ErrorText, useRun } from "@/components/Dialog";
import { Select } from "@/components/Select";
import type { DeliverableStatus, DeliverableType, ScriptStatus, ShootStatus, StatusInput } from "@/lib/content";
import { addContentEntry, deleteContentEntry, updateContentEntry, updateContentStatus } from "./actions";

/* Option lists (kept here as plain data so this client file doesn't import server code). */
const TYPES: DeliverableType[] = ["Poster", "Reel", "Carousel", "Story"];
const LETTER: Record<DeliverableType, string> = { Poster: "P", Reel: "R", Carousel: "C", Story: "S" };
const NICHES = ["Edutainment", "Entertainment", "Promotional", "Awareness", "Informational"];
const SHOOT: ShootStatus[] = ["Not needed", "Pending", "Scheduled", "Done"];
const SCRIPT: ScriptStatus[] = ["Not started", "Writing", "Review", "Approved"];
const DELIVERABLE: DeliverableStatus[] = ["Not started", "Designing", "Review", "Changes", "Ready"];

export type ClientOption = { id: string; name: string };
export type EntryView = {
  id: string;
  deliverableId: string;
  clientId: string;
  clientName: string;
  date: string;
  dateLabel: string;
  type: DeliverableType;
  title: string;
  niche: string;
  shootRequired: boolean;
  shootStatus: ShootStatus;
  scriptStatus: ScriptStatus;
  deliverableStatus: DeliverableStatus;
  shared: boolean;
  confirmed: boolean;
  posted: boolean;
  byLine?: string;
};

type Plan = { clientId: string; date: string; type: DeliverableType; title: string; niche: string; shootRequired: boolean };
type Status = Required<StatusInput>;

const typeClass = (t: DeliverableType) => `ty-${t.toLowerCase()}`;
/** Done-ish values green, in-between amber, not started grey. */
export function statusTone(v: string): string {
  if (["Done", "Approved", "Ready", "Not needed"].includes(v)) return "st-done";
  if (["Not started", "Pending"].includes(v)) return "st-todo";
  return "st-mid";
}

export const TypeBadge = ({ type }: { type: DeliverableType }) => (
  <span className={`ty-letter ${typeClass(type)}`} title={type} aria-label={type}>
    {LETTER[type]}
  </span>
);

/* ---------- status fields (used by everyone) ---------- */

function StatusFields({ s, set, idp }: { s: Status; set: (s: Status) => void; idp: string }) {
  const sel = (label: string, key: "shootStatus" | "scriptStatus" | "deliverableStatus", options: string[]) => (
    <div className="field">
      <label htmlFor={`${key}-${idp}`}>{label}</label>
      <Select id={`${key}-${idp}`} label={label} value={s[key]} options={options.map((o) => ({ value: o, label: o }))} onChange={(v) => set({ ...s, [key]: v })} tone={statusTone(s[key])} />
    </div>
  );
  const yn = (label: string, key: "shared" | "confirmed" | "posted") => (
    <label className="check">
      <input type="checkbox" checked={s[key]} onChange={(e) => set({ ...s, [key]: e.target.checked })} />
      {label}
    </label>
  );
  return (
    <fieldset className="dialog-section ce-status">
      <legend className="dialog-label">Status</legend>
      <div className="field-row">
        {sel("Shoot status", "shootStatus", SHOOT)}
        {sel("Script status", "scriptStatus", SCRIPT)}
        {sel("Deliverable status", "deliverableStatus", DELIVERABLE)}
      </div>
      <div className="ce-checks">
        {yn("Shared with client", "shared")}
        {yn("Confirmed by client", "confirmed")}
        {yn("Posted", "posted")}
      </div>
    </fieldset>
  );
}

const statusOf = (e?: EntryView): Status => ({
  shootStatus: e?.shootStatus ?? "Not needed",
  scriptStatus: e?.scriptStatus ?? "Not started",
  deliverableStatus: e?.deliverableStatus ?? "Not started",
  shared: e?.shared ?? false,
  confirmed: e?.confirmed ?? false,
  posted: e?.posted ?? false,
});

/* ---------- full form (Content + Admin) ---------- */

function PlanForm({ entry, initial, clients, lockClient, onDone, onCancel }: { entry?: EntryView; initial: Plan; clients: ClientOption[]; lockClient?: boolean; onDone: () => void; onCancel: () => void }) {
  const [p, setP] = useState(initial);
  const [s, setS] = useState(statusOf(entry));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { pending, error, run } = useRun(onDone);
  const idp = entry?.id ?? "new";
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => (entry ? updateContentEntry(entry.id, p, s) : addContentEntry(p, s)));
      }}
    >
      <div className="field-row">
        <div className="field">
          <label htmlFor={`ce-client-${idp}`}>Client</label>
          <Select
            id={`ce-client-${idp}`}
            label="Client"
            placeholder="Select client"
            value={p.clientId}
            disabled={lockClient}
            options={clients.map((c) => ({ value: c.id, label: c.name }))}
            onChange={(v) => setP({ ...p, clientId: v })}
          />
        </div>
        <div className="field">
          <label htmlFor={`ce-date-${idp}`}>Date</label>
          <input id={`ce-date-${idp}`} type="date" className="input" value={p.date} onChange={(e) => setP({ ...p, date: e.target.value })} required />
        </div>
      </div>
      <fieldset className="dialog-section">
        <legend className="dialog-label">Deliverable type</legend>
        <div className="segmented wrap-seg">
          {TYPES.map((t) => (
            <label key={t} className={`seg ${p.type === t ? "seg-on" : ""}`}>
              <input type="radio" name={`type-${idp}`} checked={p.type === t} onChange={() => setP({ ...p, type: t })} />
              {t}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor={`ce-title-${idp}`}>Title</label>
        <input id={`ce-title-${idp}`} className="input" maxLength={200} value={p.title} onChange={(e) => setP({ ...p, title: e.target.value })} placeholder="World Soil Day" required />
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor={`ce-niche-${idp}`}>
            Niche <span className="optional">(optional)</span>
          </label>
          <Select
            id={`ce-niche-${idp}`}
            label="Niche"
            value={p.niche}
            options={[{ value: "", label: "—" }, ...NICHES.map((n) => ({ value: n, label: n }))]}
            onChange={(v) => setP({ ...p, niche: v })}
          />
        </div>
        <fieldset className="field dialog-section">
          <legend className="dialog-label">Shoot required?</legend>
          <div className="segmented">
            {[true, false].map((v) => (
              <label key={String(v)} className={`seg ${p.shootRequired === v ? "seg-on" : ""}`}>
                <input
                  type="radio"
                  name={`shoot-${idp}`}
                  checked={p.shootRequired === v}
                  onChange={() => {
                    setP({ ...p, shootRequired: v });
                    setS({ ...s, shootStatus: v ? (s.shootStatus === "Not needed" ? "Pending" : s.shootStatus) : "Not needed" });
                  }}
                />
                {v ? "Yes" : "No"}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <StatusFields s={s} set={setS} idp={idp} />
      <ErrorText error={error} />
      {confirmDelete && entry ? (
        <div className="confirm-row" role="alert">
          <span>
            Delete this {entry.type.toLowerCase()} for {entry.clientName}?
          </span>
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => setConfirmDelete(false)}>
            Keep it
          </button>
          <button type="button" className="btn btn-sm btn-danger" disabled={pending} onClick={() => run(() => deleteContentEntry(entry.id))}>
            {pending ? "Deleting…" : "Delete"}
          </button>
        </div>
      ) : null}
      <div className="dialog-foot">
        {entry && !confirmDelete ? (
          <button type="button" className="btn btn-danger-outline" onClick={() => setConfirmDelete(true)}>
            Delete
          </button>
        ) : null}
        <span className="grow" />
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn" disabled={pending}>
          {pending ? "Saving…" : entry ? "Save changes" : "Add to calendar"}
        </button>
      </div>
    </form>
  );
}

/* ---------- everyone else: plan read-only, statuses editable ---------- */

function StatusOnlyForm({ entry, onDone, onCancel }: { entry: EntryView; onDone: () => void; onCancel: () => void }) {
  const [s, setS] = useState(statusOf(entry));
  const { pending, error, run } = useRun(onDone);
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => updateContentStatus(entry.id, s));
      }}
    >
      <dl className="meta-grid">
        <div>
          <dt>Client</dt>
          <dd>{entry.clientName}</dd>
        </div>
        <div>
          <dt>Date</dt>
          <dd>{entry.dateLabel}</dd>
        </div>
        <div>
          <dt>Type</dt>
          <dd>{entry.type}</dd>
        </div>
        <div>
          <dt>Niche</dt>
          <dd>{entry.niche || "—"}</dd>
        </div>
        <div>
          <dt>Shoot required</dt>
          <dd>{entry.shootRequired ? "Yes" : "No"}</dd>
        </div>
      </dl>
      <StatusFields s={s} set={setS} idp={entry.id} />
      {entry.byLine ? <p className="small muted">{entry.byLine}</p> : null}
      <ErrorText error={error} />
      <div className="dialog-foot">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          Close
        </button>
        <button type="submit" className="btn" disabled={pending}>
          {pending ? "Saving…" : "Save status"}
        </button>
      </div>
    </form>
  );
}

/* ---------- entry in a list / calendar ---------- */

/** `fab`: on phones the button becomes a round "+" floating above the tab bar. */
export function AddEntryButton({ clients, clientId = "", date, small, lockClient, fab }: { clients: ClientOption[]; clientId?: string; date: string; small?: boolean; lockClient?: boolean; fab?: boolean }) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0);
  return (
    <>
      <button
        type="button"
        className={small ? "cal-add" : fab ? "btn fab-btn" : "btn"}
        aria-label={small ? `Add deliverable on ${date}` : undefined}
        title={small ? "Add deliverable" : undefined}
        onClick={() => {
          setKey((k) => k + 1);
          setOpen(true);
        }}
      >
        {small ? (
          "+"
        ) : fab ? (
          <>
            <span className="fab-plus" aria-hidden="true">
              +
            </span>
            <span className="fab-text">Add deliverable</span>
          </>
        ) : (
          "Add deliverable"
        )}
      </button>
      <Dialog title="Add deliverable" open={open} onClose={() => setOpen(false)}>
        {open ? (
          <PlanForm key={key} initial={{ clientId, date, type: "Poster", title: "", niche: "", shootRequired: false }} clients={clients} lockClient={lockClient} onDone={() => setOpen(false)} onCancel={() => setOpen(false)} />
        ) : null}
      </Dialog>
    </>
  );
}

/** variant: card (daily list) · chip (client calendar: letter + title) · client (master calendar: letter + client) · button (table "Edit"). */
export function EntryItem({ entry, clients, canEdit, variant = "card" }: { entry: EntryView; clients: ClientOption[]; canEdit: boolean; variant?: "card" | "chip" | "client" | "button" }) {
  const [open, setOpen] = useState(false);
  const label = `${entry.clientName} · ${entry.type} · ${entry.dateLabel}: ${entry.title}`;
  const trigger =
    variant === "card" ? (
      <button type="button" className="ce-card" onClick={() => setOpen(true)} aria-label={label}>
        <TypeBadge type={entry.type} />
        <span className="grow min0 ce-card-body">
          <span className="ce-client">
            {entry.clientName}
          </span>
          <span className="ce-concept">
            {entry.title}
            {entry.niche ? <span className="ce-niche"> · {entry.niche}</span> : null}
          </span>
          <span className="ce-pills">
            {entry.shootRequired ? <span className={`st ${statusTone(entry.shootStatus)}`}>Shoot: {entry.shootStatus}</span> : null}
            <span className={`st ${statusTone(entry.scriptStatus)}`}>Script: {entry.scriptStatus}</span>
            <span className={`st ${statusTone(entry.deliverableStatus)}`}>{entry.deliverableStatus}</span>
            {entry.posted ? <span className="st st-done">Posted</span> : entry.confirmed ? <span className="st st-done">Confirmed</span> : entry.shared ? <span className="st st-mid">Shared</span> : null}
          </span>
        </span>
      </button>
    ) : variant === "button" ? (
      <button type="button" className="btn btn-sm btn-secondary" onClick={() => setOpen(true)} aria-label={`${canEdit ? "Edit" : "Open"} ${entry.clientName}: ${entry.title}`}>
        {canEdit ? "Edit" : "Open"}
      </button>
    ) : (
      <button type="button" className={`ce-chip ${typeClass(entry.type)} ${entry.posted ? "ce-posted" : ""}`} onClick={() => setOpen(true)} aria-label={label}>
        <span className="ce-chip-type">{LETTER[entry.type]}</span>
        <span className="ce-chip-text">{variant === "client" ? entry.clientName : entry.title}</span>
        {entry.shootRequired ? <span className="ce-shoot-dot" title="Shoot required" aria-hidden="true" /> : null}
      </button>
    );
  return (
    <>
      {trigger}
      <Dialog title={canEdit ? `Edit · ${entry.clientName}` : `${entry.clientName} · ${entry.title}`} open={open} onClose={() => setOpen(false)}>
        {open ? (
          canEdit ? (
            <PlanForm
              entry={entry}
              initial={{ clientId: entry.clientId, date: entry.date, type: entry.type, title: entry.title, niche: entry.niche, shootRequired: entry.shootRequired }}
              clients={clients}
              onDone={() => setOpen(false)}
              onCancel={() => setOpen(false)}
            />
          ) : (
            <StatusOnlyForm entry={entry} onDone={() => setOpen(false)} onCancel={() => setOpen(false)} />
          )
        ) : null}
      </Dialog>
    </>
  );
}

/* ---------- inline editors for the Master deliverables table (anyone) ---------- */

export function InlineStatus({ id, field, value, options, label }: { id: string; field: "shootStatus" | "scriptStatus" | "deliverableStatus"; value: string; options: "shoot" | "script" | "deliverable"; label: string }) {
  const list = options === "shoot" ? SHOOT : options === "script" ? SCRIPT : DELIVERABLE;
  const [v, setV] = useState(value);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => setV(value), [value]);
  return (
    <Select
      size="xs"
      label={err ? `${label} (not saved: ${err})` : label}
      value={v}
      busy={pending}
      tone={statusTone(v)}
      invalid={Boolean(err)}
      options={list.map((o) => ({ value: o, label: o }))}
      onChange={(next) => {
        const prev = v;
        setV(next);
        setErr("");
        start(async () => {
          const res = await updateContentStatus(id, { [field]: next } as StatusInput);
          if (!res.ok) {
            setV(prev);
            setErr(res.error);
          }
        });
      }}
    />
  );
}

export function InlineYesNo({ id, field, value, label }: { id: string; field: "shared" | "confirmed" | "posted"; value: boolean; label: string }) {
  const [v, setV] = useState(value);
  const [pending, start] = useTransition();
  useEffect(() => setV(value), [value]);
  return (
    <label className="yn" title={label}>
      <input
        type="checkbox"
        checked={v}
        disabled={pending}
        aria-label={label}
        onChange={(e) => {
          const next = e.target.checked;
          setV(next);
          start(async () => {
            const res = await updateContentStatus(id, { [field]: next } as StatusInput);
            if (!res.ok) setV(!next);
          });
        }}
      />
      <span aria-hidden="true">{v ? "Yes" : "No"}</span>
    </label>
  );
}
