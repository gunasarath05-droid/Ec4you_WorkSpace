"use client";

import { useEffect, useState, useTransition } from "react";
import { continueTaskAction, setTaskStatus } from "@/app/actions";
import { ButtonLoader, PlayOnce } from "@/components/Anim";
import { StatusPill } from "@/components/StatusPill";
import type { Status } from "@/lib/types";

export type Unfinished = { id: string; title: string; client: string; date: string; status: Status };

/** "Your unfinished tasks": continue one today in a click, or close it as completed. */
export function CarryOver({ tasks }: { tasks: Unfinished[] }) {
  const [gone, setGone] = useState<Record<string, "continued" | "completed">>({});
  // The page refreshes after each action and the finished task drops out of `tasks`;
  // keep it here so its "Added / Marked completed" line stays visible.
  const [items, setItems] = useState(tasks);
  useEffect(() => {
    setItems((prev) => [...tasks, ...prev.filter((t) => gone[t.id] && !tasks.some((x) => x.id === t.id))]);
  }, [tasks, gone]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [confetti, setConfetti] = useState(0);
  const [, start] = useTransition();
  const left = items.filter((t) => !gone[t.id]);
  const done = items.filter((t) => gone[t.id]);
  if (!items.length) return null;

  const act = (id: string, kind: "continued" | "completed") =>
    start(async () => {
      setBusy(`${id}:${kind}`);
      setError("");
      const res = kind === "continued" ? await continueTaskAction(id) : await setTaskStatus(id, "Completed");
      setBusy("");
      if (!res.ok) return setError(res.error);
      setGone((g) => ({ ...g, [id]: kind }));
      setConfetti((n) => n + 1);
    });

  return (
    <section className="card carry" aria-labelledby="carry-title">
      <PlayOnce src="/anim/confetti.gif" play={confetti} durationMs={2600} width={150} height={150} className="confetti" />
      <div className="row-between wrap">
        <div>
          <h2 id="carry-title" className="h-light h-sm">
            Your unfinished tasks
          </h2>
          <p className="muted small">
            {left.length
              ? `${left.length} from earlier ${left.length === 1 ? "day is" : "days are"} still Pending or In Progress. Continue today in one click, or mark it done.`
              : "All caught up."}
          </p>
        </div>
      </div>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      <ul className="carry-list">
        {left.map((t) => (
          <li key={t.id} className="carry-row">
            <div className="grow min0">
              <div className="card-title sm ellipsis">{t.title}</div>
              <div className="small muted">
                {t.client} · {t.date}
              </div>
            </div>
            <StatusPill status={t.status} />
            <div className="row-actions">
              <button type="button" className="btn btn-sm" disabled={!!busy} onClick={() => act(t.id, "continued")}>
                {busy === `${t.id}:continued` ? (
                  <>
                    <ButtonLoader /> Adding…
                  </>
                ) : (
                  "Continue today"
                )}
              </button>
              <button type="button" className="btn btn-sm btn-secondary" disabled={!!busy} onClick={() => act(t.id, "completed")}>
                {busy === `${t.id}:completed` ? "Saving…" : "Mark completed"}
              </button>
            </div>
          </li>
        ))}
        {done.map((t) => (
          <li key={t.id} className="carry-row carry-done" role="status">
            <div className="grow min0">
              <div className="card-title sm ellipsis">{t.title}</div>
              <div className="small muted">{gone[t.id] === "continued" ? "Added to today's updates" : "Marked completed"}</div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
