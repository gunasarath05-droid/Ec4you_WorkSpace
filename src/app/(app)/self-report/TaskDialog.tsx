"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { setTaskStatus } from "@/app/actions";
import type { Priority, Status } from "@/lib/types";
import { IconX } from "@/components/icons";

const STATUSES: Status[] = ["Pending", "In Progress", "Completed"];

export type TaskView = {
  id: string;
  title: string;
  details: string;
  client: string;
  date: string;
  time: string;
  workType: string;
  priority: Priority;
  status: Status;
};

/** Task title in the table; clicking it opens the task with a status picker. */
export function TaskDialog({ task }: { task: TaskView }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState<Status>(task.status);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const titleId = useId();

  // Keep in sync when the server sends a fresh status (after save or a refresh).
  useEffect(() => setStatus(task.status), [task.status]);

  function open() {
    setStatus(task.status);
    setError("");
    ref.current?.showModal();
  }

  function close() {
    ref.current?.close();
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (status === task.status) return close();
    startTransition(async () => {
      const res = await setTaskStatus(task.id, status);
      if (!res.ok) return setError(res.error);
      close();
    });
  }

  return (
    <>
      <button type="button" className="cell-link" onClick={open} aria-haspopup="dialog">
        {task.title}
      </button>
      <dialog
        ref={ref}
        className="dialog"
        aria-labelledby={titleId}
        // Click on the backdrop (the dialog element itself, outside the panel) closes it.
        onClick={(e) => e.target === e.currentTarget && close()}
      >
        <form className="dialog-panel" onSubmit={save}>
          <div className="dialog-head">
            <h2 id={titleId} className="dialog-title">
              {task.title}
            </h2>
            <button type="button" className="icon-btn" onClick={close} aria-label="Close">
              <IconX size={18} />
            </button>
          </div>

          <dl className="meta-grid">
            <div>
              <dt>Client</dt>
              <dd>{task.client}</dd>
            </div>
            <div>
              <dt>Logged</dt>
              <dd>
                {task.date} · {task.time}
              </dd>
            </div>
            <div>
              <dt>Work type</dt>
              <dd>{task.workType}</dd>
            </div>
            <div>
              <dt>Priority</dt>
              <dd>{task.priority}</dd>
            </div>
          </dl>

          <div className="dialog-section">
            <h3 className="dialog-label">Work details</h3>
            {task.details ? <p className="dialog-details">{task.details}</p> : <p className="muted small">No work details added.</p>}
          </div>

          <fieldset className="dialog-section status-picker">
            <legend className="dialog-label">Status</legend>
            <div className="segmented">
              {STATUSES.map((s) => (
                <label key={s} className={`seg seg-${s === "Pending" ? "pending" : s === "In Progress" ? "progress" : "done"}`}>
                  <input type="radio" name="status" value={s} checked={status === s} onChange={() => setStatus(s)} />
                  {s}
                </label>
              ))}
            </div>
          </fieldset>

          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="dialog-foot">
            <button type="button" className="btn btn-secondary" onClick={close}>
              Cancel
            </button>
            <button type="submit" className="btn" disabled={pending || status === task.status}>
              {pending ? "Saving…" : "Save status"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
