import { getDb, mongoEnabled } from "./lib/db";
import { MEMBERS_TAB } from "./lib/members";
import { syncPending } from "./lib/sheet-sync";
import { prefetch } from "./lib/sheets";
import { TASKS_TAB } from "./lib/store";

// Server start: open the MongoDB connection (and send anything still waiting for the Sheet),
// or, when the Sheet itself is the store, load both tabs so the first visitor doesn't wait.
if (mongoEnabled()) {
  getDb()
    .then(() => syncPending())
    .catch((err) => console.error("[startup]", (err as Error).message));
} else {
  prefetch([MEMBERS_TAB, TASKS_TAB]);
}
