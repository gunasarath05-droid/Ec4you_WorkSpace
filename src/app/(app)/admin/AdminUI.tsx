"use client";

import { useActionState, useId, useLayoutEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { IconX } from "@/components/icons";
import { StatusPill } from "@/components/StatusPill";
import type { Client, Priority, Status, Team } from "@/lib/types";
import {
  adminAddClient,
  adminDeleteClient,
  adminDeleteMember,
  adminDeleteTask,
  adminSetClientHidden,
  adminSetMemberBlocked,
  adminUpdateClient,
  adminUpdateMember,
  adminUpdateTask,
  lockAction,
  unlockAction,
  type Result,
} from "./actions";

/* ---------- shared bits ---------- */

/** Native <dialog>: Esc closes it, focus is trapped and returns to the button that opened it. */
function Dialog({ title, open, onClose, children }: { title: string; open: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const silentClose = useRef(false);
  const titleId = useId();
  // showModal/close are imperative. Layout effect so that on unmount close() runs while the
  // element is still in the page, which returns focus to the button that opened it.
  useLayoutEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    return () => {
      if (d.open) {
        // Our own cleanup (unmount, or React re-running effects in development) must not
        // report "closed by the user" back to the parent.
        silentClose.current = true;
        d.close();
      }
    };
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={titleId}
      onClose={() => {
        if (silentClose.current) silentClose.current = false;
        else onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      {open ? (
        <div className="dialog-panel">
          <div className="dialog-head">
            <h2 id={titleId} className="dialog-title">
              {title}
            </h2>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <IconX size={18} />
            </button>
          </div>
          {children}
        </div>
      ) : null}
    </dialog>
  );
}

/** Runs a server action, keeps its error, and closes the dialog on success. */
function useRun(onDone?: () => void) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const run = (fn: () => Promise<Result>) =>
    start(async () => {
      setError("");
      const res = await fn();
      if (!res.ok) setError(res.error);
      else onDone?.();
    });
  return { pending, error, setError, run };
}

const ErrorText = ({ error }: { error: string }) =>
  error ? (
    <p className="form-error" role="alert">
      {error}
    </p>
  ) : null;

/** Delete confirmation that names the thing being deleted. */
function ConfirmDelete({ what, detail, onConfirm, onClose }: { what: string; detail: string; onConfirm: () => Promise<Result>; onClose: () => void }) {
  const { pending, error, run } = useRun(onClose);
  return (
    <Dialog title={`Delete ${what}?`} open onClose={onClose}>
      <p className="muted">{detail}</p>
      <ErrorText error={error} />
      <div className="dialog-foot">
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Keep it
        </button>
        <button type="button" className="btn btn-danger" disabled={pending} onClick={() => run(onConfirm)}>
          {pending ? "Deleting…" : `Delete ${what}`}
        </button>
      </div>
    </Dialog>
  );
}

/* ---------- unlock / lock ---------- */

export function UnlockForm({ name }: { name: string }) {
  const [state, action, pending] = useActionState(unlockAction, {});
  return (
    <section className="card admin-unlock" aria-labelledby="unlock-title">
      <h2 id="unlock-title" className="h-light h-md">
        Unlock the Admin panel
      </h2>
      <p className="muted">Signed in as {name}. Enter the admin password to continue. It stays unlocked in this browser for 12 hours.</p>
      <form action={action} className="stack">
        <div className="field">
          <label htmlFor="admin-password">Admin password</label>
          <input id="admin-password" name="password" type="password" className="input" autoComplete="current-password" required autoFocus />
        </div>
        <ErrorText error={state.error ?? ""} />
        <button type="submit" className="btn" disabled={pending}>
          {pending ? "Checking…" : "Unlock"}
        </button>
      </form>
    </section>
  );
}

export function LockButton() {
  const [pending, start] = useTransition();
  return (
    <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => start(() => lockAction())}>
      Lock admin
    </button>
  );
}

/* ---------- tasks ---------- */

export type AdminTask = {
  id: string;
  title: string;
  details: string;
  clientId: string;
  clientName: string;
  memberName: string;
  teamName: string;
  workTypes: string[];
  workType: string;
  priority: Priority;
  status: Status;
  date: string;
  time: string;
};

export function AdminTaskRow({ task, clients }: { task: AdminTask; clients: Client[] }) {
  const [mode, setMode] = useState<"" | "edit" | "delete">("");
  const close = () => setMode("");
  return (
    <tr>
      <td className="nowrap">
        {task.date}
        <div className="small muted">{task.time}</div>
      </td>
      <td>
        {task.memberName}
        <div className="small muted">{task.teamName}</div>
      </td>
      <td>{task.clientName}</td>
      <td className="cell-title">{task.title}</td>
      <td>
        <StatusPill status={task.status} />
      </td>
      <td>
        <div className="row-actions">
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => setMode("edit")} aria-label={`Edit ${task.title}`}>
            Edit
          </button>
          <button type="button" className="btn btn-sm btn-danger-outline" onClick={() => setMode("delete")} aria-label={`Delete ${task.title}`}>
            Delete
          </button>
        </div>
        {mode === "edit" ? <EditTask task={task} clients={clients} onClose={close} /> : null}
        {mode === "delete" ? (
          <ConfirmDelete
            what="task"
            detail={`“${task.title}” by ${task.memberName} (${task.date}) will be removed from the app and the Google Sheet. This can't be undone.`}
            onConfirm={() => adminDeleteTask(task.id)}
            onClose={close}
          />
        ) : null}
      </td>
    </tr>
  );
}

