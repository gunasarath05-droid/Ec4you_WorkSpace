/**
 * Workspace EC4U – Morning Meeting: Google Sheets bridge.
 *
 * Paste this into the Sheet: Extensions → Apps Script → replace Code.gs → Save.
 * Then Deploy → New deployment → type "Web app":
 *   Execute as: Me      Who has access: Anyone
 * Copy the Web app URL into GOOGLE_SCRIPT_URL in the app's .env.local.
 *
 * Set SECRET below to the same value as GOOGLE_SCRIPT_SECRET in .env.local.
 * Anyone without the secret gets "unauthorized". After changing this file,
 * use Deploy → Manage deployments → Edit → Version: New version, so the URL stays the same.
 */
const SECRET = "CHANGE-ME-to-a-long-random-secret";

/** Sign-in codes are only ever emailed to this domain, even if the secret leaks. */
const MAIL_DOMAIN = "ec4you.in";

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (!SECRET || SECRET.indexOf("CHANGE-ME") === 0) return reply({ ok: false, error: "Set SECRET in the Apps Script first." });
    if (body.secret !== SECRET) return reply({ ok: false, error: "unauthorized" });

    if (body.action === "sendMail") return reply(sendMail(body));

    const sheet = ensureTab(String(body.tab || ""), body.headers || []);
    if (body.action === "read") return reply({ ok: true, values: sheet.getDataRange().getDisplayValues() });

    // Writes: one at a time, so two people saving together can't clash.
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (body.action === "append") return reply({ ok: true, appended: append(sheet, body.record || {}) });
      if (body.action === "updateById") return reply({ ok: true, updated: updateById(sheet, String(body.id || ""), body.record || {}) });
      if (body.action === "deleteById") return reply({ ok: true, deleted: deleteById(sheet, String(body.id || "")) });
      return reply({ ok: false, error: "unknown action" });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return reply({ ok: false, error: String((err && err.message) || err) });
  }
}

/** Sign-in code email, sent from the account that deployed this script. */
function sendMail(body) {
  const to = String(body.to || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+$/.test(to) || to.split("@")[1] !== MAIL_DOMAIN) return { ok: false, error: "recipient not allowed" };
  if (MailApp.getRemainingDailyQuota() < 1) return { ok: false, error: "daily email quota used up" };
  MailApp.sendEmail({
    to: to,
    subject: String(body.subject || "").slice(0, 200),
    body: String(body.text || ""),
    htmlBody: String(body.html || ""),
    name: "Workspace EC4U",
  });
  return { ok: true, quotaLeft: MailApp.getRemainingDailyQuota() };
}

/** Visiting the URL in a browser just confirms the deployment works. */
function doGet() {
  return reply({ ok: true, message: "Morning Meeting sheet bridge is running." });
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Create the tab if needed and add any missing headers at the end of row 1 (existing columns are left alone). */
function ensureTab(name, headers) {
  if (!name) throw new Error("tab is required");
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.setFrozenRows(1);
  }
  const lastCol = sheet.getLastColumn();
  const current = lastCol ? sheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0] : [];
  const missing = headers.filter(function (h) { return current.indexOf(h) === -1; });
  if (missing.length) {
    const range = sheet.getRange(1, current.length + 1, 1, missing.length);
    range.setValues([missing]).setFontWeight("bold");
  }
  return sheet;
}

function headerRow(sheet) {
  return sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
}

/**
 * Store text exactly as typed. Rich-text values are always plain text in Sheets:
 * "=…" never becomes a formula and timestamps aren't turned into local dates.
 */
function asText(v) {
  return SpreadsheetApp.newRichTextValue().setText(v === null || v === undefined ? "" : String(v)).build();
}

function append(sheet, record) {
  const headers = headerRow(sheet);
  const row = headers.map(function (h) { return asText(record[h]); });
  const range = sheet.getRange(sheet.getLastRow() + 1, 1, 1, headers.length);
  range.setNumberFormat("@").setRichTextValues([row]);
  return true;
}

/** Row number (2-based) whose "ID" column equals id, or -1. */
function findRow(sheet, id) {
  if (!id) return -1;
  const headers = headerRow(sheet);
  const idCol = headers.indexOf("ID");
  const lastRow = sheet.getLastRow();
  if (idCol === -1 || lastRow < 2) return -1;
  const ids = sheet.getRange(2, idCol + 1, lastRow - 1, 1).getDisplayValues();
  for (let i = 0; i < ids.length; i++) if (ids[i][0] === id) return i + 2;
  return -1;
}

/** Remove the row whose "ID" column equals id. */
function deleteById(sheet, id) {
  const row = findRow(sheet, id);
  if (row === -1) return false;
  sheet.deleteRow(row);
  return true;
}

/** Find the row whose "ID" column equals id and overwrite the given columns. */
function updateById(sheet, id, record) {
  if (!id) return false;
  const headers = headerRow(sheet);
  const idCol = headers.indexOf("ID");
  const lastRow = sheet.getLastRow();
  if (idCol === -1 || lastRow < 2) return false;
  const ids = sheet.getRange(2, idCol + 1, lastRow - 1, 1).getDisplayValues();
  for (let i = 0; i < ids.length; i++) {
    if (ids[i][0] === id) {
      Object.keys(record).forEach(function (h) {
        const col = headers.indexOf(h);
        if (col !== -1) sheet.getRange(i + 2, col + 1).setNumberFormat("@").setRichTextValue(asText(record[h]));
      });
      return true;
    }
  }
  return false;
}

/**
 * Run this once from the editor (select "authorizeMail" → Run) to give the script permission
 * to send sign-in emails ("Send email as you"). Then deploy a new version.
 */
function authorizeMail() {
  Logger.log("Emails left today: " + MailApp.getRemainingDailyQuota());
}
