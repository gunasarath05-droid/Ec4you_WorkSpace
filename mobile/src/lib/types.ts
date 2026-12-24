/* Shapes returned by the website's /api/mobile endpoints. */

export type Status = "Pending" | "In Progress" | "Completed";
export type Priority = "High" | "Medium" | "Low";

export type Team = { id: string; name: string; code: string; color: string; workTypes: string[] };

export type Me = {
  id: string;
  name: string;
  email: string;
  teamId: string;
  teamName: string;
  teamColor: string;
  isAdmin: boolean;
  canEditContent: boolean;
};

export type ContentLists = { types: string[]; niches: string[]; shoot: string[]; script: string[]; deliverable: string[] };

export type Client = { id: string; name: string; link: string; hidden: boolean };

export type Task = {
  id: string;
  memberId: string;
  teamId: string;
  clientId: string;
  title: string;
  details: string;
  workType: string;
  priority: Priority;
  status: Status;
  dateKey: string;
  createdAt: string;
};
export type TeamTask = Task & { memberName: string; clientName: string; teamName: string };

export type Badges = { notifications: number; chat: number };

export type DayStatus = "Present" | "Half day" | "Leave" | "Absent" | "Not updated" | "Week off" | "Holiday";
export type Day = { date: string; status: DayStatus | null; detail?: string; source?: "auto" | "leave" | "admin" };
export type Leave = { date: string; kind: "full" | "half"; reason: string };
export type Holiday = { date: string; name: string };

export type ContentEntry = {
  id: string;
  clientId: string;
  clientName: string;
  date: string;
  type: string;
  title: string;
  niche: string;
  shootRequired: boolean;
  shootStatus: string;
  scriptStatus: string;
  deliverableStatus: string;
  shared: boolean;
  confirmed: boolean;
  posted: boolean;
  createdByName: string;
  updatedByName: string;
};

export type Room = { id: string; title: string; subtitle: string; color: string; kind: "team" | "dm" };
export type Message = { id: string; from: string; text: string; at: string };

export type Notification = { id: string; kind: string; title: string; body?: string; createdAt: string; readAt?: string };