function EditTask({ task, clients, onClose }: { task: AdminTask; clients: Client[]; onClose: () => void }) {
  const [f, setF] = useState({ title: task.title, details: task.details, clientId: task.clientId, workType: task.workType, priority: task.priority, status: task.status });
  const { pending, error, run } = useRun(onClose);
  const set = <K extends keyof typeof f>(k: K) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const workTypes = task.workTypes.includes(task.workType) ? task.workTypes : [task.workType, ...task.workTypes];
  return (
    <Dialog title="Edit task" open onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => adminUpdateTask(task.id, f));
        }}
      >
        <p className="muted small">
          {task.memberName} · {task.teamName} · {task.date}, {task.time}
        </p>
        <div className="field">
          <label htmlFor={`t-title-${task.id}`}>Task title</label>
          <input id={`t-title-${task.id}`} className="input" value={f.title} maxLength={120} onChange={set("title")} required />
        </div>
        <div className="field">
          <label htmlFor={`t-details-${task.id}`}>
            Work details <span className="optional">(optional)</span>
          </label>
          <textarea id={`t-details-${task.id}`} className="input textarea" rows={3} value={f.details} maxLength={500} onChange={set("details")} />
        </div>
        <div className="field">
          <label htmlFor={`t-client-${task.id}`}>Client</label>
          <select id={`t-client-${task.id}`} className="input" value={f.clientId} onChange={set("clientId")}>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.hidden ? " (hidden)" : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor={`t-wt-${task.id}`}>Work type</label>
            <select id={`t-wt-${task.id}`} className="input" value={f.workType} onChange={set("workType")}>
              {workTypes.map((w) => (
                <option key={w}>{w}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor={`t-pr-${task.id}`}>Priority</label>
            <select id={`t-pr-${task.id}`} className="input" value={f.priority} onChange={set("priority")}>
              <option>High</option>
              <option>Medium</option>
              <option>Low</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor={`t-st-${task.id}`}>Status</label>
            <select id={`t-st-${task.id}`} className="input" value={f.status} onChange={set("status")}>
              <option>Pending</option>
              <option>In Progress</option>
              <option>Completed</option>
            </select>
          </div>
        </div>
        <ErrorText error={error} />
        <div className="dialog-foot">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn" disabled={pending}>
            {pending ? "Saving…" : "Save task"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/* ---------- members ---------- */

export type AdminMember = { id: string; name: string; email: string; teamId: string; teamName: string; tasks: number; blocked: boolean; isMe: boolean };

export function AdminMemberRow({ member, teams }: { member: AdminMember; teams: Pick<Team, "id" | "name">[] }) {
  const [mode, setMode] = useState<"" | "edit" | "delete">("");
  const close = () => setMode("");
  const { pending, error, setError, run } = useRun();
  const canDelete = member.tasks === 0 && !member.isMe;
  return (
    <tr>
      <td className="cell-title">
        {member.name}
        {member.isMe ? <span className="small muted"> (you)</span> : null}
      </td>
      <td>{member.email}</td>
      <td>{member.teamName}</td>
      <td>{member.tasks}</td>
      <td>{member.blocked ? <span className="badge badge-bad">Blocked</span> : <span className="badge badge-good">Active</span>}</td>
      <td>
        <div className="row-actions">
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => setMode("edit")} aria-label={`Edit ${member.name}`}>
            Edit
          </button>
          {member.isMe ? null : (
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              disabled={pending}
              onClick={() => run(() => adminSetMemberBlocked(member.id, !member.blocked))}
              aria-label={`${member.blocked ? "Unblock" : "Block"} ${member.name}`}
            >
              {member.blocked ? "Unblock" : "Block"}
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm btn-danger-outline"
            disabled={!canDelete}
            title={member.isMe ? "You can't delete your own account" : member.tasks ? "Has tasks: block instead" : undefined}
            onClick={() => setMode("delete")}
            aria-label={`Delete ${member.name}`}
          >
            Delete
          </button>
        </div>
        {error ? (
          <p className="form-error small" role="alert" onClick={() => setError("")}>
            {error}
          </p>
        ) : null}
        {mode === "edit" ? <EditMember member={member} teams={teams} onClose={close} /> : null}
        {mode === "delete" ? (
          <ConfirmDelete
            what="member"
            detail={`${member.name} (${member.email}) will be removed. They can sign up again with this email. Use Block to stop them signing in.`}
            onConfirm={() => adminDeleteMember(member.id)}
            onClose={close}
          />
        ) : null}
      </td>
    </tr>
  );
}

function EditMember({ member, teams, onClose }: { member: AdminMember; teams: Pick<Team, "id" | "name">[]; onClose: () => void }) {
  const [name, setName] = useState(member.name);
  const [teamId, setTeamId] = useState(member.teamId);
  const { pending, error, run } = useRun(onClose);
  return (
    <Dialog title="Edit member" open onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => adminUpdateMember(member.id, { name, teamId }));
        }}
      >
        <p className="muted small">{member.email}</p>
        <div className="field">
          <label htmlFor={`m-name-${member.id}`}>Full name</label>
          <input id={`m-name-${member.id}`} className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor={`m-team-${member.id}`}>Team</label>
          <select id={`m-team-${member.id}`} className="input" value={teamId} onChange={(e) => setTeamId(e.target.value)}>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <span className="small muted">Applies to new tasks. Past tasks keep the team they were logged under.</span>
        </div>
        <ErrorText error={error} />
        <div className="dialog-foot">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn" disabled={pending}>
            {pending ? "Saving…" : "Save member"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/* ---------- clients ---------- */

export type AdminClient = { id: string; name: string; link: string; hidden: boolean; tasks: number };

function ClientFields({ idPrefix, name, link, setName, setLink }: { idPrefix: string; name: string; link: string; setName: (v: string) => void; setLink: (v: string) => void }) {
  return (
    <>
      <div className="field">
        <label htmlFor={`${idPrefix}-name`}>Client name</label>
        <input id={`${idPrefix}-name`} className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Sujes Bakes" required />
      </div>
      <div className="field">
        <label htmlFor={`${idPrefix}-link`}>
          Website or Instagram <span className="optional">(optional)</span>
        </label>
        <input id={`${idPrefix}-link`} className="input" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://www.instagram.com/…" inputMode="url" />
      </div>
    </>
  );
}

export function AddClientButton() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  const close = () => {
    setOpen(false);
    setName("");
    setLink("");
  };
  const { pending, error, run } = useRun(close);
  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)}>
        Add client
      </button>
      <Dialog title="Add client" open={open} onClose={close}>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => adminAddClient({ name, link }));
          }}
        >
          <ClientFields idPrefix="new-client" name={name} link={link} setName={setName} setLink={setLink} />
          <ErrorText error={error} />
          <div className="dialog-foot">
            <button type="button" className="btn btn-secondary" onClick={close}>
              Cancel
            </button>
            <button type="submit" className="btn" disabled={pending}>
              {pending ? "Adding…" : "Add client"}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

