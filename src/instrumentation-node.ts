import { MEMBERS_TAB } from "./lib/members";
import { prefetch } from "./lib/sheets";
import { TASKS_TAB } from "./lib/store";

prefetch([MEMBERS_TAB, TASKS_TAB]);
