// One-time copy of the Google Sheet's Members and Tasks tabs into MongoDB.
// Rows are marked as already in the Sheet, so nothing is appended twice.
// Safe to run more than once: records already in MongoDB (same ID) are skipped.
//
//   node scripts/migrate-sheet-to-mongo.mjs           # dry run: shows what would be copied
//   node scripts/migrate-sheet-to-mongo.mjs --write   # copy
//
// Reads GOOGLE_SCRIPT_URL, GOOGLE_SCRIPT_SECRET and MONGODB_URI from .env.local.
import { readFileSync } from "node:fs";
import { MongoClient } from "mongodb";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^\w+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim().replace(/^"|"$/g, "")]),
);
const WRITE = process.argv.includes("--write");
const TEAM_NAMES = { dm: "Digital Marketing", web: "Web Developers", app: "App Developer", gd: "Graphic Designer", ve: "Video Editing", cw: "Content Writer", vg: "Videography", admin: "Admin" };
const STATUSES = ["Pending", "In Progress", "Completed"];
const PRIORITIES = ["High", "Medium", "Low"];
const pick = (list, v, fallback) => list.find((x) => x.toLowerCase() === String(v).trim().toLowerCase()) ?? fallback;
const IST = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });

async function readTab(tab) {
  const res = await fetch(env.GOOGLE_SCRIPT_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action: "read", tab, headers: [], secret: env.GOOGLE_SCRIPT_SECRET }),
    redirect: "follow",
  });
  const data = await res.json();
  if (!data.ok) throw new Error(`${tab}: ${data.error}`);
  const [head = [], ...rows] = data.values ?? [];
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [String(h).trim(), String(r[i] ?? "").trim()])));
}

const inSheet = { dirty: false, rev: 1, appended: true };

const members = (await readTab("Members"))
  .filter((r) => r.ID && r.Email && TEAM_NAMES[r["Team ID"]])
  .map((r) => ({ id: r.ID, name: r.Name, email: r.Email.toLowerCase(), teamId: r["Team ID"], role: TEAM_NAMES[r["Team ID"]], registeredAt: r["Registered at"] || undefined, sheet: inSheet }));

const tasks = (await readTab("Tasks"))
  .filter((r) => r.ID && !Number.isNaN(new Date(r["Created at"]).getTime()))
  .map((r) => {
    const createdAt = new Date(r["Created at"]).toISOString();
    return {
      id: r.ID,
      memberId: r["Member ID"],
      teamId: r["Team ID"],
      clientId: r["Client ID"],
      title: r["Task title"],
      details: r["Work details"],
      workType: r["Work type"],
      priority: pick(PRIORITIES, r.Priority, "Medium"),
      status: pick(STATUSES, r.Status, "Pending"),
      dateKey: IST.format(new Date(createdAt)),
      createdAt,
      updatedAt: r["Updated at"] || createdAt,
      sheet: inSheet,
    };
  });

console.log(`Sheet: ${members.length} member(s), ${tasks.length} task(s)`);
for (const m of members) console.log(`  member  ${m.id}  ${m.name}  (${m.role})`);
for (const t of tasks) console.log(`  task    ${t.dateKey}  ${t.memberId}  "${t.title}"  ${t.status}`);

const client = new MongoClient(env.MONGODB_URI);
try {
  const db = client.db();
  for (const [name, docs] of [["members", members], ["tasks", tasks]]) {
    const col = db.collection(name);
    const existing = new Set((await col.find({ id: { $in: docs.map((d) => d.id) } }, { projection: { id: 1 } }).toArray()).map((d) => d.id));
    const fresh = docs.filter((d) => !existing.has(d.id));
    console.log(`${name}: ${fresh.length} to copy, ${existing.size} already in MongoDB`);
    if (WRITE && fresh.length) await col.insertMany(fresh);
  }
  console.log(WRITE ? "Done." : "Dry run only. Run again with --write to copy.");
} finally {
  await client.close();
}