export function AdminClientRow({ client }: { client: AdminClient }) {
  const [mode, setMode] = useState<"" | "edit" | "delete">("");
  const close = () => setMode("");
  const { pending, error, setError, run } = useRun();
  return (
    <tr>
      <td className="cell-title">{client.name}</td>
      <td className="small">{client.link ? <a href={client.link} target="_blank" rel="noreferrer noopener">{client.link.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</a> : <span className="muted">—</span>}</td>
      <td>{client.tasks}</td>
      <td>{client.hidden ? <span className="badge">Hidden</span> : <span className="badge badge-good">In picker</span>}</td>
      <td>
        <div className="row-actions">
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => setMode("edit")} aria-label={`Edit ${client.name}`}>
            Edit
          </button>
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            disabled={pending}
            onClick={() => run(() => adminSetClientHidden(client.id, !client.hidden))}
            aria-label={`${client.hidden ? "Show" : "Hide"} ${client.name} in the picker`}
          >
            {client.hidden ? "Show" : "Hide"}
          </button>
          <button
            type="button"
            className="btn btn-sm btn-danger-outline"
            disabled={client.tasks > 0}
            title={client.tasks ? "Used by tasks: hide instead" : undefined}
            onClick={() => setMode("delete")}
            aria-label={`Delete ${client.name}`}
          >
            Delete
          </button>
        </div>
        {error ? (
          <p className="form-error small" role="alert" onClick={() => setError("")}>
            {error}
          </p>
        ) : null}
        {mode === "edit" ? <EditClient client={client} onClose={close} /> : null}
        {mode === "delete" ? (
          <ConfirmDelete what="client" detail={`“${client.name}” will be removed from the client list.`} onConfirm={() => adminDeleteClient(client.id)} onClose={close} />
        ) : null}
      </td>
    </tr>
  );
}

function EditClient({ client, onClose }: { client: AdminClient; onClose: () => void }) {
  const [name, setName] = useState(client.name);
  const [link, setLink] = useState(client.link);
  const { pending, error, run } = useRun(onClose);
  return (
    <Dialog title="Edit client" open onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => adminUpdateClient(client.id, { name, link }));
        }}
      >
        <ClientFields idPrefix={`c-${client.id}`} name={name} link={link} setName={setName} setLink={setLink} />
        <ErrorText error={error} />
        <div className="dialog-foot">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn" disabled={pending}>
            {pending ? "Saving…" : "Save client"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
