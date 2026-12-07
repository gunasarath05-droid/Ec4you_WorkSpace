"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { submitTask } from "@/app/actions";
import type { Client, Member, Priority, Task, Team } from "@/lib/types";
import { formatDate, formatTime } from "@/lib/time";
import { clientSubtitle } from "@/lib/data";
import { Avatar } from "@/components/Avatar";
import { StatusPill } from "@/components/StatusPill";
import { IconCheck, IconGlobe, IconInstagram, IconSearch } from "@/components/icons";
import { useNow } from "@/components/LiveClock";
import { ButtonLoader, PlayOnce } from "@/components/Anim";
import { Select } from "@/components/Select";

type Step = 1 | 2;
const STEPS = ["Client & Task", "Today’s List"] as const;
const CLIENT_COLORS = ["#3B6FD8", "#0369A1", "#047857", "#B91C1C", "#B45309", "#6D28D9", "#475569"];

type Props = {
  /** The signed-in member; name and team come from their profile. */
  member: Member;
  team: Team;
  clients: Client[];
};

export function MeetingFlow({ member, team, clients }: Props) {
  const [step, setStep] = useState<Step>(1);
  const [clientId, setClientId] = useState("");
  const [clientQuery, setClientQuery] = useState("");
  // Phones: after a client is picked, the long list folds to just that client ("Change" reopens it).
  const [folded, setFolded] = useState(false);
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [workType, setWorkType] = useState("");
  const [priority, setPriority] = useState<Priority>("Medium");
  const [error, setError] = useState("");
  const [todays, setTodays] = useState<Task[]>([]);
  const [confetti, setConfetti] = useState(0); // bumps on each successful submit
  const [pending, startTransition] = useTransition();
  const now = useNow();

  const client = clients.find((c) => c.id === clientId);

  // Match the short name or the website/Instagram, so "jewellers" finds SVJ.
  const q = clientQuery.trim().toLowerCase();
  const shownClients = clients.filter((c) => `${c.name} ${c.link ?? ""}`.toLowerCase().includes(q));

  function resetTaskForm() {
    setClientId("");
    setFolded(false);
    setTitle("");
    setDetails("");
    setWorkType("");
    setPriority("Medium");
    setError("");
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!client) return setError("Pick a client from the list.");
    setError("");
    startTransition(async () => {
      const res = await submitTask({
        clientId: client.id,
        title,
        details,
        workType: workType || team.workTypes[0]!,
        priority,
      });
      if (!res.ok) return setError(res.error);
      setTodays(res.todays);
      setConfetti((n) => n + 1);
      setStep(2);
    });
  }

  return (
    <section className="panel flow" aria-live="polite">
      <ol className="stepper" aria-label="Progress">
        {STEPS.map((label, i) => {
          const n = (i + 1) as Step;
          const done = n < step;
          const current = n === step;
          return (
            <li key={label} className={current ? "step current" : done ? "step done" : "step"} aria-current={current ? "step" : undefined}>
              {done ? <IconCheck size={14} className="step-check" /> : <span className="step-num">{n}</span>}
              {label}
            </li>
          );
        })}
      </ol>

      {step === 1 && (
        <form className="flow-body task-layout" onSubmit={submit}>
          <fieldset className={folded && client ? "client-col folded" : "client-col"}>
            <legend className="h-light h-sm">Client name</legend>
            <label className="search-pill bordered">
              <IconSearch size={16} />
              <input type="search" placeholder="Search client" value={clientQuery} onChange={(e) => setClientQuery(e.target.value)} aria-label="Search client" />
            </label>
            <div className="client-list">
              {shownClients.map((c, i) => (
                <button key={c.id} type="button" className="select-card row-card compact" aria-pressed={c.id === clientId} onClick={() => {
                    setClientId(c.id);
                    if (window.matchMedia("(max-width: 720px)").matches) {
                      setFolded(true);
                      requestAnimationFrame(() => document.getElementById("task-form")?.scrollIntoView({ behavior: "smooth", block: "start" }));
                    }
                  }}>
                  <Avatar name={c.name} color={CLIENT_COLORS[i % CLIENT_COLORS.length]!} size={36} square />
                  <span className="grow left min0">
                    <span className="card-title sm block ellipsis">{c.name}</span>
                    <ClientSub client={c} />
                  </span>
                  <span className="radio" aria-hidden="true" />
                </button>
              ))}
            </div>
            {folded && client ? (
              <button type="button" className="btn btn-secondary btn-sm change-client" onClick={() => setFolded(false)}>
                Change client
              </button>
            ) : null}
          </fieldset>

          <div className="form-col" id="task-form">
            <div>
              <h2 className="h-light h-md">What will you work on today?</h2>
              <p className="muted">
                {member.name} · {team.name}
                {client ? ` · for ${client.name}` : " · pick a client to start"}
              </p>
            </div>
            <div className="field">
              <label htmlFor="title">Task title</label>
              <input id="title" className="input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Diwali offer campaign – Instagram creatives" required />
            </div>
            <div className="field">
              <label htmlFor="details">
                Work details <span className="optional">(optional)</span>
              </label>
              <textarea id="details" className="input textarea" rows={4} value={details} maxLength={500} onChange={(e) => setDetails(e.target.value)} placeholder="Any extra notes for your team lead" />
              <span className="small muted counter">{details.length} / 500</span>
            </div>
            <div className="field-row">
              <div className="field">
                <label htmlFor="workType">Work type</label>
                <Select id="workType" label="Work type" value={workType || team.workTypes[0]!} options={team.workTypes.map((w) => ({ value: w, label: w }))} onChange={setWorkType} />
              </div>
              <div className="field">
                <label htmlFor="priority">Priority</label>
                <Select id="priority" label="Priority" value={priority} options={(["High", "Medium", "Low"] as const).map((p) => ({ value: p, label: p }))} onChange={(v) => setPriority(v as Priority)} />
              </div>
            </div>
            <div className="auto-time">
              <div className="field">
                <label htmlFor="date">Date</label>
                <input id="date" className="input" readOnly value={now ? formatDate(now) : ""} />
              </div>
              <div className="field">
                <label htmlFor="time">Time</label>
                <input id="time" className="input" readOnly value={now ? formatTime(now) : ""} />
              </div>
              <span className="auto-badge">
                <IconCheck size={14} /> Saved automatically on submit
              </span>
            </div>
            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="flow-footer end">
              <button type="submit" className="btn" disabled={pending}>
                {pending ? (
                  <>
                    <ButtonLoader /> Submitting…
                  </>
                ) : (
                  "Submit update"
                )}
              </button>
            </div>
          </div>
        </form>
      )}

      {step === 2 && (
        <div className="flow-body">
          <div className="success">
            <PlayOnce src="/anim/confetti.gif" play={confetti} durationMs={2600} width={150} height={150} className="confetti" />
            <span className="success-icon">
              <IconCheck size={16} />
            </span>
            <div className="grow">
              <div className="success-title">Update submitted</div>
              <div className="small">Your team lead can see it in Team Tasks.</div>
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                resetTaskForm();
                setStep(1);
              }}
            >
              Add another task
            </button>
          </div>
          <div className="stats">
            <div className="stat">
              <span className="stat-label">My tasks today</span>
              <span className="stat-value">{todays.length}</span>
            </div>
            <div className="stat">
              <span className="stat-label">Clients</span>
              <span className="stat-value">{new Set(todays.map((t) => t.clientId)).size}</span>
            </div>
          </div>
          <h2 className="h-light h-md">{member.name.split(" ")[0]}’s tasks today</h2>
          <ul className="task-list">
            {todays.map((t) => {
              const c = clients.find((x) => x.id === t.clientId);
              return (
                <li key={t.id} className="task-row">
                  <Avatar name={c?.name ?? "?"} color={team.color} size={40} square />
                  <div className="grow min0">
                    <div className="card-title sm">{t.title}</div>
                    <div className="small muted">
                      {c?.name} · {formatTime(t.createdAt)} · {t.priority}
                    </div>
                  </div>
                  <StatusPill status={t.status} />
                </li>
              );
            })}
          </ul>
          <div className="flow-footer end">
            <Link href="/team-tasks" className="btn btn-secondary">
              View Team Tasks
            </Link>
            <Link href="/dashboard" className="btn">
              Go to Dashboard
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}

/** Website or Instagram under the client name, with its icon; one line, cut off with "…" if long. */
function ClientSub({ client }: { client: Client }) {
  const { kind, label } = clientSubtitle(client);
  return (
    <span className="client-sub small muted" title={client.link ?? label}>
      {kind === "website" ? <IconGlobe size={13} /> : null}
      {kind === "instagram" ? <IconInstagram size={13} /> : null}
      {kind !== "none" ? <span className="sr-only">{kind === "instagram" ? "Instagram " : "Website "}</span> : null}
      <span className="ellipsis">{label}</span>
    </span>
  );
}
