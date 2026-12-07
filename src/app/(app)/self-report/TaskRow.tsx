"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { setTaskStatus } from "@/app/actions";
import type { Priority, Status } from "@/lib/types";
import { IconX } from "@/components/icons";
import { StatusPill } from "@/components/StatusPill";
import { ButtonLoader, PlayOnce } from "@/components/Anim";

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

/**
 * One row of the Self Report table. Clicking the task title or the status pill opens
 * the task in a popup where the status can be changed.
 */
export function TaskRow({ task }: { task: TaskView }) {
  const ref = useRef<HTMLDialogElement>(null);
  // `current` is what the row shows: the server's value, or the one just saved (before the page refreshes).
  const [current, setCurrent] = useState<Status>(task.status);
  const [status, setStatus] = useState<Status>(task.status); // picked in the popup
  const [error, setError] = useState("");
  const [confetti, setConfetti] = useState(0); // bumps when this task is marked Completed
  const [pending, startTransition] = useTransition();
  const titleId = useId();

  // Keep in sync when the server sends a fresh status (after save or a refresh).
  useEffect(() => {
    setCurrent(task.status);
    setStatus(task.status);
  }, [task.status]);

  function open() {
    setStatus(current);
    setError("");
    ref.current?.showModal();
  }

  function close() {
    ref.current?.close();
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (status === current) return close();
    startTransition(async () => {
      const res = await setTaskStatus(task.id, status);
      if (!res.ok) return setError(res.error);
      if (res.status === "Completed" && current !== "Completed") setConfetti((n) => n + 1); // same burst as a submitted update
      setCurrent(res.status);
      close();
    });
  }

  return (
    <tr>
      <td className="nowrap c-date">
        {task.date}
        <div className="small muted">{task.time}</div>
      </td>
      <td className="c-client">{task.client}</td>
      <td className="c-task">
        <button type="button" className="cell-link" onClick={open} aria-haspopup="dialog">
          {task.title}
        </button>
      </td>
      <td className="c-type">{task.workType}</td>
      <td className="c-status">
        <button type="button" className="status-btn" onClick={open} aria-haspopup="dialog" aria-label={`Status: ${current}. Change status of ${task.title}`}>
          <StatusPill status={current} />
        </button>
        <PlayOnce src="/anim/confetti.gif" play={confetti} durationMs={2600} width={150} height={150} className="confetti" />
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
            <button type="submit" className="btn" disabled={pending || status === current}>
              {pending ? (
                <>
                  <ButtonLoader /> Saving…
                </>
              ) : (
                "Save status"
              )}
            </button>
          </div>
        </form>
      </dialog>
      </td>
    </tr>
  );
}
