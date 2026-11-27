"use client";

import { useEffect } from "react";

/** Shown when a page can't load its data, e.g. Google Sheets is unreachable or not shared yet. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="login-bg">
      <section className="login-card" aria-labelledby="error-title">
        <div className="center">
          <h1 id="error-title" className="h-light h-lg">
            Couldn’t load the team sheet
          </h1>
          <p className="muted">Your data is safe. This is usually a brief connection problem with Google Sheets.</p>
        </div>
        <button type="button" className="btn btn-block" onClick={reset}>
          Try again
        </button>
        <p className="muted small center">Still failing? Tell your Admin team{error.digest ? ` and mention code ${error.digest}` : ""}.</p>
      </section>
    </main>
  );
}
