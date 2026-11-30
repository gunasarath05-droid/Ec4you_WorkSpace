/**
 * Google Sheets access through the Apps Script web app in google-apps-script/Code.gs.
 * Server-only. Configure in .env.local:
 *   GOOGLE_SCRIPT_URL     – the Web app URL from Apps Script (ends in /exec)
 *   GOOGLE_SCRIPT_SECRET  – the same value as SECRET in Code.gs
 * The secret is sent in the POST body (never in the URL), so it doesn't end up in logs or history.
 *
 * Speed: each Apps Script call takes 2–5 s, so reads never wait for it after the first load.
 * We keep the last copy of each tab in memory, serve it instantly, and refresh it in the
 * background once it's older than FRESH_MS ("stale-while-revalidate"). The app's own writes
 * are applied to that copy straight away, so people see their changes immediately.
 * Edits typed into the Sheet by hand show up within a page load or two (~15–30 s).
 */

export const sheetsEnabled = () => Boolean(process.env.GOOGLE_SCRIPT_URL);

type Reply = { ok: true; values?: string[][]; appended?: boolean; updated?: boolean } | { ok: false; error: string };

async function call(body: Record<string, unknown>): Promise<Reply & { ok: true }> {
  const url = process.env.GOOGLE_SCRIPT_URL!;
  const secret = process.env.GOOGLE_SCRIPT_SECRET;
  if (!secret) throw new Error("GOOGLE_SCRIPT_URL is set but GOOGLE_SCRIPT_SECRET is missing in .env.local.");

  let res: Response;
  try {
    // Apps Script answers POST with a redirect to the result; fetch follows it.
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ ...body, secret }),
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
  } catch (err) {
    throw new Error(`Couldn't reach the Apps Script web app: ${(err as Error).message}`);
  }
  const text = await res.text();
  let data: Reply;
  try {
    data = JSON.parse(text) as Reply;
  } catch {
    // An HTML page usually means the deployment isn't set to "Anyone", or the URL is wrong.
    throw new Error(`Apps Script returned HTTP ${res.status} without JSON. Check GOOGLE_SCRIPT_URL and that the web app's access is "Anyone".`);
  }
  if (!data.ok) {
    if (data.error === "unauthorized") throw new Error("Apps Script rejected the secret. GOOGLE_SCRIPT_SECRET must match SECRET in Code.gs.");
    throw new Error(`Apps Script error: ${data.error}`);
  }
  return data;
}

/* ---------- in-memory copy of each tab ---------- */

const FRESH_MS = 15_000;

type Entry = {
  values?: string[][]; // header row + data rows, as last read (plus our own writes)
  fetchedAt: number;
  headers: string[]; // headers the app expects (sent so the script can create them)
  loading?: Promise<string[][]>;
  writes: number; // bumps on every write, so an in-flight read can't undo a newer write
};

// On globalThis so every route bundle and dev hot-reload shares one copy.
const store: Map<string, Entry> = ((globalThis as { __sheetTabs?: Map<string, Entry> }).__sheetTabs ??= new Map());

function entry(tab: string, headers: string[]): Entry {
  let e = store.get(tab);
  if (!e) {
    e = { fetchedAt: 0, headers, writes: 0 };
    store.set(tab, e);
  }
  return e;
}

function refresh(tab: string, e: Entry): Promise<string[][]> {
  if (e.loading) return e.loading;
  const writesAtStart = e.writes;
  const p = call({ action: "read", tab, headers: e.headers })
    .then(({ values = [] }) => {
      if (e.writes === writesAtStart) {
        e.values = values;
        e.fetchedAt = Date.now();
      } else {
        // A write landed while we were reading: this copy may predate it. Keep ours, read again soon.
        e.fetchedAt = 0;
      }
      return e.values ?? values;
    })
    .finally(() => {
      e.loading = undefined;
    });
  e.loading = p;
  return p;
}

