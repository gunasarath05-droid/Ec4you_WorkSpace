export type Status = "Pending" | "In Progress" | "Completed";
export type Priority = "High" | "Medium" | "Low";

export interface Team {
  id: string;
  name: string;
  code: string;
  color: string;
  workTypes: string[];
}

export interface Member {
  id: string;
  name: string;
  role: string;
  teamId: string;
  email: string;
  /** Blocked by an admin: can't sign in. */
  blocked?: boolean;
}

export interface Client {
  id: string;
  name: string;
  /** Website or Instagram page; omitted for clients without one yet. */
  link?: string;
  /** Hidden by an admin: not offered in the Morning Meeting picker (old tasks still show it). */
  hidden?: boolean;
}

export interface Task {
  id: string;
  memberId: string;
  teamId: string;
  clientId: string;
  title: string;
  details: string;
  workType: string;
  priority: Priority;
  status: Status;
  /** YYYY-MM-DD in IST, used to group a day's updates. */
  dateKey: string;
  /** ISO timestamp captured on the server when the task is submitted. */
  createdAt: string;
}
