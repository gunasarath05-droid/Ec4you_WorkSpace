import type { Status } from "@/lib/types";

const CLASS: Record<Status, string> = {
  Pending: "status status-pending",
  "In Progress": "status status-progress",
  Completed: "status status-done",
};

export function StatusPill({ status }: { status: Status }) {
  return <span className={CLASS[status]}>{status}</span>;
}