/** Start loading tabs in the background (e.g. at server start) so the first visitor doesn't wait. */
export function prefetch(tabs: { tab: string; headers: string[] }[]) {
  if (!sheetsEnabled()) return;
  for (const { tab, headers } of tabs) {
    refresh(tab, entry(tab, headers)).catch((err) => console.error(`[sheets] prefetch ${tab}:`, (err as Error).message));
  }
}

async function values(tab: string, headers: string[]): Promise<string[][]> {
  const e = entry(tab, headers);
  if (!e.values) return refresh(tab, e); // first load ever: we have to wait
  if (Date.now() - e.fetchedAt > FRESH_MS) {
    refresh(tab, e).catch((err) => console.error(`[sheets] background refresh ${tab}:`, (err as Error).message));
  }
  return e.values; // instant, even while a refresh runs
}

/* ---------- reading ---------- */

export type Table = { headers: string[]; rows: { get: (header: string) => string }[] };

/** Read a whole tab. Columns are looked up by header name, so reordering columns in the Sheet is safe. */
export async function readTable(tab: string, headers: string[]): Promise<Table> {
  const [head = [], ...body] = await values(tab, headers);
  const names = head.map((h) => String(h).trim());
  const index = new Map(names.map((h, i) => [h, i]));
  return {
    headers: names,
    rows: body.map((cells) => ({
      get: (h: string) => {
        const at = index.get(h);
        return at === undefined ? "" : String(cells[at] ?? "").trim();
      },
    })),
  };
}

/* ---------- writing ---------- */

/** Header row in our copy, adding any expected header the script will have appended too. */
function headRow(e: Entry): string[] {
  const head = (e.values ??= [[]])[0] ?? (e.values[0] = []);
  for (const h of e.headers) if (!head.includes(h)) head.push(h);
  return head;
}

/** Append one row; values go under their header names. The script stores them as plain text. */
export async function appendRow(tab: string, headers: string[], record: Record<string, string>) {
  await call({ action: "append", tab, headers, record });
  const e = entry(tab, headers);
  e.writes++;
  if (e.values) {
    const head = headRow(e);
    e.values.push(head.map((h) => record[h] ?? ""));
  }
}

/**
 * Delete the row whose "ID" column equals id. Returns false if there was no such row.
 * Throws OutdatedScriptError if the deployed Code.gs predates the deleteById action.
 */
export async function deleteRowById(tab: string, headers: string[], id: string): Promise<boolean> {
  try {
    const { deleted } = (await call({ action: "deleteById", tab, headers, id })) as { deleted?: boolean };
    const e = entry(tab, headers);
    e.writes++;
    e.fetchedAt = 0; // re-read on next use
    return Boolean(deleted);
  } catch (err) {
    if ((err as Error).message.includes("unknown action")) throw new OutdatedScriptError();
    throw err;
  }
}

export class OutdatedScriptError extends Error {
  constructor() {
    super("The deployed Apps Script can't delete rows yet. Update Code.gs and deploy a new version.");
  }
}

/** Overwrite some columns of the row whose "ID" column equals id. Returns false if no such row. */
export async function updateRowById(tab: string, headers: string[], id: string, record: Record<string, string>): Promise<boolean> {
  const { updated } = await call({ action: "updateById", tab, headers, id, record });
  const e = entry(tab, headers);
  e.writes++;
  if (updated && e.values) {
    const head = headRow(e);
    const idCol = head.indexOf("ID");
    const row = e.values.slice(1).find((r) => r[idCol] === id);
    if (row) {
      for (const [h, v] of Object.entries(record)) {
        const col = head.indexOf(h);
        if (col >= 0) row[col] = v;
      }
    } else {
      e.fetchedAt = 0; // row not in our copy: pick it up on the next read
    }
  }
  return Boolean(updated);
}

/** Send an email from the Apps Script owner's Google account (MailApp). Only to the allowed domain. */
export async function sendMail(mail: { to: string; subject: string; text: string; html: string }) {
  try {
    await call({ action: "sendMail", ...mail });
  } catch (err) {
    if ((err as Error).message.includes("unknown action")) {
      throw new Error("The deployed Apps Script can't send email yet. Update Code.gs and deploy a new version.");
    }
    throw err;
  }
}
