"use client";

import { useState } from "react";
import { Dialog, ErrorText, useRun } from "@/components/Dialog";
import type { DayStatus, OverrideStatus } from "@/lib/attendance";
import { statusClass, statusShort } from "@/lib/attendance-style";
import { adminAddHoliday, adminDeleteHoliday, adminSendReminders, adminSetAttendance } from "./actions";

const SETTABLE: OverrideStatus[] = ["Present", "Half day", "Leave", "Absent"];

export type GridCell = { date: string; label: string; status: DayStatus | null; detail?: string; source?: "auto" | "leave" | "admin"; future: boolean };

/** One day of one member in the admin grid. Today and past working days can be set by hand. */
export function AttendanceCell({ memberId, memberName, cell }: { memberId: string; memberName: string; cell: GridCell }) {
  const [open, setOpen] = useState(false);
  const fixed = cell.status === "Week off" || cell.status === "Holiday" || cell.future;
  const title = `${memberName} · ${cell.label}: ${cell.status ?? "—"}${cell.detail ? ` (${cell.detail})` : ""}${cell.source === "admin" ? " · set by Admin" : ""}`;
  const chip = (
    <span className={`att-cell ${statusClass(cell.status)} ${cell.source === "admin" ? "att-admin" : ""}`} aria-hidden="true">
      {statusShort(cell.status)}
    </span>
  );
  if (fixed) {
    return (
      <td className="att-td" title={title}>
        {chip}
        <span className="sr-only">{title}</span>
      </td>
    );
  }
  return (
    <td className="att-td">
      <button type="button" className="att-btn" title={title} aria-label={`${title}. Change`} onClick={() => setOpen(true)}>
        {chip}
      </button>
      {open ? <SetDay memberId={memberId} memberName={memberName} cell={cell} onClose={() => setOpen(false)} /> : null}
    </td>
  );
}

function SetDay({ memberId, memberName, cell, onClose }: { memberId: string; memberName: string; cell: GridCell; onClose: () => void }) {
  const [status, setStatus] = useState<OverrideStatus | "auto">(cell.source === "admin" && SETTABLE.includes(cell.status as OverrideStatus) ? (cell.status as OverrideStatus) : "auto");
  const [note, setNote] = useState(cell.source === "admin" ? (cell.detail ?? "") : "");
  const { pending, error, run } = useRun(onClose);
  return (
    <Dialog title={`${memberName} · ${cell.label}`} open onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => adminSetAttendance(memberId, cell.date, status === "auto" ? null : status, note));
        }}
      >
        <p className="muted small">
          Now: <strong>{cell.status ?? "—"}</strong>
          {cell.source === "admin" ? " (set by Admin)" : cell.source === "leave" ? " (leave applied by member)" : " (automatic)"}
        </p>
        <fieldset className="dialog-section status-picker">
          <legend className="dialog-label">Set this day to</legend>
          <div className="segmented wrap-seg">
            {(["auto", ...SETTABLE] as const).map((s) => (
              <label key={s} className={`seg ${status === s ? "seg-on" : ""}`}>
                <input type="radio" name="status" value={s} checked={status === s} onChange={() => setStatus(s)} />
                {s === "auto" ? "Automatic" : s}
              </label>
            ))}
          </div>
          <span className="small muted">Automatic = from their task updates and leave.</span>
        </fieldset>
        {status !== "auto" ? (
          <div className="field">
            <label htmlFor={`note-${memberId}-${cell.date}`}>
              Note <span className="optional">(optional)</span>
            </label>
            <input id={`note-${memberId}-${cell.date}`} className="input" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Client visit, worked from site…" />
          </div>
        ) : null}
        <ErrorText error={error} />
        <div className="dialog-foot">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn" disabled={pending}>
            {pending ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/* ---------- holidays ---------- */

export function AddHolidayButton({ min }: { min: string }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const close = () => {
    setOpen(false);
    setDate("");
    setName("");
  };
  const { pending, error, run } = useRun(close);
  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)}>
        Add holiday
      </button>
      <Dialog title="Add holiday" open={open} onClose={close}>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => adminAddHoliday({ date, name }));
          }}
        >
          <div className="field">
            <label htmlFor="holiday-date">Date</label>
            <input id="holiday-date" type="date" className="input" value={date} min={min} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="holiday-name">Holiday name</label>
            <input id="holiday-name" className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Pongal" required />
          </div>
          <ErrorText error={error} />
          <div className="dialog-foot">
            <button type="button" className="btn btn-secondary" onClick={close}>
              Cancel
            </button>
            <button type="submit" className="btn" disabled={pending}>
              {pending ? "Adding…" : "Add holiday"}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

export function DeleteHolidayButton({ date, label }: { date: string; label: string }) {
  const [open, setOpen] = useState(false);
  const { pending, error, run } = useRun(() => setOpen(false));
  return (
    <>
      <button type="button" className="btn btn-sm btn-danger-outline" onClick={() => setOpen(true)} aria-label={`Delete holiday ${label}`}>
        Delete
      </button>
      <Dialog title="Delete holiday?" open={open} onClose={() => setOpen(false)}>
        <p className="muted">{label} will become a normal working day for everyone.</p>
        <ErrorText error={error} />
        <div className="dialog-foot">
          <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>
            Keep it
          </button>
          <button type="button" className="btn btn-danger" disabled={pending} onClick={() => run(() => adminDeleteHoliday(date))}>
            {pending ? "Deleting…" : "Delete holiday"}
          </button>
        </div>
      </Dialog>
    </>
  );
}

/* ---------- reminders ---------- */

/** Sends today's reminder now: only to members still "Not updated", at most once a day each. */
export function SendRemindersButton() {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const { pending, error, run } = useRun();
  return (
    <>
      <button type="button" className="btn btn-secondary" onClick={() => { setMessage(""); setOpen(true); }}>
        Send reminders now
      </button>
      <Dialog title="Send today's reminder?" open={open} onClose={() => setOpen(false)}>
        <p className="muted">
          Everyone whose day is still “Not updated” gets an email and a bell notification. People on leave, on a holiday, or already reminded today are skipped. It also runs by itself around 11 AM, Monday to Saturday.
        </p>
        {message ? (
          <p className="first-time small" role="status">
            {message}
          </p>
        ) : null}
        <ErrorText error={error} />
        <div className="dialog-foot">
          <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>
            {message ? "Close" : "Cancel"}
          </button>
          {message ? null : (
            <button
              type="button"
              className="btn"
              disabled={pending}
              onClick={() =>
                run(async () => {
                  const res = await adminSendReminders();
                  if (res.ok) setMessage(res.message ?? "Done.");
                  return res;
                })
              }
            >
              {pending ? "Sending…" : "Send reminders"}
            </button>
          )}
        </div>
      </Dialog>
    </>
  );
}
