"use client";

import { useState } from "react";
import { Dialog, ErrorText, useRun } from "@/components/Dialog";
import type { Creative } from "@/lib/content";
import { addContentEntry, deleteContentEntry, updateContentEntry } from "./actions";

export type ClientOption = { id: string; name: string };
export type EntryView = { id: string; clientId: string; clientName: string; date: string; dateLabel: string; creative: Creative; concept: string; shoot: boolean; byLine?: string };

export const creativeClass = (c: Creative) => (c === "Reel" ? "cr-reel" : "cr-poster");

/* ---------- add / edit form ---------- */

function EntryForm({
  initial,
  clients,
  lockClient,
  onDone,
  onCancel,
  entryId,
}: {
  initial: { clientId: string; date: string; creative: Creative; concept: string; shoot: boolean };
  clients: ClientOption[];
  lockClient?: boolean;
  onDone: () => void;
  onCancel: () => void;
  entryId?: string;
}) {
  const [f, setF] = useState(initial);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { pending, error, run } = useRun(onDone);
  const idp = entryId ?? "new";
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => (entryId ? updateContentEntry(entryId, f) : addContentEntry(f)));
      }}
    >
      <div className="field-row">
        <div className="field">
          <label htmlFor={`ce-client-${idp}`}>Client</label>
          <select id={`ce-client-${idp}`} className="input" value={f.clientId} disabled={lockClient} onChange={(e) => setF({ ...f, clientId: e.target.value })} required>
            <option value="" disabled>
              Select client
            </option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`ce-date-${idp}`}>Date</label>
          <input id={`ce-date-${idp}`} type="date" className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} required />
        </div>
      </div>
      <fieldset className="dialog-section">
        <legend className="dialog-label">Creative</legend>
        <div className="segmented">
          {(["Poster", "Reel"] as const).map((c) => (
            <label key={c} className={`seg ${f.creative === c ? "seg-on" : ""}`}>
              <input type="radio" name={`creative-${idp}`} checked={f.creative === c} onChange={() => setF({ ...f, creative: c })} />
              {c}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor={`ce-concept-${idp}`}>Concept</label>
        <textarea id={`ce-concept-${idp}`} className="input textarea" rows={3} maxLength={500} value={f.concept} onChange={(e) => setF({ ...f, concept: e.target.value })} placeholder="Diwali offer – family shopping moments" required />
      </div>
      <fieldset className="dialog-section">
        <legend className="dialog-label">Shoot needed?</legend>
        <div className="segmented">
          {[true, false].map((v) => (
            <label key={String(v)} className={`seg ${f.shoot === v ? "seg-on" : ""}`}>
              <input type="radio" name={`shoot-${idp}`} checked={f.shoot === v} onChange={() => setF({ ...f, shoot: v })} />
              {v ? "Yes" : "No"}
            </label>
          ))}
        </div>
      </fieldset>
      <ErrorText error={error} />
      {confirmDelete && entryId ? (
        <div className="confirm-row" role="alert">
          <span>Delete this {f.creative.toLowerCase()} entry?</span>
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => setConfirmDelete(false)}>
            Keep it
          </button>
          <button type="button" className="btn btn-sm btn-danger" disabled={pending} onClick={() => run(() => deleteContentEntry(entryId))}>
            {pending ? "Deleting…" : "Delete"}
          </button>
        </div>
      ) : null}
      <div className="dialog-foot">
        {entryId && !confirmDelete ? (
          <button type="button" className="btn btn-danger-outline" onClick={() => setConfirmDelete(true)}>
            Delete
          </button>
        ) : null}
        <span className="grow" />
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn" disabled={pending}>
          {pending ? "Saving…" : entryId ? "Save changes" : "Add to calendar"}
        </button>
      </div>
    </form>
  );
}

/** "Add" button: client and/or date can be pre-filled (and the client locked on a client's calendar). */
export function AddEntryButton({ clients, clientId = "", date, label = "Add entry", small, lockClient }: { clients: ClientOption[]; clientId?: string; date: string; label?: string; small?: boolean; lockClient?: boolean }) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0); // fresh form each time it opens
  return (
    <>
      <button
        type="button"
        className={small ? "cal-add" : "btn"}
        aria-label={small ? `Add entry on ${date}` : undefined}
        title={small ? "Add entry" : undefined}
        onClick={() => {
          setKey((k) => k + 1);
          setOpen(true);
        }}
      >
        {small ? "+" : label}
      </button>
      <Dialog title="Add to content calendar" open={open} onClose={() => setOpen(false)}>
        {open ? (
          <EntryForm key={key} initial={{ clientId, date, creative: "Poster", concept: "", shoot: false }} clients={clients} lockClient={lockClient} onDone={() => setOpen(false)} onCancel={() => setOpen(false)} />
        ) : null}
      </Dialog>
    </>
  );
}

/** One entry. Click: editors get the edit form, everyone else the full details. */
export function EntryItem({ entry, clients, canEdit, compact }: { entry: EntryView; clients: ClientOption[]; canEdit: boolean; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const label = `${entry.clientName} · ${entry.creative} · ${entry.dateLabel}`;
  return (
    <>
      <button type="button" className={compact ? `ce-chip ${creativeClass(entry.creative)}` : "ce-card"} onClick={() => setOpen(true)} aria-label={`${label}: ${entry.concept}${entry.shoot ? " · shoot needed" : ""}`}>
        {compact ? (
          <>
            <span className="ce-chip-type">{entry.creative}</span>
            <span className="ce-chip-text">{entry.concept}</span>
            {entry.shoot ? <span className="ce-shoot-dot" title="Shoot needed" aria-hidden="true" /> : null}
          </>
        ) : (
          <>
            <span className={`ce-type ${creativeClass(entry.creative)}`}>{entry.creative}</span>
            <span className="grow min0 ce-card-body">
              <span className="ce-client">{entry.clientName}</span>
              <span className="ce-concept">{entry.concept}</span>
            </span>
            <span className={entry.shoot ? "ce-shoot yes" : "ce-shoot"}>{entry.shoot ? "Shoot: Yes" : "Shoot: No"}</span>
          </>
        )}
      </button>
      <Dialog title={canEdit ? "Edit entry" : label} open={open} onClose={() => setOpen(false)}>
        {open ? (
          canEdit ? (
            <EntryForm
              entryId={entry.id}
              initial={{ clientId: entry.clientId, date: entry.date, creative: entry.creative, concept: entry.concept, shoot: entry.shoot }}
              clients={clients}
              onDone={() => setOpen(false)}
              onCancel={() => setOpen(false)}
            />
          ) : (
            <div className="stack">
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
                  <dt>Creative</dt>
                  <dd>{entry.creative}</dd>
                </div>
                <div>
                  <dt>Shoot</dt>
                  <dd>{entry.shoot ? "Yes" : "No"}</dd>
                </div>
              </dl>
              <div className="dialog-section">
                <h3 className="dialog-label">Concept</h3>
                <p className="dialog-details">{entry.concept}</p>
              </div>
              {entry.byLine ? <p className="small muted">{entry.byLine}</p> : null}
              <div className="dialog-foot">
                <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>
                  Close
                </button>
              </div>
            </div>
          )
        ) : null}
      </Dialog>
    </>
  );
}
