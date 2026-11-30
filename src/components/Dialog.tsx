"use client";

import { useId, useLayoutEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { IconX } from "./icons";

export type Result = { ok: true } | { ok: false; error: string };

/** Native <dialog>: Esc closes it, focus is trapped and returns to the button that opened it. */
export function Dialog({ title, open, onClose, children }: { title: string; open: boolean; onClose: () => void; children: ReactNode }) {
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
export function useRun(onDone?: () => void) {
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

export const ErrorText = ({ error }: { error: string }) =>
  error ? (
    <p className="form-error" role="alert">
      {error}
    </p>
  ) : null;

