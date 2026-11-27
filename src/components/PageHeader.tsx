import type { ReactNode } from "react";

export function PageHeader({ title, status, children }: { title: string; status: string; children?: ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1 className="h-light h-xl">{title}</h1>
        <p className="live-status">
          <span className="dot" aria-hidden="true" />
          {status}
        </p>
      </div>
      {children ? <div className="header-actions">{children}</div> : null}
    </div>
  );
}
