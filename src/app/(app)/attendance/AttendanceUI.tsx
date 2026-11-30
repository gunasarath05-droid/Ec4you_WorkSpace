"use client";

import { useState } from "react";
import { Dialog, ErrorText, useRun } from "@/components/Dialog";
import { applyLeaveAction, cancelLeaveAction } from "./actions";

/** "Apply leave" button + form. No approval: once saved, the day shows as Leave / Half day. */
export function ApplyLeaveButton({ today, min, max }: { today: string; min: string; max: string }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(today);
  const [kind, setKind] = useState<"full" | "half">("full");
  const [reason, setReason] = useState("");
  const close = () => {
    setOpen(false);
    setDate(today);
    setKind("full");
    setReason("");
  };
  const { pending, error, run } = useRun(close);
  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)}>
        Apply leave
      </button>
      <Dialog title="Apply leave" open={open} onClose={close}>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => applyLeaveAction({ date, kind, reason }));
          }}
        >
          <div className="field">
            <label htmlFor="leave-date">Date</label>
            <input id="leave-date" type="date" className="input" value={date} min={min} max={max} onChange={(e) => setDate(e.target.value)} required />
            <span className="small muted">Sundays and holidays are already off. You can add a leave up to 7 days back.</span>
          </div>
          <fieldset className="dialog-section status-picker">
            <legend className="dialog-label">Leave type</legend>
            <div className="segmented">
              <label className={`seg ${kind === "full" ? "seg-on" : ""}`}>
                <input type="radio" name="kind" value="full" checked={kind === "full"} onChange={() => setKind("full")} />
                Full day
              </label>
              <label className={`seg ${kind === "half" ? "seg-on" : ""}`}>
                <input type="radio" name="kind" value="half" checked={kind === "half"} onChange={() => setKind("half")} />
                Half day
              </label>
            </div>
          </fieldset>
          <div className="field">
            <label htmlFor="leave-reason">
              Reason <span className="optional">(optional)</span>
            </label>
            <input id="leave-reason" className="input" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} placeholder="Family function" />
          </div>
          <ErrorText error={error} />
          <div className="dialog-foot">
            <button type="button" className="btn btn-secondary" onClick={close}>
              Cancel
            </button>
            <button type="submit" className="btn" disabled={pending}>
              {pending ? "Saving…" : "Save leave"}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

export function CancelLeaveButton({ date, label }: { date: string; label: string }) {
  const [open, setOpen] = useState(false);
  const { pending, error, run } = useRun(() => setOpen(false));
  return (
    <>
      <button type="button" className="btn btn-sm btn-secondary" onClick={() => setOpen(true)} aria-label={`Cancel leave on ${label}`}>
        Cancel
      </button>
      <Dialog title="Cancel this leave?" open={open} onClose={() => setOpen(false)}>
        <p className="muted">Your leave on {label} will be removed. If you don’t post an update that day, it will show as “Not updated”.</p>
        <ErrorText error={error} />
        <div className="dialog-foot">
          <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>
            Keep leave
          </button>
          <button type="button" className="btn" disabled={pending} onClick={() => run(() => cancelLeaveAction(date))}>
            {pending ? "Removing…" : "Remove leave"}
          </button>
        </div>
      </Dialog>
    </>
  );
}
