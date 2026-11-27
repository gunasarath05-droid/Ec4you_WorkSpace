/**
 * Google Sheets access through the Apps Script web app in google-apps-script/Code.gs.
 * Server-only. Configure in .env.local:
 *   GOOGLE_SCRIPT_URL     – the Web app URL from Apps Script (ends in /exec)
 *   GOOGLE_SCRIPT_SECRET  – the same value as SECRET in Code.gs
 * The secret is sent in the POST body (never in the URL), so it doesn't end up in logs or history.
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

/* ---------- reading (with a short cache) ---------- */

export type Table = { headers: string[]; rows: { get: (header: string) => string }[] };

const CACHE_MS = 10_000;
const cache = new Map<string, { at: number; table: Promise<Table> }>();

export function invalidate(tab: string) {
  cache.delete(tab);
}

/** Read a whole tab. Columns are looked up by header name, so reordering columns in the Sheet is safe. */
export function readTable(tab: string, headers: string[]): Promise<Table> {
  const hit = cache.get(tab);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.table;
  const table = call({ action: "read", tab, headers }).then(({ values = [] }) => {
    const [head = [], ...body] = values;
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
  });
  cache.set(tab, { at: Date.now(), table });
  table.catch(() => cache.delete(tab));
  return table;
}

/* ---------- writing ---------- */

/** Append one row; values go under their header names. The script stores them as plain text. */
export async function appendRow(tab: string, headers: string[], record: Record<string, string>) {
  await call({ action: "append", tab, headers, record });
  invalidate(tab);
}

/** Overwrite some columns of the row whose "ID" column equals id. Returns false if no such row. */
export async function updateRowById(tab: string, headers: string[], id: string, record: Record<string, string>): Promise<boolean> {
  const { updated } = await call({ action: "updateById", tab, headers, id, record });
  invalidate(tab);
  return Boolean(updated);
}
