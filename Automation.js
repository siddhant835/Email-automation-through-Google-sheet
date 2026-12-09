/************************************************************
 * =========================================================
 *  COMBINED SCRIPT — MAIL MERGE + CSR DASHBOARD
 *
 *  PATCHED (this revision):
 *   • NEW: EMAIL RECOVERY STATUS section on the dashboard.
 *     Reads Mail_not_found sheet, counts company rows by
 *     background colour:
 *       – RED background   → "New emails found but invalid"
 *       – WHITE background → "New email IDs not found"
 *     Two summary boxes side-by-side below KEY METRICS.
 *   • NEW: onEdit(e) simple trigger — auto-refreshes the
 *     dashboard when Mail_not_found is edited (debounced
 *     15s). Optional install/uninstall menu items too.
 *
 *  Earlier patches retained:
 *   • KEY METRICS has only 4 cards (no company list).
 *   • Menu trimmed — only "Send only selected rows".
 *   • "REMAINING EMAILS" driven by Column J.
 *   • DAILY FOLLOW-UP 1 SCHEDULE box at K27 (no overdue).
 *   • computeCompaniesRepeated3Plus_() + menu item.
 *   • Advanced Gmail API send, retry/backoff, etc.
 * =========================================================
 ************************************************************/

/************************************************************
 * ================= RATE-LIMIT TUNING =====================
 ************************************************************/
const SEND_DELAY_MS             = 3000;
const MAX_SEND_RETRIES          = 5;
const RATE_LIMIT_BASE_DELAY_MS  = 2000;
const NON_RATE_BASE_DELAY_MS    = 1000;
const MAX_RUNTIME_MS            = 5 * 60 * 1000;
const SAFE_BATCH_MAX            = 50;

/************************************************************
 * ================= MAIL MERGE CONSTANTS ==================
 ************************************************************/
const RECIPIENT_COL = "Recipient";
const CC_COL = "secondary";
const NAME_COL = "Name";
const COMPANY_COL_ALIASES = [
  "Company", "Company Name", "Organization", "Organization Name", NAME_COL
];

const EMAIL_SENT_COL = "Email Sent";
const EMAIL_STATUS_ALIASES = ["Email Sent", "Email Status"];
const EMAIL_SENT_DATETIME_COL = "Email Sent Date & Time";
const EMAIL_SENT_DATETIME_ALIASES = [
  "Email Sent Date & Time", "Email Status Date & Time",
  "Email Sent Date Time", "Email Status Date Time"
];

const INITIAL_MESSAGE_ID_COL = "Initial Gmail Message ID";
const THREAD_ID_COL = "Gmail Thread ID";
const FOLLOW_UP_COL = "Follow Up";

const FOLLOW_UP_1_SENT_COL = "Follow Up 1 Sent";
const FOLLOW_UP_1_SENT_ALIASES = ["Follow Up 1 Sent", "Follow Up 1 Status"];
const FOLLOW_UP_1_DATETIME_COL = "Follow Up 1 Date & Time";
const FOLLOW_UP_1_DATETIME_ALIASES = [
  "Follow Up 1 Date & Time", "Follow Up 1 Status Date & Time",
  "Follow Up 1 Date Time", "Follow Up 1 Status Date Time"
];
const FOLLOW_UP_1_MESSAGE_ID_COL = "Follow Up 1 Gmail Message ID";

const FOLLOW_UP_2_SENT_COL = "Follow Up 2 Sent";
const FOLLOW_UP_2_SENT_ALIASES = ["Follow Up 2 Sent", "Follow Up 2 Status"];
const FOLLOW_UP_2_DATETIME_COL = "Follow Up 2 Date & Time";
const FOLLOW_UP_2_DATETIME_ALIASES = [
  "Follow Up 2 Date & Time", "Follow Up 2 Status Date & Time",
  "Follow Up 2 Date Time", "Follow Up 2 Status Date Time"
];
const FOLLOW_UP_2_MESSAGE_ID_COL = "Follow Up 2 Gmail Message ID";

function normalizeHeaderName(value) {
  return String(value || "").trim().replace(/\s+/g, " ").toLowerCase();
}
function findHeaderIndex(headers, aliases) {
  const norm = headers.map(normalizeHeaderName);
  for (let i = 0; i < aliases.length; i++) {
    const idx = norm.indexOf(normalizeHeaderName(aliases[i]));
    if (idx !== -1) return idx;
  }
  return -1;
}
function normalizeStatusText(value) { return String(value || "").trim().toLowerCase(); }

function isStatusSent(value) {
  const s = String(value || "").trim().toLowerCase();
  if (!s) return false;
  if (/fail|error|not\s*sent|unsent|pending|skip/.test(s)) return false;
  if (/sent|success|done|complete|\byes\b/.test(s)) return true;
  return false;
}

function getStatusDisplayValue(columnName) {
  return String(columnName || "").toLowerCase().indexOf("status") !== -1 ? "Sent" : "Yes";
}

/************************************************************
 * GMAIL DRAFT SUBJECTS
 ************************************************************/
const INITIAL_EMAIL_DRAFT_SUBJECT =
  "CSR Partnership Proposal for the year 2026-2027 | Mahesh Foundation.";
const FOLLOW_UP_1_DRAFT_SUBJECT = "Follow-up 1 - Mahesh Foundation";
const FOLLOW_UP_2_DRAFT_SUBJECT = "Follow-up 2 - Mahesh Foundation";

/************************************************************
 * ================= DASHBOARD CONSTANTS ===================
 ************************************************************/
const CONFIG = {
  SPREADSHEET_ID: "11vF7n6GJJBa4lpHh433T36x_PsW8dYXcNM1scq1sIXE",
  SOURCE_GID:     0,
  DASHBOARD_GID:  331188939
};

const MAIL_NOT_FOUND_SHEET_NAME = "Mail_not_found";
const AUTO_REFRESH_DEBOUNCE_MS  = 15000;

const COLUMN_NAMES = {
  COMPANY: "", EMAILS: "", FOLLOWUP1: "", FOLLOWUP2: "",
  EMAIL_DATE: "", FU1_DATE: "", FU2_DATE: ""
};

const COLOR = {
  blue: "#1a73e8", blueDark: "#0b47a1", blueLight: "#e8f0fe",
  green: "#188038", greenLight: "#e6f4ea",
  orange: "#b06000", orangeLight: "#fef7e0",
  red: "#c5221f", redLight: "#fce8e6",
  grey: "#5f6368", greyLight: "#f1f3f4",
  white: "#ffffff", border: "#dadce0", rowAlt: "#fafbfc",
  teal: "#00897b", purple: "#8e24aa"
};

const TOTAL_COLS   = 6;
const LEFT_PAD     = 2;
const RIGHT_PAD    = 2;
const COL_OFFSET   = LEFT_PAD + 1;
const PAD_WIDTH    = 70;
const CONTENT_WIDTHS = [40, 240, 140, 140, 140, 140];

const TEAM_PERF_EMAIL_COL_IDX = 16;
const TEAM_PERF_FU_COL_IDX    = 17;
const TEAM_PERF_HELPER_COL    = 30;
const TEAM_CHART_START_COL    = 15;

const EST_COMPLETION_LEAVE_DATE_KEY = "2026-11-21";
const EST_COMPLETION_AVG_WINDOW_DAYS = 30;

const FU_TRACKER_START_ROW  = 5;
const FU_TRACKER_START_COL  = 11;
const FU_TRACKER_CYCLE_DAYS = 15;

const FOLLOWUP_SCHEDULE_START_ROW = 27;
const FOLLOWUP_SCHEDULE_MAX_ROWS  = 90;
const FOLLOWUP_SCHEDULE_LEAD_DAYS = 15;

const REMAINING_EMAILS_COL_IDX = 9;

/************************************************************
 * =========================================================
 *   SINGLE onOpen
 * =========================================================
 ************************************************************/
function onOpen() {
  const ui = SpreadsheetApp.getUi();

  ui.createMenu("Mail Merge")
    .addSubMenu(
      ui.createMenu("Initial Emails")
        .addItem("Send only selected rows", "triggerSelectedEmailSend")
    )
    .addSubMenu(
      ui.createMenu("Follow-Up 1")
        .addItem("Send only selected rows", "sendFollowUp1Selected")
    )
    .addSubMenu(
      ui.createMenu("Follow-Up 2")
        .addItem("Send only selected rows", "sendFollowUp2Selected")
    )
    .addSeparator()
    .addItem("Create Follow-Up Dropdown", "createFollowUpDropdown")
    .addToUi();

  ui.createMenu("CSR Dashboard")
    .addItem("Refresh Dashboard", "refreshCsrDashboard")
    .addItem("Renumber Column A (1..N)", "fillSerialNumbers")
    .addItem("List Companies Repeated 3+ Times", "listCompaniesRepeated3Plus")
    .addItem("Clean Bogus Follow-Up Dates", "cleanBogusFollowUpDates")
    .addSeparator()
    .addItem("Install Auto-Refresh Trigger (Mail_not_found)", "installAutoRefreshTrigger")
    .addItem("Remove Auto-Refresh Trigger", "uninstallAutoRefreshTrigger")
    .addSeparator()
    .addItem("Check Remaining Email Quota", "checkRemainingEmailQuota")
    .addItem("Diagnose Quota (run from editor)", "diagnoseQuota")
    .addItem("Diagnose Recipient (run from editor)", "diagnoseRecipient")
    .addItem("Debug Columns", "debugColumns")
    .addItem("Debug List Sheets", "debugListSheets")
    .addToUi();
}

function triggerSelectedEmailSend() {
  sendInitialEmailsSelected();
}

/************************************************************
 * ============ AUTO-REFRESH ON MAIL_NOT_FOUND EDIT ========
 ************************************************************/
/**
 * Simple onEdit trigger — fires on any edit in the bound
 * spreadsheet. Only reacts when the edited range belongs to
 * the Mail_not_found sheet, and only once per 15 s window.
 */
function onEdit(e) {
  try {
    if (!e || !e.range) return;
    const sheet = e.range.getSheet();
    if (!sheet || sheet.getName() !== MAIL_NOT_FOUND_SHEET_NAME) return;

    const props = PropertiesService.getDocumentProperties();
    const last  = Number(props.getProperty("MNF_LAST_AUTO_REFRESH") || 0);
    const now   = Date.now();
    if (now - last < AUTO_REFRESH_DEBOUNCE_MS) return;
    props.setProperty("MNF_LAST_AUTO_REFRESH", String(now));

    refreshCsrDashboard();
  } catch (err) {
    Logger.log("onEdit auto-refresh failed: " + (err && err.message ? err.message : err));
  }
}

/**
 * Installable variant (backup if simple trigger doesn't fire
 * for some accounts). Call once from the menu.
 */
const AUTO_REFRESH_TRIGGER_FN = "onEditAutoRefreshMailNotFound";

function installAutoRefreshTrigger() {
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (t.getHandlerFunction() === AUTO_REFRESH_TRIGGER_FN) ScriptApp.deleteTrigger(t);
  });
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  ScriptApp.newTrigger(AUTO_REFRESH_TRIGGER_FN).forSpreadsheet(ss).onEdit().create();
  SpreadsheetApp.getUi().alert(
    "Installable auto-refresh trigger installed.\n\n" +
    "The CSR Dashboard will now refresh whenever the \"" +
    MAIL_NOT_FOUND_SHEET_NAME + "\" sheet is edited."
  );
}

function uninstallAutoRefreshTrigger() {
  let removed = 0;
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (t.getHandlerFunction() === AUTO_REFRESH_TRIGGER_FN) {
      ScriptApp.deleteTrigger(t); removed++;
    }
  });
  SpreadsheetApp.getUi().alert(removed > 0
    ? "Installable trigger removed (" + removed + " deleted)."
    : "No installable trigger was installed."
  );
}

function onEditAutoRefreshMailNotFound(e) {
  onEdit(e);
}

/************************************************************
 * ============ RETRY / QUOTA / TIME HELPERS ===============
 ************************************************************/
function getErrorMessage_(error) {
  return String((error && error.message) || error || "");
}

function isDailySendingLimitError_(error) {
  const msg = getErrorMessage_(error).toLowerCase();
  return /you have reached a limit for sending mail|daily user sending limit|daily sending quota|daily limit exceeded|user-rate limit exceeded|mail service not available|550 5\.4\.5|sending limit/.test(msg);
}

function isRateLimitError_(error) {
  const msg = getErrorMessage_(error).toLowerCase();
  return isDailySendingLimitError_(error) ||
    /rate limit|too many requests|service invoked too many times|backing off|429/.test(msg);
}

function sendWithRetry_(sendFn, label) {
  let lastError;
  for (let attempt = 0; attempt <= MAX_SEND_RETRIES; attempt++) {
    try {
      return sendFn();
    } catch (error) {
      lastError = error;
      if (isDailySendingLimitError_(error)) {
        Logger.log((label || "Send") + " — daily sending limit reached; stopping without retry.");
        throw error;
      }
      if (attempt >= MAX_SEND_RETRIES) break;
      const rateLimited = isRateLimitError_(error);
      const delay = rateLimited
        ? RATE_LIMIT_BASE_DELAY_MS * Math.pow(2, attempt)
        : NON_RATE_BASE_DELAY_MS * (attempt + 1);
      Logger.log(
        (label || "Send") + " — attempt " + (attempt + 1) + " failed: " +
        getErrorMessage_(error) + " — retrying in " + delay + "ms"
      );
      Utilities.sleep(delay);
    }
  }
  throw lastError;
}

function countMessageRecipients_(to, cc) {
  const combined = [to, cc].join(",");
  const parts = combined.split(/[;,]/);
  const addresses = new Set();
  for (let i = 0; i < parts.length; i++) {
    let s = String(parts[i] || "").trim();
    const angle = s.match(/<([^>]+)>/);
    if (angle) s = angle[1].trim();
    s = s.toLowerCase();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) addresses.add(s);
  }
  return addresses.size;
}

function getRemainingQuota_() {
  try {
    const q = MailApp.getRemainingDailyQuota();
    if (typeof q === "number" && isFinite(q)) return Math.max(0, q);
    return -1;
  } catch (e) {
    Logger.log("getRemainingDailyQuota failed (treating as unknown): " + e.message);
    return -1;
  }
}

function resolveMailAppQuota_(requestedBatchSize) {
  const remaining = getRemainingQuota_();

  if (remaining > 0) {
    return {
      proceed: true,
      batchSize: Math.min(requestedBatchSize, remaining),
      usable: true,
      displayQuota: remaining,
      warning: ""
    };
  }

  if (remaining === 0) {
    const proceed = SpreadsheetApp.getUi().alert(
      "MailApp quota indicator shows 0 remaining.",
      "This script sends through the Gmail API, whose quota is separate " +
      "from the Apps Script MailApp pool.\n\n" +
      "You can still try — the Gmail API will reject the send if it is " +
      "truly blocked.\n\nProceed with a small batch anyway?",
      SpreadsheetApp.getUi().ButtonSet.YES_NO
    );
    if (proceed !== SpreadsheetApp.getUi().Button.YES) {
      return { proceed: false };
    }
    return {
      proceed: true,
      batchSize: Math.min(requestedBatchSize, SAFE_BATCH_MAX),
      usable: false,
      displayQuota: 0,
      warning: "⚠️ MailApp indicator was 0 — relied on Gmail API instead."
    };
  }

  return {
    proceed: true,
    batchSize: Math.min(requestedBatchSize, SAFE_BATCH_MAX),
    usable: false,
    displayQuota: -1,
    warning: "⚠️ MailApp quota could not be read — relied on Gmail API instead."
  };
}

/************************************************************
 * ================= INITIAL EMAIL ==========================
 ************************************************************/
function sendInitialEmailsSelected() { sendInitialEmailsBatch(null, true); }

function sendInitialEmailsBatch(batchSize, selectedOnly) {
  batchSize = Math.min(selectedOnly ? SAFE_BATCH_MAX : normalizeBatchSize(batchSize), SAFE_BATCH_MAX);

  const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  const selectedRows = selectedOnly ? getSelectedDataRows(sheet) : null;

  if (selectedOnly && Object.keys(selectedRows).length === 0) {
    SpreadsheetApp.getUi().alert("Select at least one data row first.");
    return;
  }

  const data = sheet.getDataRange().getValues();
  if (data.length < 2) { SpreadsheetApp.getUi().alert("No data found in the sheet."); return; }

  const headers = data[0];
  const recipientCol = headers.indexOf(RECIPIENT_COL);
  const ccCol = headers.indexOf(CC_COL);
  const nameCol = headers.indexOf(NAME_COL);
  const companyCol = findHeaderIndex(headers, COMPANY_COL_ALIASES);
  const emailSentCol = findHeaderIndex(headers, EMAIL_STATUS_ALIASES);
  const emailDateCol = findHeaderIndex(headers, EMAIL_SENT_DATETIME_ALIASES);
  const initialMessageIdCol = headers.indexOf(INITIAL_MESSAGE_ID_COL);
  const threadIdCol = headers.indexOf(THREAD_ID_COL);

  const required = [
    RECIPIENT_COL, CC_COL, NAME_COL, EMAIL_SENT_COL,
    EMAIL_SENT_DATETIME_COL, INITIAL_MESSAGE_ID_COL, THREAD_ID_COL
  ];
  for (let i = 0; i < required.length; i++) {
    const req = required[i];
    let idx = headers.indexOf(req);
    if (req === EMAIL_SENT_COL && idx === -1) idx = findHeaderIndex(headers, EMAIL_STATUS_ALIASES);
    if (req === EMAIL_SENT_DATETIME_COL && idx === -1) idx = findHeaderIndex(headers, EMAIL_SENT_DATETIME_ALIASES);
    if (idx === -1) { SpreadsheetApp.getUi().alert("Missing column:\n\n" + req); return; }
  }

  const draft = getDraftBySubject(INITIAL_EMAIL_DRAFT_SUBJECT);
  if (!draft) {
    SpreadsheetApp.getUi().alert(
      "Initial Gmail draft not found.\n\nCreate a Gmail draft with this exact subject:\n\n" +
      INITIAL_EMAIL_DRAFT_SUBJECT
    );
    return;
  }

  const quotaInfo = resolveMailAppQuota_(batchSize);
  if (!quotaInfo.proceed) return;
  batchSize        = quotaInfo.batchSize;
  const quotaWarning       = quotaInfo.warning;
  const mailAppQuotaUsable = quotaInfo.usable;
  const displayQuota       = quotaInfo.displayQuota;

  const confirm = SpreadsheetApp.getUi().alert(
    "Send Initial Emails?",
    (selectedOnly
      ? "Selected eligible emails will be sent in this click."
      : "Up to " + batchSize + " eligible emails will be sent in this click.") +
    "\n\nAlready-sent rows will be skipped." +
    (mailAppQuotaUsable
      ? "\nRemaining daily quota: " + displayQuota
      : "\n" + quotaWarning),
    SpreadsheetApp.getUi().ButtonSet.YES_NO
  );
  if (confirm !== SpreadsheetApp.getUi().Button.YES) return;

  let sentCount = 0, skippedCount = 0, duplicateCount = 0, errorCount = 0, batchProcessed = 0;
  let timedOut = false, quotaStopped = false;
  let quotaBudget = mailAppQuotaUsable ? displayQuota : Infinity;
  const startTime = Date.now();

  for (let i = 1; i < data.length; i++) {
    if (selectedOnly && !selectedRows[i + 1]) continue;
    if (Date.now() - startTime > MAX_RUNTIME_MS) { timedOut = true; break; }

    try {
      const row = data[i];
      const recipient = String(row[recipientCol] || "").trim();
      const cc = String(row[ccCol] || "").trim();
      const emailSent = String(row[emailSentCol] || "").trim();
      const emailSentHeader = String(headers[emailSentCol] || EMAIL_SENT_COL);

      if (!recipient) { skippedCount++; continue; }
      if (isStatusSent(emailSent)) { skippedCount++; continue; }

      if (hasAlreadyContacted(data, i, recipientCol, companyCol, emailSentCol)) {
        sheet.getRange(i + 1, emailSentCol + 1).setValue("⚠️ Duplicate — skipped");
        duplicateCount++; skippedCount++; continue;
      }

      const recipientCost = countMessageRecipients_(recipient, cc);
      if (recipientCost < 1) {
        Logger.log("Row " + (i + 1) + ": no valid email — skipping. recipient=\"" + recipient + "\" cc=\"" + cc + "\"");
        errorCount++; continue;
      }
      if (mailAppQuotaUsable) {
        const liveQuota = getRemainingQuota_();
        if (liveQuota >= 0) quotaBudget = Math.min(quotaBudget, liveQuota);
      }
      if (recipientCost > quotaBudget) { quotaStopped = true; break; }

      const htmlBody = fillTemplate(draft.htmlBody, row, headers);
      const plainBody = htmlToPlainText(htmlBody);

      const sent = sendWithRetry_(function () {
        return sendGmailApiMessage({
          to: recipient, cc: cc, subject: draft.subject,
          htmlBody: htmlBody, plainBody: plainBody,
          attachments: draft.attachments || []
        });
      }, "Initial email to " + recipient);

      const now = new Date();
      sheet.getRange(i + 1, emailSentCol + 1).setValue(getStatusDisplayValue(emailSentHeader));
      sheet.getRange(i + 1, emailDateCol + 1).setValue(now);
      data[i][emailSentCol] = getStatusDisplayValue(emailSentHeader);
      sheet.getRange(i + 1, initialMessageIdCol + 1).setValue(sent.id);
      sheet.getRange(i + 1, threadIdCol + 1).setValue(sent.threadId);

      sentCount++; batchProcessed++;
      if (quotaBudget !== Infinity) quotaBudget -= recipientCost;
      if (batchProcessed >= batchSize) break;
      Utilities.sleep(SEND_DELAY_MS);

    } catch (error) {
      errorCount++;
      Logger.log("INITIAL EMAIL ERROR - ROW " + (i + 1) + ": " + error.message);
      if (isDailySendingLimitError_(error)) { quotaStopped = true; break; }
    }
  }

  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, emailDateCol + 1, sheet.getLastRow() - 1, 1)
      .setNumberFormat("dd/MM/yyyy hh:mm:ss AM/PM");
  }

  let msg =
    "Initial Email Batch Completed (" + batchSize + " max)\n\n" +
    "Sent: " + sentCount + "\nSkipped: " + skippedCount +
    "\nDuplicates: " + duplicateCount + "\nErrors: " + errorCount;
  if (quotaWarning) msg += "\n\n" + quotaWarning;
  if (timedOut) msg += "\n\n⏸ Stopped before the Apps Script runtime limit. Run the same menu item again to continue.";
  if (quotaStopped) msg += "\n\n⛔ Sending stopped because the available recipient quota was insufficient or Gmail rejected further sending.";
  if (sentCount === 0 && errorCount > 0 && !quotaStopped) {
    msg += "\n\n💡 Every eligible row had an invalid Recipient/CC email. Run 'diagnoseRecipient' from the editor.";
  }
  const qAfter = getRemainingQuota_();
  msg += "\n\nRemaining Apps Script recipient quota (indicator): " + (qAfter < 0 ? "unknown" : qAfter);
  SpreadsheetApp.getUi().alert(msg);
}

/************************************************************
 * ================= FOLLOW-UP 1 / 2 ENTRY POINTS ==========
 ************************************************************/
function sendFollowUp1Selected() { sendFollowUp("FOLLOW_UP_1", null, true); }
function sendFollowUp2Selected() { sendFollowUp("FOLLOW_UP_2", null, true); }

function sendFollowUp(type, batchSize, selectedOnly) {
  batchSize = Math.min(selectedOnly ? SAFE_BATCH_MAX : normalizeBatchSize(batchSize), SAFE_BATCH_MAX);

  const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  const selectedRows = selectedOnly ? getSelectedDataRows(sheet) : null;

  if (selectedOnly && Object.keys(selectedRows).length === 0) {
    SpreadsheetApp.getUi().alert("Select at least one data row first.");
    return;
  }

  const data = sheet.getDataRange().getValues();
  if (data.length < 2) { SpreadsheetApp.getUi().alert("No data found."); return; }

  const headers = data[0];
  const recipientCol = headers.indexOf(RECIPIENT_COL);
  const ccCol = headers.indexOf(CC_COL);
  const emailSentCol = findHeaderIndex(headers, EMAIL_STATUS_ALIASES);
  const initialMessageIdCol = headers.indexOf(INITIAL_MESSAGE_ID_COL);
  const threadIdCol = headers.indexOf(THREAD_ID_COL);
  const followUp1SentCol = findHeaderIndex(headers, FOLLOW_UP_1_SENT_ALIASES);
  const followUp1DateCol = findHeaderIndex(headers, FOLLOW_UP_1_DATETIME_ALIASES);
  const followUp1MessageIdCol = headers.indexOf(FOLLOW_UP_1_MESSAGE_ID_COL);
  const followUp2SentCol = findHeaderIndex(headers, FOLLOW_UP_2_SENT_ALIASES);
  const followUp2DateCol = findHeaderIndex(headers, FOLLOW_UP_2_DATETIME_ALIASES);
  const followUp2MessageIdCol = headers.indexOf(FOLLOW_UP_2_MESSAGE_ID_COL);

  const draftSubject = type === "FOLLOW_UP_1" ? FOLLOW_UP_1_DRAFT_SUBJECT : FOLLOW_UP_2_DRAFT_SUBJECT;
  const draft = getDraftBySubject(draftSubject);
  if (!draft) {
    SpreadsheetApp.getUi().alert("Follow-up Gmail draft not found.\n\nCreate a Gmail draft with this exact subject:\n\n" + draftSubject);
    return;
  }

  const label = type === "FOLLOW_UP_1" ? "Follow-Up 1" : "Follow-Up 2";

  const quotaInfo = resolveMailAppQuota_(batchSize);
  if (!quotaInfo.proceed) return;
  batchSize        = quotaInfo.batchSize;
  const quotaWarning       = quotaInfo.warning;
  const mailAppQuotaUsable = quotaInfo.usable;
  const displayQuota       = quotaInfo.displayQuota;

  const confirm = SpreadsheetApp.getUi().alert(
    "Run " + label + "?",
    (selectedOnly
      ? "Selected eligible " + label + " emails will be sent in this click.\n\n"
      : "Up to " + batchSize + " eligible " + label + " emails will be sent in this click.\n\n") +
    "Already-sent rows will be skipped.\n\nThere is NO 15-day waiting period.\n\n" +
    (mailAppQuotaUsable ? "Remaining daily quota: " + displayQuota : quotaWarning),
    SpreadsheetApp.getUi().ButtonSet.YES_NO
  );
  if (confirm !== SpreadsheetApp.getUi().Button.YES) return;

  let sentCount = 0, skippedCount = 0, errorCount = 0, batchProcessed = 0;
  let timedOut = false, quotaStopped = false;
  let quotaBudget = mailAppQuotaUsable ? displayQuota : Infinity;
  const startTime = Date.now();

  for (let i = 1; i < data.length; i++) {
    if (selectedOnly && !selectedRows[i + 1]) continue;
    if (Date.now() - startTime > MAX_RUNTIME_MS) { timedOut = true; break; }

    try {
      const row = data[i];
      const recipient = String(row[recipientCol] || "").trim();
      const cc = String(row[ccCol] || "").trim();
      const emailSent = String(row[emailSentCol] || "").trim();
      const initialMessageId = String(row[initialMessageIdCol] || "").trim();
      const threadId = String(row[threadIdCol] || "").trim();

      if (!recipient) { skippedCount++; continue; }
      if (!isStatusSent(emailSent)) { skippedCount++; continue; }
      if (!initialMessageId) { skippedCount++; continue; }
      if (!threadId) { skippedCount++; continue; }

      if (type === "FOLLOW_UP_1") {
        if (isStatusSent(String(row[followUp1SentCol] || "").trim())) { skippedCount++; continue; }
      }
      if (type === "FOLLOW_UP_2") {
        const f1 = String(row[followUp1SentCol] || "").trim();
        const f2 = String(row[followUp2SentCol] || "").trim();
        if (!isStatusSent(f1)) { skippedCount++; continue; }
        if (isStatusSent(f2)) { skippedCount++; continue; }
      }

      const recipientCost = countMessageRecipients_(recipient, cc);
      if (recipientCost < 1) { errorCount++; continue; }
      if (mailAppQuotaUsable) {
        const liveQuota = getRemainingQuota_();
        if (liveQuota >= 0) quotaBudget = Math.min(quotaBudget, liveQuota);
      }
      if (recipientCost > quotaBudget) { quotaStopped = true; break; }

      let replyToMessageId;
      if (type === "FOLLOW_UP_1") {
        replyToMessageId = initialMessageId;
      } else {
        replyToMessageId = String(row[followUp1MessageIdCol] || "").trim();
        if (!replyToMessageId) { skippedCount++; continue; }
      }

      const replyMessage = sendWithRetry_(function () {
        return Gmail.Users.Messages.get("me", replyToMessageId, {
          format: "metadata",
          metadataHeaders: ["Message-ID", "References", "Subject"]
        });
      }, "Metadata fetch for " + replyToMessageId);

      const messageIdHeader = getHeader(replyMessage, "Message-ID");
      const referencesHeader = getHeader(replyMessage, "References");
      if (!messageIdHeader) throw new Error("No Message-ID for Gmail message: " + replyToMessageId);

      const htmlBody = fillTemplate(draft.htmlBody, row, headers);
      const plainBody = htmlToPlainText(htmlBody);

      const originalSubject = sendWithRetry_(function () {
        return getOriginalSubject(initialMessageId);
      }, "Subject fetch for " + initialMessageId);
      const replySubject = makeReplySubject(originalSubject);

      let references = referencesHeader || "";
      if (!references.includes(messageIdHeader)) {
        references = references ? references + " " + messageIdHeader : messageIdHeader;
      }

      const sent = sendWithRetry_(function () {
        return sendGmailApiMessage({
          to: recipient, cc: cc, subject: replySubject,
          htmlBody: htmlBody, plainBody: plainBody,
          attachments: draft.attachments || [],
          threadId: threadId, inReplyTo: messageIdHeader, references: references
        });
      }, label + " to " + recipient);

      const now = new Date();
      if (type === "FOLLOW_UP_1") {
        sheet.getRange(i + 1, followUp1SentCol + 1)
          .setValue(getStatusDisplayValue(headers[followUp1SentCol] || FOLLOW_UP_1_SENT_COL));
        sheet.getRange(i + 1, followUp1DateCol + 1).setValue(now);
        sheet.getRange(i + 1, followUp1MessageIdCol + 1).setValue(sent.id);
      }
      if (type === "FOLLOW_UP_2") {
        sheet.getRange(i + 1, followUp2SentCol + 1)
          .setValue(getStatusDisplayValue(headers[followUp2SentCol] || FOLLOW_UP_2_SENT_COL));
        sheet.getRange(i + 1, followUp2DateCol + 1).setValue(now);
        sheet.getRange(i + 1, followUp2MessageIdCol + 1).setValue(sent.id);
      }

      sentCount++; batchProcessed++;
      if (quotaBudget !== Infinity) quotaBudget -= recipientCost;
      if (batchProcessed >= batchSize) break;
      Utilities.sleep(SEND_DELAY_MS);

    } catch (error) {
      errorCount++;
      Logger.log("FOLLOW-UP ERROR - ROW " + (i + 1) + ": " + error.message);
      if (isDailySendingLimitError_(error)) { quotaStopped = true; break; }
    }
  }

  const dateCol = type === "FOLLOW_UP_1" ? followUp1DateCol : followUp2DateCol;
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, dateCol + 1, sheet.getLastRow() - 1, 1)
      .setNumberFormat("dd/MM/yyyy hh:mm:ss AM/PM");
  }

  let msg =
    label + " Batch Completed (" + batchSize + " max)\n\n" +
    "Sent: " + sentCount + "\nSkipped: " + skippedCount + "\nErrors: " + errorCount;
  if (quotaWarning) msg += "\n\n" + quotaWarning;
  if (timedOut) msg += "\n\n⏸ Stopped before the Apps Script runtime limit. Run the same menu item again to continue.";
  if (quotaStopped) msg += "\n\n⛔ Sending stopped because the available recipient quota was insufficient or Gmail rejected further sending.";
  if (sentCount === 0 && errorCount > 0 && !quotaStopped) {
    msg += "\n\n💡 Every eligible row had an invalid Recipient/CC email. Run 'diagnoseRecipient' from the editor.";
  }
  const qAfter = getRemainingQuota_();
  msg += "\n\nRemaining Apps Script recipient quota (indicator): " + (qAfter < 0 ? "unknown" : qAfter);
  SpreadsheetApp.getUi().alert(msg);
}

/************************************************************
 * ============== ADVANCED GMAIL API SEND ==================
 ************************************************************/
function sendGmailApiMessage(options) {
  const to = sanitizeHeader(options.to);
  const cc = sanitizeHeader(options.cc || "");
  const subject = sanitizeHeader(options.subject);
  const htmlBody = options.htmlBody || "";
  const plainBody = options.plainBody || htmlToPlainText(htmlBody);
  const attachments = options.attachments || [];

  const mixedBoundary = "mixed_" + Utilities.getUuid();
  const alternativeBoundary = "alternative_" + Utilities.getUuid();

  let raw = "";
  raw += "To: " + to + "\r\n";
  if (cc) raw += "Cc: " + cc + "\r\n";
  raw += "Subject: " + encodeMimeHeader(subject) + "\r\n";
  if (options.inReplyTo) raw += "In-Reply-To: " + options.inReplyTo + "\r\n";
  if (options.references) raw += "References: " + options.references + "\r\n";
  raw += "MIME-Version: 1.0\r\n";

  if (attachments.length > 0) {
    raw += 'Content-Type: multipart/mixed; boundary="' + mixedBoundary + '"\r\n\r\n';
    raw += "--" + mixedBoundary + "\r\n";
    raw += 'Content-Type: multipart/alternative; boundary="' + alternativeBoundary + '"\r\n\r\n';
    raw += "--" + alternativeBoundary + "\r\n";
    raw += "Content-Type: text/plain; charset=UTF-8\r\n";
    raw += "Content-Transfer-Encoding: base64\r\n\r\n";
    raw += encodeBase64Text(plainBody) + "\r\n";
    raw += "--" + alternativeBoundary + "\r\n";
    raw += "Content-Type: text/html; charset=UTF-8\r\n";
    raw += "Content-Transfer-Encoding: base64\r\n\r\n";
    raw += encodeBase64Text(htmlBody) + "\r\n";
    raw += "--" + alternativeBoundary + "--\r\n";
    attachments.forEach(function(blob) {
      const filename = blob.getName();
      const contentType = blob.getContentType() || "application/octet-stream";
      const base64 = Utilities.base64Encode(blob.getBytes());
      raw += "--" + mixedBoundary + "\r\n";
      raw += "Content-Type: " + contentType + '; name="' + sanitizeHeader(filename) + '"\r\n';
      raw += "Content-Transfer-Encoding: base64\r\n";
      raw += 'Content-Disposition: attachment; filename="' + sanitizeHeader(filename) + '"\r\n\r\n';
      raw += wrapBase64(base64) + "\r\n";
    });
    raw += "--" + mixedBoundary + "--\r\n";
  } else {
    raw += 'Content-Type: multipart/alternative; boundary="' + alternativeBoundary + '"\r\n\r\n';
    raw += "--" + alternativeBoundary + "\r\n";
    raw += "Content-Type: text/plain; charset=UTF-8\r\n";
    raw += "Content-Transfer-Encoding: base64\r\n\r\n";
    raw += encodeBase64Text(plainBody) + "\r\n";
    raw += "--" + alternativeBoundary + "\r\n";
    raw += "Content-Type: text/html; charset=UTF-8\r\n";
    raw += "Content-Transfer-Encoding: base64\r\n\r\n";
    raw += encodeBase64Text(htmlBody) + "\r\n";
    raw += "--" + alternativeBoundary + "--\r\n";
  }

  const encoded = Utilities.base64EncodeWebSafe(raw).replace(/=+$/, "");
  const resource = { raw: encoded };
  if (options.threadId) resource.threadId = options.threadId;
  return Gmail.Users.Messages.send(resource, "me");
}

/************************************************************
 * ================= DRAFT / TEMPLATE / HELPERS ============
 ************************************************************/
function getDraftBySubject(subject) {
  const drafts = GmailApp.getDrafts();
  for (let i = 0; i < drafts.length; i++) {
    const m = drafts[i].getMessage();
    if (m.getSubject().trim().toLowerCase() === subject.trim().toLowerCase()) {
      return {
        subject: m.getSubject(),
        htmlBody: m.getBody(),
        plainBody: m.getPlainBody(),
        attachments: m.getAttachments({ includeInlineImages: false, includeAttachments: true })
      };
    }
  }
  return null;
}

function fillTemplate(template, row, headers) {
  let output = template || "";
  headers.forEach(function(header, index) {
    const value = row[index] === null || row[index] === undefined ? "" : row[index];
    const regex = new RegExp("{{\\s*" + escapeRegExp(header) + "\\s*}}", "gi");
    output = output.replace(regex, String(value));
  });
  return output;
}

function htmlToPlainText(html) {
  let text = String(html || "");
  text = text.replace(/<br\s*\/?>/gi, "\n");
  text = text.replace(/<\/p>/gi, "\n\n");
  text = text.replace(/<\/div>/gi, "\n");
  text = text.replace(/<\/li>/gi, "\n");
  text = text.replace(/<style[\s\S]*?<\/style>/gi, "");
  text = text.replace(/<script[\s\S]*?<\/script>/gi, "");
  text = text.replace(/<[^>]+>/g, "");
  text = text.replace(/&nbsp;/gi, " ");
  text = text.replace(/&amp;/gi, "&");
  text = text.replace(/&lt;/gi, "<");
  text = text.replace(/&gt;/gi, ">");
  text = text.replace(/&quot;/gi, "\"");
  text = text.replace(/&#39;/gi, "'");
  text = text.replace(/[ \t]+\n/g, "\n");
  text = text.replace(/\n{3,}/g, "\n\n");
  return text.trim();
}

function encodeBase64Text(text) {
  const bytes = Utilities.newBlob(String(text || ""), "text/plain", "body.txt").getBytes();
  return wrapBase64(Utilities.base64Encode(bytes));
}

function encodeMimeHeader(text) {
  const value = String(text || "");
  if (/^[\x00-\x7F]*$/.test(value)) return value;
  const bytes = Utilities.newBlob(value, "text/plain", "header.txt").getBytes();
  return "=?UTF-8?B?" + Utilities.base64Encode(bytes) + "?=";
}

function getHeader(message, headerName) {
  if (!message || !message.payload || !message.payload.headers) return "";
  const headers = message.payload.headers;
  for (let i = 0; i < headers.length; i++) {
    if (headers[i].name.toLowerCase() === headerName.toLowerCase()) return headers[i].value;
  }
  return "";
}

function getOriginalSubject(messageId) {
  const m = Gmail.Users.Messages.get("me", messageId, {
    format: "metadata", metadataHeaders: ["Subject"]
  });
  return getHeader(m, "Subject");
}

function makeReplySubject(subject) {
  if (!subject) return "Re:";
  const s = subject.trim();
  return /^re:/i.test(s) ? s : "Re: " + s;
}

function sanitizeHeader(value) { return String(value || "").replace(/[\r\n]/g, ""); }

function wrapBase64(base64) {
  let out = "";
  for (let i = 0; i < base64.length; i += 76) out += base64.substring(i, i + 76) + "\r\n";
  return out.trim();
}

function escapeRegExp(string) {
  return String(string).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/************************************************************
 * ================= BATCH HELPERS =========================
 ************************************************************/
function getSelectedDataRows(sheet) {
  const selectedRows = {};
  const rangeList = sheet.getActiveRangeList();
  const ranges = rangeList ? rangeList.getRanges() : [sheet.getActiveRange()];
  ranges.forEach(function(range) {
    const firstRow = Math.max(2, range.getRow());
    const lastRow = range.getLastRow();
    for (let row = firstRow; row <= lastRow; row++) selectedRows[row] = true;
  });
  return selectedRows;
}

function normalizeBatchSize(batchSize) {
  const size = Number(batchSize);
  return Number.isInteger(size) && size > 0 ? size : 200;
}

function createFollowUpDropdown() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const followUpCol = headers.indexOf(FOLLOW_UP_COL);
  if (followUpCol === -1) { SpreadsheetApp.getUi().alert("Follow Up column not found."); return; }
  const rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(["No Follow-up", "Follow-up 1", "Follow-up 2", "Completed"], true)
    .setAllowInvalid(false).build();
  sheet.getRange(2, followUpCol + 1, Math.max(sheet.getMaxRows() - 1, 1), 1).setDataValidation(rule);
  SpreadsheetApp.getUi().alert("Follow-up dropdown created.");
}

function normalizeDuplicateValue(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function hasAlreadyContacted(data, currentIndex, recipientCol, companyCol, emailSentCol) {
  const currentRow = data[currentIndex];
  const recipient = normalizeDuplicateValue(currentRow[recipientCol]);
  const company = companyCol === -1 ? "" : normalizeDuplicateValue(currentRow[companyCol]);
  if (!recipient && !company) return false;
  for (let index = 1; index < data.length; index++) {
    if (index === currentIndex || !isStatusSent(data[index][emailSentCol])) continue;
    const prevR = normalizeDuplicateValue(data[index][recipientCol]);
    const prevC = companyCol === -1 ? "" : normalizeDuplicateValue(data[index][companyCol]);
    if ((recipient && recipient === prevR) || (company && company === prevC)) return true;
  }
  return false;
}

/************************************************************
 * =========================================================
 *  MAIL_NOT_FOUND COLOUR COUNTER  (NEW)
 * =========================================================
 ************************************************************/
/**
 * Classify a Google Sheets background hex string.
 * Returns "red", "white", or "other".
 *   • White: all channels ≥ 248 and within 8 of each other.
 *   • Red:   R ≥ 180, R−G ≥ 25, R−B ≥ 25.
 * This catches #ff0000, #f4cccc, #ffc7ce, #e06666, etc.,
 * but rejects grey, pale pink like #fce8e6, and other hues.
 */
function classifyBackgroundColor_(hex) {
  if (!hex) return "other";
  const m = String(hex).trim().match(/^#([0-9a-f]{6})$/i);
  if (!m) return "other";
  const num = parseInt(m[1], 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;

  if (r >= 248 && g >= 248 && b >= 248 &&
      Math.abs(r - g) < 8 && Math.abs(r - b) < 8 && Math.abs(g - b) < 8) {
    return "white";
  }
  if (r >= 180 && (r - g) >= 25 && (r - b) >= 25) {
    return "red";
  }
  return "other";
}

/**
 * Count company rows in the Mail_not_found sheet by background
 * colour of the company-name cell. Empty name cells are skipped.
 * Returns { redCount, whiteCount, totalRows, found, sheetName }.
 */
function countMailNotFoundCompanies_() {
  const result = {
    found: false,
    sheetName: MAIL_NOT_FOUND_SHEET_NAME,
    redCount: 0,
    whiteCount: 0,
    otherCount: 0,
    totalRows: 0
  };

  let ss;
  try { ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID); }
  catch (e) { return result; }

  const sheet = ss.getSheetByName(MAIL_NOT_FOUND_SHEET_NAME);
  if (!sheet) return result;
  result.found = true;

  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return result;

  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  let companyCol = findColumn_(headers, "", ["company", "company name", "organisation", "organization", "name"]);
  if (companyCol < 0) companyCol = 0;

  const range = sheet.getRange(2, companyCol + 1, lastRow - 1, 1);
  const values = range.getValues();
  const backgrounds = range.getBackgrounds();

  for (let i = 0; i < values.length; i++) {
    const name = String(values[i][0] || "").trim();
    if (!name) continue;
    result.totalRows++;
    const cls = classifyBackgroundColor_(backgrounds[i][0]);
    if (cls === "red")        result.redCount++;
    else if (cls === "white") result.whiteCount++;
    else                       result.otherCount++;
  }
  return result;
}

/************************************************************
 * =========================================================
 *                CSR DASHBOARD CODE
 * =========================================================
 ************************************************************/
function refreshCsrDashboard() {
  const ss         = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  const source     = getSheetByGid_(ss, CONFIG.SOURCE_GID);
  const dashboard  = getSheetByGid_(ss, CONFIG.DASHBOARD_GID);

  if (!source)    throw new Error("Source tab not found (GID " + CONFIG.SOURCE_GID + ").");
  if (!dashboard) throw new Error("Dashboard tab not found (GID " + CONFIG.DASHBOARD_GID + ").");

  fillSerialNumbersCore_(source);

  const data = source.getDataRange().getValues();
  if (data.length < 2) {
    clearSheet_(dashboard);
    cell_(dashboard, 1, 1).setValue("No data in source tab.");
    return;
  }

  const headers = data[0].map(h => String(h).trim());
  const rows    = data.slice(1).filter(r => r.join("").trim() !== "");

  const col = {
    company:   findColumn_(headers, COLUMN_NAMES.COMPANY,   ["company", "company name", "organisation", "organization", "name"]),
    emailSent: findColumn_(headers, COLUMN_NAMES.EMAILS,    ["email sent", "emails sent", "sent", "email status"]),
    fu1Sent:   findColumn_(headers, COLUMN_NAMES.FOLLOWUP1, ["follow-up 1 sent", "follow up 1", "fu1"]),
    fu2Sent:   findColumn_(headers, COLUMN_NAMES.FOLLOWUP2, ["follow-up 2 sent", "follow up 2", "fu2"]),
    emailDate: findColumn_(headers, COLUMN_NAMES.EMAIL_DATE,["email sent date & time", "email status date & time"]),
    fu1Date:   findColumn_(headers, COLUMN_NAMES.FU1_DATE,  ["follow up 1 date & time", "follow up 1 status date & time"]),
    fu2Date:   findColumn_(headers, COLUMN_NAMES.FU2_DATE,  ["follow up 2 date & time", "follow up 2 status date & time"])
  };

  const totalEntries     = rows.length;
  const uniqueCompanies  = countUnique_(rows, col.company);
  const duplicateEntries = totalEntries - uniqueCompanies;
  const emailsSent = countSent_(rows, col.emailSent);
  const fu1Sent    = countSent_(rows, col.fu1Sent);
  const fu2Sent    = countSent_(rows, col.fu2Sent);

  const repeated3Plus = computeCompaniesRepeated3Plus_(rows, col.company);

  const dailyStats = buildDailyStats_(
    rows,
    col.emailDate, col.fu1Date, col.fu2Date,
    col.emailSent, col.fu1Sent, col.fu2Sent
  );
  const last7Days  = sumLast7Days_(dailyStats);
  const teamPerf   = computeTeamPerformance_(source);

  const fu1BySchedule = buildFu1CompletionBySchedule_(
    rows, col.emailDate, col.emailSent, col.fu1Sent
  );
  const after15Days = computeAfter15DaysTracker_(dailyStats, fu1BySchedule);
  const remainingEmails = countRemainingEmails_(rows);
  const estimatedCompletion = computeEstimatedCompletion_(
    dailyStats, totalEntries, emailsSent, remainingEmails
  );

  /* NEW: colour-coded counts from Mail_not_found */
  const mailNotFound = countMailNotFoundCompanies_();

  clearSheet_(dashboard);

  const ctx = {
    sheet: dashboard, row: 1,
    totalEntries, uniqueCompanies, duplicateEntries,
    emailsSent, fu1Sent, fu2Sent,
    dailyStats, last7Days, teamPerf,
    after15Days, estimatedCompletion,
    repeated3Plus, fu1BySchedule,
    mailNotFound
  };

  drawHeader_(ctx);
  drawKeyMetrics_(ctx);
  drawMailNotFoundStatus_(ctx);       /* NEW */
  drawOutreachStatus_(ctx);
  drawProgressStrip_(ctx);
  drawEstimatedCompletion_(ctx);
  drawLast7Days_(ctx);
  drawDailyActivity_(ctx);
  drawTeamPerformance_(ctx);
  drawAfter15DaysTracker_(ctx);
  drawFollowUpSchedule_(ctx);

  dashboard.setFrozenRows(3);
  ss.toast("Dashboard refreshed.", "CSR Dashboard", 5);
}

/************************************************************
 * EMAIL RECOVERY STATUS — two boxes for Mail_not_found
 ************************************************************/
function drawMailNotFoundStatus_(ctx) {
  const s   = ctx.sheet;
  const mnf = ctx.mailNotFound || {
    found: false, redCount: 0, whiteCount: 0, otherCount: 0, totalRows: 0
  };

  drawSectionTitle_(s, ctx.row,
    "EMAIL RECOVERY STATUS  •  " + MAIL_NOT_FOUND_SHEET_NAME +
    (mnf.found ? "  ·  " + mnf.totalRows + " company row(s)" : "  ·  sheet not found"));
  ctx.row++;

  if (!mnf.found) {
    setRow(s, ctx.row, 34);
    mergeRow_(s, ctx.row,
      "Sheet \"" + MAIL_NOT_FOUND_SHEET_NAME + "\" not found — counts unavailable.")
      .setBackground(COLOR.orangeLight).setFontColor(COLOR.orange)
      .setFontStyle("italic").setFontSize(10)
      .setHorizontalAlignment("center").setVerticalAlignment("middle")
      .setBorder(true, true, true, true, false, false,
                 COLOR.border, SpreadsheetApp.BorderStyle.SOLID);
    ctx.row++;
    setRow(s, ctx.row, 14); ctx.row++;
    return;
  }

  drawMetricCards_(s, ctx.row, [
    {
      label: "NEW EMAILS FOUND BUT INVALID (RED)",
      value: mnf.redCount,
      color: COLOR.red,
      bg:    mnf.redCount > 0 ? COLOR.redLight : COLOR.greenLight
    },
    {
      label: "NEW EMAIL IDs NOT FOUND (WHITE)",
      value: mnf.whiteCount,
      color: COLOR.grey,
      bg:    COLOR.greyLight
    }
  ], [3, 3]);
  ctx.row += 2;

  /* Sub-note explaining the rule */
  setRow(s, ctx.row, 22);
  mergeRow_(s, ctx.row,
    "Counts are by background colour of the company-name cell in \"" +
    MAIL_NOT_FOUND_SHEET_NAME + "\". Updates automatically when that sheet is edited.")
    .setBackground(COLOR.greyLight).setFontColor(COLOR.grey)
    .setFontStyle("italic").setFontSize(9)
    .setHorizontalAlignment("center").setVerticalAlignment("middle");
  ctx.row++;
  setRow(s, ctx.row, 14); ctx.row++;
}

/************************************************************
 * DAILY FOLLOW-UP 1 SCHEDULE  (K27)
 ************************************************************/
function computeFollowUpSchedule_(ctx) {
  const tz = Session.getScriptTimeZone();
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = Utilities.formatDate(today, tz, "yyyy-MM-dd");

  const fu1BySchedule = ctx.fu1BySchedule || {};
  const est = ctx.estimatedCompletion || {};
  const dueMap = {};

  Object.keys(fu1BySchedule).forEach(function(sendKey) {
    const entry = fu1BySchedule[sendKey];
    const pending = Math.max(0, (entry.total || 0) - (entry.done || 0));
    if (pending <= 0) return;
    const parts = sendKey.split("-").map(Number);
    const sendDate = new Date(parts[0], parts[1] - 1, parts[2]);
    const dueDate = new Date(sendDate);
    dueDate.setDate(dueDate.getDate() + FOLLOWUP_SCHEDULE_LEAD_DAYS);
    const dueKey = Utilities.formatDate(dueDate, tz, "yyyy-MM-dd");
    if (dueKey < todayKey) return;
    dueMap[dueKey] = (dueMap[dueKey] || 0) + pending;
  });

  const avgRate = est.avgRate || 0;
  const remaining = est.remaining || 0;
  if (remaining > 0 && avgRate > 0) {
    let toSend = remaining;
    const cursor = new Date(today);
    cursor.setDate(cursor.getDate() + 1);
    let iter = 0;
    const MAX_ITER = 3650;
    while (toSend > 0 && iter < MAX_ITER) {
      iter++;
      if (cursor.getDay() === 0) { cursor.setDate(cursor.getDate() + 1); continue; }
      const cursorKey = Utilities.formatDate(cursor, tz, "yyyy-MM-dd");
      if (cursorKey === EST_COMPLETION_LEAVE_DATE_KEY) { cursor.setDate(cursor.getDate() + 1); continue; }
      const sendToday = Math.min(avgRate, toSend);
      const dueDate = new Date(cursor);
      dueDate.setDate(dueDate.getDate() + FOLLOWUP_SCHEDULE_LEAD_DAYS);
      const dueKey = Utilities.formatDate(dueDate, tz, "yyyy-MM-dd");
      dueMap[dueKey] = (dueMap[dueKey] || 0) + sendToday;
      toSend -= sendToday;
      cursor.setDate(cursor.getDate() + 1);
    }
  }

  const future = [];
  Object.keys(dueMap).sort().forEach(function(k) {
    const c = Math.ceil(dueMap[k]);
    if (c <= 0) return;
    if (k < todayKey) return;
    future.push({ key: k, label: scheduleDateLabel_(k), count: c });
  });

  const truncatedCount = Math.max(0, future.length - FOLLOWUP_SCHEDULE_MAX_ROWS);
  const rows = future.slice(0, FOLLOWUP_SCHEDULE_MAX_ROWS);
  const totalUpcoming = rows.reduce((s, d) => s + d.count, 0);
  return { rows: rows, truncatedCount: truncatedCount, totalUpcoming: totalUpcoming };
}

function scheduleDateLabel_(key) {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const tz = Session.getScriptTimeZone();
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);
  const dayName = Utilities.formatDate(date, tz, "EEE");
  const dateStr = Utilities.formatDate(date, tz, "dd MMM yyyy");
  if (date.getTime() === today.getTime())    return "TODAY  •  " + dayName + ", " + dateStr;
  if (date.getTime() === tomorrow.getTime()) return "TOMORROW  •  " + dayName + ", " + dateStr;
  return dayName + ", " + dateStr;
}

function drawFollowUpSchedule_(ctx) {
  const s        = ctx.sheet;
  const startCol = FU_TRACKER_START_COL;
  const endCol   = startCol + 1;
  const result   = computeFollowUpSchedule_(ctx);
  let   r        = FOLLOWUP_SCHEDULE_START_ROW;

  s.setColumnWidth(startCol, 260);
  s.setColumnWidth(endCol,   120);

  s.setRowHeight(r, 32);
  s.getRange(r, startCol, 1, 2).merge()
    .setValue("DAILY FOLLOW-UP 1 SCHEDULE  •  FROM TODAY")
    .setBackground(COLOR.blueDark).setFontColor(COLOR.white)
    .setFontWeight("bold").setFontSize(11)
    .setHorizontalAlignment("center").setVerticalAlignment("middle")
    .setBorder(true, true, true, true, false, false,
               COLOR.blueDark, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  r++;

  s.setRowHeight(r, 24);
  s.getRange(r, startCol, 1, 2).setValues([["Date", "Follow-ups Due"]])
    .setBackground(COLOR.blue).setFontColor(COLOR.white)
    .setFontWeight("bold").setFontSize(10)
    .setHorizontalAlignment("center").setVerticalAlignment("middle")
    .setBorder(true, true, true, true, false, false,
               COLOR.blue, SpreadsheetApp.BorderStyle.SOLID);
  r++;

  if (result.rows.length === 0) {
    s.setRowHeight(r, 30);
    s.getRange(r, startCol, 1, 2).merge()
      .setValue("No upcoming follow-ups scheduled.")
      .setBackground(COLOR.greenLight).setFontColor(COLOR.green)
      .setFontStyle("italic").setFontSize(10)
      .setHorizontalAlignment("center").setVerticalAlignment("middle")
      .setBorder(true, true, true, true, false, false,
                 COLOR.border, SpreadsheetApp.BorderStyle.SOLID);
    return;
  }

  result.rows.forEach(function(day, i) {
    const bg = i % 2 === 0 ? COLOR.white : COLOR.rowAlt;
    const isToday    = day.label.indexOf("TODAY") === 0;
    const isTomorrow = day.label.indexOf("TOMORROW") === 0;
    s.setRowHeight(r, 22);
    s.getRange(r, startCol).setValue(day.label)
      .setBackground(bg).setNumberFormat("@")
      .setFontColor(isToday ? COLOR.blue : (isTomorrow ? COLOR.green : COLOR.grey))
      .setFontWeight(isToday || isTomorrow ? "bold" : "normal").setFontSize(10)
      .setHorizontalAlignment("left").setVerticalAlignment("middle")
      .setBorder(true, true, true, true, false, false,
                 COLOR.border, SpreadsheetApp.BorderStyle.SOLID);
    s.getRange(r, endCol).setValue(day.count).setNumberFormat("0")
      .setBackground(bg).setFontColor(COLOR.blue)
      .setFontWeight("bold").setFontSize(11)
      .setHorizontalAlignment("center").setVerticalAlignment("middle")
      .setBorder(true, true, true, true, false, false,
                 COLOR.border, SpreadsheetApp.BorderStyle.SOLID);
    r++;
  });

  if (result.truncatedCount > 0) {
    s.setRowHeight(r, 22);
    s.getRange(r, startCol, 1, 2).merge()
      .setValue("… " + result.truncatedCount + " more day(s) beyond this list")
      .setBackground(COLOR.greyLight).setFontColor(COLOR.grey)
      .setFontStyle("italic").setFontSize(9)
      .setHorizontalAlignment("center").setVerticalAlignment("middle")
      .setBorder(true, true, true, true, false, false,
                 COLOR.border, SpreadsheetApp.BorderStyle.SOLID);
    r++;
  }

  s.setRowHeight(r, 26);
  s.getRange(r, startCol).setValue("TOTAL UPCOMING")
    .setBackground(COLOR.blueLight).setFontColor(COLOR.blueDark)
    .setFontWeight("bold").setFontSize(11)
    .setHorizontalAlignment("left").setVerticalAlignment("middle")
    .setBorder(true, true, true, true, false, false,
               COLOR.blue, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  s.getRange(r, endCol).setValue(result.totalUpcoming).setNumberFormat("0")
    .setBackground(COLOR.blueLight).setFontColor(COLOR.blueDark)
    .setFontWeight("bold").setFontSize(12)
    .setHorizontalAlignment("center").setVerticalAlignment("middle")
    .setBorder(true, true, true, true, false, false,
               COLOR.blue, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  r++;
  r++;

  s.setRowHeight(r, 26);
  s.getRange(r, startCol, 1, 2).merge()
    .setValue("Rule: FU1 due 15 days after each email send. Projected using current avg rate.")
    .setBackground(COLOR.greyLight).setFontColor(COLOR.grey)
    .setFontStyle("italic").setFontSize(8)
    .setHorizontalAlignment("center").setVerticalAlignment("middle")
    .setBorder(true, true, true, true, false, false,
               COLOR.border, SpreadsheetApp.BorderStyle.SOLID);
}

/************************************************************
 * COMPANIES REPEATED 3+ TIMES  (helper + menu)
 ************************************************************/
function computeCompaniesRepeated3Plus_(rows, companyColIdx) {
  if (companyColIdx < 0 || !rows || !rows.length) return [];
  const counts = {}, display = {};
  rows.forEach(function(r) {
    const raw = String(r[companyColIdx] || "").trim();
    const key = raw.toLowerCase().replace(/\s+/g, " ");
    if (!key) return;
    counts[key]  = (counts[key] || 0) + 1;
    if (!display[key]) display[key] = raw;
  });
  return Object.keys(counts)
    .filter(function(k) { return counts[k] >= 3; })
    .map(function(k) { return { company: display[k], count: counts[k] }; })
    .sort(function(a, b) {
      if (b.count !== a.count) return b.count - a.count;
      return a.company.localeCompare(b.company);
    });
}

function listCompaniesRepeated3Plus() {
  const ss     = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  const source = getSheetByGid_(ss, CONFIG.SOURCE_GID);
  if (!source) { SpreadsheetApp.getUi().alert("Source tab (GID " + CONFIG.SOURCE_GID + ") not found."); return; }

  const data = source.getDataRange().getValues();
  if (data.length < 2) { SpreadsheetApp.getUi().alert("Source tab has no data rows."); return; }

  const headers = data[0].map(function(h) { return String(h).trim(); });
  const rows    = data.slice(1).filter(function(r) { return r.join("").trim() !== ""; });
  const companyCol = findColumn_(headers, COLUMN_NAMES.COMPANY, ["company", "company name", "organisation", "organization", "name"]);
  if (companyCol < 0) { SpreadsheetApp.getUi().alert("No company/name column found."); return; }

  const repeated = computeCompaniesRepeated3Plus_(rows, companyCol);
  if (!repeated.length) {
    SpreadsheetApp.getUi().alert("No company is repeated 3 or more times.");
    return;
  }
  const lines = repeated.map(function(r, i) { return (i + 1) + ". " + r.company + "  →  " + r.count + " times"; });
  const report = "Companies repeated 3+ times:  " + repeated.length + "\n\n" + lines.join("\n");
  Logger.log(report);
  SpreadsheetApp.getUi().alert("Companies Repeated 3+ Times", report, SpreadsheetApp.getUi().ButtonSet.OK);
}

/************************************************************
 * ESTIMATED COMPLETION
 ************************************************************/
function computeEstimatedCompletion_(dailyStats, totalEntries, emailsSent, remainingEmails) {
  const tz = Session.getScriptTimeZone();
  const remaining =
    typeof remainingEmails === "number" && isFinite(remainingEmails)
      ? Math.max(0, Math.floor(remainingEmails))
      : Math.max(0, totalEntries - emailsSent);

  if (remaining === 0) {
    return { remaining: 0, avgRate: 0, workingDays: 0,
      estimatedDateLabel: "Done", subtitle: "No pending emails",
      note: "All initial emails have already been sent.", allDone: true };
  }

  const activeDays = [];
  dailyStats.forEach(function(d) {
    if (!d.emails || d.emails <= 0) return;
    const parts = d.key.split("-").map(Number);
    const date = new Date(parts[0], parts[1] - 1, parts[2]);
    if (date.getDay() === 0) return;
    if (d.key === EST_COMPLETION_LEAVE_DATE_KEY) return;
    activeDays.push(d);
  });

  activeDays.sort((a, b) => b.key.localeCompare(a.key));
  const recentActive = activeDays.slice(0, EST_COMPLETION_AVG_WINDOW_DAYS);

  let avgRate = 0;
  if (recentActive.length > 0) {
    const total = recentActive.reduce((sum, d) => sum + d.emails, 0);
    avgRate = total / recentActive.length;
  }
  if (avgRate <= 0) {
    return { remaining: remaining, avgRate: 0, workingDays: 0,
      estimatedDateLabel: "Not enough data", subtitle: "Awaiting sending history",
      note: "Send at least one day of emails so an average can be calculated.", noData: true };
  }

  const now = new Date();
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let accumulated = 0, workingDays = 0, iterations = 0;
  const MAX_ITER = 3650;
  while (accumulated < remaining && iterations < MAX_ITER) {
    cursor.setDate(cursor.getDate() + 1);
    iterations++;
    if (cursor.getDay() === 0) continue;
    const key = Utilities.formatDate(cursor, tz, "yyyy-MM-dd");
    if (key === EST_COMPLETION_LEAVE_DATE_KEY) continue;
    accumulated += avgRate;
    workingDays++;
  }

  return {
    remaining: remaining,
    avgRate: avgRate,
    workingDays: workingDays,
    estimatedDateLabel: Utilities.formatDate(cursor, tz, "EEE, dd MMM yyyy"),
    subtitle: "Based on " + recentActive.length + " recent active day(s) · " + Math.round(avgRate) + " emails/day",
    note: "~" + workingDays + " working day(s) from tomorrow. Skips Sundays and 21 Nov 2026 (leave)."
  };
}

function drawEstimatedCompletion_(ctx) {
  const s   = ctx.sheet;
  const est = ctx.estimatedCompletion;
  if (!est) return;

  drawSectionTitle_(s, ctx.row, "ESTIMATED COMPLETION  •  " + (est.subtitle || ""));
  ctx.row++;

  if (est.allDone) {
    setRow(s, ctx.row, 44);
    mergeRow_(s, ctx.row, "✅  All initial emails have been sent — nothing pending.")
      .setBackground(COLOR.greenLight).setFontColor(COLOR.green)
      .setFontWeight("bold").setFontSize(12)
      .setHorizontalAlignment("center").setVerticalAlignment("middle")
      .setBorder(true, true, true, true, false, false, COLOR.green, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
    ctx.row++; setRow(s, ctx.row, 14); ctx.row++;
    return;
  }
  if (est.noData) {
    setRow(s, ctx.row, 44);
    mergeRow_(s, ctx.row, "⏳  " + est.estimatedDateLabel + " — " + est.note)
      .setBackground(COLOR.orangeLight).setFontColor(COLOR.orange)
      .setFontWeight("bold").setFontSize(11)
      .setHorizontalAlignment("center").setVerticalAlignment("middle")
      .setBorder(true, true, true, true, false, false, COLOR.orange, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
    ctx.row++; setRow(s, ctx.row, 14); ctx.row++;
    return;
  }

  drawThreeCards_(s, ctx.row, [
    { label: "REMAINING EMAILS", value: est.remaining, color: COLOR.red, bg: COLOR.redLight },
    { label: "AVG / WORKING DAY", value: Math.round(est.avgRate), color: COLOR.orange, bg: COLOR.orangeLight },
    { label: "ESTIMATED COMPLETION", value: est.estimatedDateLabel, color: COLOR.green, bg: COLOR.greenLight, isText: true, fontSize: 18 }
  ]);
  ctx.row += 2;
  setRow(s, ctx.row, 22);
  mergeRow_(s, ctx.row, est.note)
    .setBackground(COLOR.greyLight).setFontColor(COLOR.grey)
    .setFontStyle("italic").setFontSize(9)
    .setHorizontalAlignment("center").setVerticalAlignment("middle");
  ctx.row++; setRow(s, ctx.row, 14); ctx.row++;
}

/************************************************************
 * HEADER / KEY METRICS / CARDS / OUTREACH / ACTIVITY
 ************************************************************/
function drawHeader_(ctx) {
  const s = ctx.sheet;
  setRow(s, ctx.row, 12);
  mergeRow_(s, ctx.row, "").setBackground(COLOR.blueDark);
  ctx.row++;
  setRow(s, ctx.row, 44);
  mergeRow_(s, ctx.row, "MAHESH FOUNDATION  •  CSR COMPANY DASHBOARD")
    .setBackground(COLOR.blue).setFontColor(COLOR.white).setFontSize(16)
    .setFontWeight("bold").setHorizontalAlignment("center").setVerticalAlignment("middle");
  ctx.row++;
  const now = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "EEE, dd MMM yyyy  •  HH:mm:ss");
  setRow(s, ctx.row, 24);
  mergeRow_(s, ctx.row, "Last refreshed:  " + now)
    .setBackground(COLOR.blueLight).setFontColor(COLOR.blueDark).setFontSize(10)
    .setFontStyle("italic").setHorizontalAlignment("center").setVerticalAlignment("middle");
  ctx.row++; setRow(s, ctx.row, 10); ctx.row++;
}

function drawKeyMetrics_(ctx) {
  const s = ctx.sheet;
  const repeated = ctx.repeated3Plus || [];
  drawSectionTitle_(s, ctx.row, "KEY METRICS"); ctx.row++;
  drawMetricCards_(s, ctx.row, [
    { label: "TOTAL ENTRIES", value: ctx.totalEntries, color: COLOR.blue, bg: COLOR.blueLight },
    { label: "UNIQUE COMPANIES", value: ctx.uniqueCompanies, color: COLOR.green, bg: COLOR.greenLight },
    { label: "DUPLICATES", value: ctx.duplicateEntries,
      color: ctx.duplicateEntries > 0 ? COLOR.red : COLOR.green,
      bg:    ctx.duplicateEntries > 0 ? COLOR.redLight : COLOR.greenLight },
    { label: "REPEATED 3+ TIMES", value: repeated.length,
      color: repeated.length > 0 ? COLOR.red : COLOR.green,
      bg:    repeated.length > 0 ? COLOR.redLight : COLOR.greenLight }
  ], [2, 2, 1, 1]);
  ctx.row += 2;
  setRow(s, ctx.row, 14); ctx.row++;
}

function drawMetricCards_(sheet, startRow, cards, spans) {
  const numberRow = startRow;
  const labelRow  = startRow + 1;
  setRow(sheet, numberRow, 48);
  setRow(sheet, labelRow, 26);
  let colA = COL_OFFSET;
  cards.forEach(function(card, i) {
    const span = spans[i] || 1;
    const isText = card.isText ||
      (typeof card.value === "string" && !/^-?\d+(\.\d+)?$/.test(card.value));
    const numFs = card.fontSize || (isText ? 16 : (span === 1 ? 26 : 30));
    const lblFs = span === 1 ? 8 : 10;
    sheet.getRange(numberRow, colA, 1, span).merge()
      .setValue(card.value).setNumberFormat(isText ? "@" : "0")
      .setBackground(card.bg).setFontColor(card.color)
      .setFontSize(numFs).setFontWeight("bold")
      .setHorizontalAlignment("center").setVerticalAlignment("bottom")
      .setBorder(true, true, true, true, false, false, COLOR.border, SpreadsheetApp.BorderStyle.SOLID);
    sheet.getRange(labelRow, colA, 1, span).merge()
      .setValue(card.label).setBackground(card.bg).setFontColor(card.color)
      .setFontSize(lblFs).setFontWeight("bold")
      .setHorizontalAlignment("center").setVerticalAlignment("top")
      .setBorder(true, true, true, true, false, false, COLOR.border, SpreadsheetApp.BorderStyle.SOLID);
    colA += span;
  });
}

function drawOutreachStatus_(ctx) {
  const s = ctx.sheet;
  drawSectionTitle_(s, ctx.row, "OUTREACH STATUS"); ctx.row++;
  drawTableHeader_(s, ctx.row, ["", "Activity", "Sent", "Of", "Pending", "% Complete"]); ctx.row++;
  [
    { label: "📧  Emails Sent",      sent: ctx.emailsSent, base: ctx.totalEntries, color: COLOR.blue   },
    { label: "🔁  Follow-up 1 Sent", sent: ctx.fu1Sent,    base: ctx.emailsSent,   color: COLOR.orange },
    { label: "🔁  Follow-up 2 Sent", sent: ctx.fu2Sent,    base: ctx.fu1Sent,      color: COLOR.green  }
  ].forEach((o, i) => {
    setRow(s, ctx.row, 30);
    const bg = i % 2 === 0 ? COLOR.white : COLOR.rowAlt;
    const pending = Math.max(0, o.base - o.sent);
    const pct = o.base > 0 ? Math.round((o.sent / o.base) * 100) : 0;
    fullRow_(s, ctx.row).setBackground(bg);
    cell_(s, ctx.row, 2).setValue(o.label).setNumberFormat("@").setFontWeight("bold").setFontColor(COLOR.grey)
      .setHorizontalAlignment("left").setVerticalAlignment("middle");
    cell_(s, ctx.row, 3).setValue(o.sent).setNumberFormat("0").setFontWeight("bold").setFontColor(o.color).setFontSize(13)
      .setHorizontalAlignment("center").setVerticalAlignment("middle");
    cell_(s, ctx.row, 4).setValue(o.base).setNumberFormat("0").setFontColor(COLOR.grey)
      .setHorizontalAlignment("center").setVerticalAlignment("middle");
    cell_(s, ctx.row, 5).setValue(pending).setNumberFormat("0")
      .setFontColor(pending === 0 ? COLOR.green : COLOR.grey)
      .setFontWeight(pending === 0 ? "bold" : "normal")
      .setHorizontalAlignment("center").setVerticalAlignment("middle");
    cell_(s, ctx.row, 6).setValue(pct / 100).setNumberFormat("0%").setFontWeight("bold").setFontColor(o.color)
      .setHorizontalAlignment("center").setVerticalAlignment("middle");
    borderRow_(s, ctx.row, COLOR.border);
    ctx.row++;
  });
  setRow(s, ctx.row, 14); ctx.row++;
}

function drawProgressStrip_(ctx) {
  const s = ctx.sheet;
  const total = ctx.totalEntries || 1;
  const pct = Math.round((ctx.emailsSent / total) * 100);
  setRow(s, ctx.row, 40);
  mergeRow_(s, ctx.row,
    "Overall outreach progress:  " + pct + "%   (" +
    ctx.emailsSent + " of " + ctx.totalEntries + " companies emailed)")
    .setBackground(COLOR.blueLight).setFontColor(COLOR.blueDark)
    .setFontWeight("bold").setFontSize(12)
    .setHorizontalAlignment("center").setVerticalAlignment("middle")
    .setBorder(true, true, true, true, false, false, COLOR.blue, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  ctx.row++; setRow(s, ctx.row, 14); ctx.row++;
}

function drawLast7Days_(ctx) {
  const s = ctx.sheet;
  const r = ctx.last7Days;
  drawSectionTitle_(s, ctx.row, "  LAST 7 DAYS  •  " + r.rangeLabel); ctx.row++;
  drawThreeCards_(s, ctx.row, [
    { label: "EMAILS SENT",      value: r.emails, color: COLOR.blue,   bg: COLOR.blueLight   },
    { label: "FOLLOW-UP 1 SENT", value: r.fu1,    color: COLOR.orange, bg: COLOR.orangeLight },
    { label: "FOLLOW-UP 2 SENT", value: r.fu2,    color: COLOR.green,  bg: COLOR.greenLight  }
  ]);
  ctx.row += 2; setRow(s, ctx.row, 14); ctx.row++;
}

function drawDailyActivity_(ctx) {
  const s = ctx.sheet;
  drawSectionTitle_(s, ctx.row, "DAILY ACTIVITY"); ctx.row++;
  drawTableHeader_(s, ctx.row, ["", "Date", "Emails Sent", "Follow-up 1", "Follow-up 2", "Total"]); ctx.row++;

  if (!ctx.dailyStats.length) {
    setRow(s, ctx.row, 30);
    cell_(s, ctx.row, 2).setValue("No activity recorded yet.")
      .setFontStyle("italic").setFontColor(COLOR.grey)
      .setHorizontalAlignment("left").setVerticalAlignment("middle");
    borderRow_(s, ctx.row, COLOR.border);
    ctx.row++; return;
  }
  let totalEmails = 0, totalFu1 = 0, totalFu2 = 0;
  ctx.dailyStats.forEach((d, i) => {
    setRow(s, ctx.row, 30);
    const bg = i % 2 === 0 ? COLOR.white : COLOR.rowAlt;
    totalEmails += d.emails; totalFu1 += d.fu1; totalFu2 += d.fu2;
    fullRow_(s, ctx.row).setBackground(bg);
    cell_(s, ctx.row, 2).setValue(d.label).setNumberFormat("@").setFontWeight("bold").setFontColor(COLOR.grey)
      .setHorizontalAlignment("left").setVerticalAlignment("middle");
    cell_(s, ctx.row, 3).setValue(d.emails).setNumberFormat("0").setFontColor(COLOR.blue)
      .setFontWeight("bold").setHorizontalAlignment("center").setVerticalAlignment("middle");
    cell_(s, ctx.row, 4).setValue(d.fu1).setNumberFormat("0").setFontColor(COLOR.orange)
      .setFontWeight("bold").setHorizontalAlignment("center").setVerticalAlignment("middle");
    cell_(s, ctx.row, 5).setValue(d.fu2).setNumberFormat("0").setFontColor(COLOR.green)
      .setFontWeight("bold").setHorizontalAlignment("center").setVerticalAlignment("middle");
    cell_(s, ctx.row, 6).setValue(d.total).setNumberFormat("0").setFontColor(COLOR.blueDark)
      .setFontWeight("bold").setFontSize(12).setHorizontalAlignment("center").setVerticalAlignment("middle");
    borderRow_(s, ctx.row, COLOR.border);
    ctx.row++;
  });
  setRow(s, ctx.row, 32);
  fullRow_(s, ctx.row).setBackground(COLOR.blueLight);
  cell_(s, ctx.row, 2).setValue("TOTAL").setFontWeight("bold").setFontColor(COLOR.blueDark).setFontSize(12)
    .setHorizontalAlignment("left").setVerticalAlignment("middle");
  cell_(s, ctx.row, 3).setValue(totalEmails).setNumberFormat("0").setFontWeight("bold").setFontColor(COLOR.blue)
    .setHorizontalAlignment("center").setVerticalAlignment("middle");
  cell_(s, ctx.row, 4).setValue(totalFu1).setNumberFormat("0").setFontWeight("bold").setFontColor(COLOR.orange)
    .setHorizontalAlignment("center").setVerticalAlignment("middle");
  cell_(s, ctx.row, 5).setValue(totalFu2).setNumberFormat("0").setFontWeight("bold").setFontColor(COLOR.green)
    .setHorizontalAlignment("center").setVerticalAlignment("middle");
  cell_(s, ctx.row, 6).setValue(totalEmails + totalFu1 + totalFu2).setNumberFormat("0")
    .setFontWeight("bold").setFontColor(COLOR.blueDark).setFontSize(13)
    .setHorizontalAlignment("center").setVerticalAlignment("middle");
  fullRow_(s, ctx.row).setBorder(true, true, true, true, false, false, COLOR.blue, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  ctx.row++;
}

/************************************************************
 * TEAM PERFORMANCE
 ************************************************************/
const TEAM_NAME_REGEX = /(^|[^a-z])(siddhant|raju)(?![a-z])/i;

function detectPerson_(cellValue) {
  if (cellValue === null || cellValue === undefined) return null;
  const s = String(cellValue).toLowerCase();
  if (!s) return null;
  const m = s.match(TEAM_NAME_REGEX);
  if (!m) return null;
  return m[2] === "siddhant" ? "Siddhant" : "Raju";
}

function computeTeamPerformance_(source) {
  const stats = {
    Siddhant: { emails: 0, followups: 0 },
    Raju:     { emails: 0, followups: 0 }
  };
  const lastRow = source.getLastRow();
  const lastCol = source.getLastColumn();
  if (lastRow < 2 || lastCol < 1) {
    stats.emailCol = -1; stats.fuCol = -1;
    stats.detection = "Source tab has no data rows.";
    return stats;
  }
  const all = source.getRange(2, 1, lastRow - 1, lastCol).getValues();
  const colHits = [];
  for (let c = 0; c < lastCol; c++) {
    let s = 0, r = 0;
    for (let i = 0; i < all.length; i++) {
      const person = detectPerson_(all[i][c]);
      if (person === "Siddhant") s++;
      else if (person === "Raju") r++;
    }
    if (s + r > 0) colHits.push({ col: c, siddhant: s, raju: r, total: s + r });
  }
  if (colHits.length === 0) {
    stats.emailCol = -1; stats.fuCol = -1;
    stats.detection = "No cells containing 'Siddhant' or 'Raju' found in any column.";
    return stats;
  }
  colHits.sort((a, b) => b.total - a.total);
  let emailCol = -1, fuCol = -1;
  const qHit = colHits.find(h => h.col === TEAM_PERF_EMAIL_COL_IDX);
  const rHit = colHits.find(h => h.col === TEAM_PERF_FU_COL_IDX);
  if (qHit) emailCol = qHit.col;
  if (rHit) fuCol = rHit.col;
  for (const h of colHits) {
    if (emailCol === -1) { emailCol = h.col; continue; }
    if (fuCol === -1 && h.col !== emailCol) { fuCol = h.col; break; }
  }
  if (fuCol === -1) fuCol = emailCol;
  for (let i = 0; i < all.length; i++) {
    const ePerson = detectPerson_(all[i][emailCol]);
    const fPerson = detectPerson_(all[i][fuCol]);
    if (ePerson === "Siddhant") stats.Siddhant.emails++;
    else if (ePerson === "Raju") stats.Raju.emails++;
    if (fPerson === "Siddhant") stats.Siddhant.followups++;
    else if (fPerson === "Raju") stats.Raju.followups++;
  }
  const colLetter = n => {
    if (n < 0) return "—";
    let s = ""; n = n + 1;
    while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
    return s;
  };
  stats.emailCol = emailCol;
  stats.fuCol = fuCol;
  stats.detection = "Emails from column " + colLetter(emailCol) +
                    " · Follow-ups from column " + colLetter(fuCol) +
                    " (" + colHits.length + " column(s) matched)";
  return stats;
}

function drawTeamPerformance_(ctx) {
  const s = ctx.sheet;
  const stats = ctx.teamPerf || {
    Siddhant: { emails: 0, followups: 0 },
    Raju:     { emails: 0, followups: 0 }
  };
  const grandTotal =
    stats.Siddhant.emails + stats.Siddhant.followups +
    stats.Raju.emails     + stats.Raju.followups;
  const detectionLine = stats.detection ? "  ·  " + stats.detection : "";

  drawSectionTitle_(s, ctx.row, "TEAM PERFORMANCE  •  SIDDHANT vs RAJU" + detectionLine);
  ctx.row++;
  drawTableHeader_(s, ctx.row, ["", "Team Member", "Emails Sent", "Follow-ups Sent", "Total", ""]);
  ctx.row++;

  [
    { name: "Siddhant", data: stats.Siddhant },
    { name: "Raju",     data: stats.Raju     }
  ].forEach(function(m, i) {
    setRow(s, ctx.row, 30);
    const bg = i % 2 === 0 ? COLOR.white : COLOR.rowAlt;
    fullRow_(s, ctx.row).setBackground(bg);
    cell_(s, ctx.row, 2).setValue(m.name).setNumberFormat("@").setFontWeight("bold").setFontColor(COLOR.grey)
      .setHorizontalAlignment("left").setVerticalAlignment("middle");
    cell_(s, ctx.row, 3).setValue(m.data.emails).setNumberFormat("0")
      .setFontWeight("bold").setFontColor(COLOR.blue).setFontSize(13)
      .setHorizontalAlignment("center").setVerticalAlignment("middle");
    cell_(s, ctx.row, 4).setValue(m.data.followups).setNumberFormat("0")
      .setFontWeight("bold").setFontColor(COLOR.orange).setFontSize(13)
      .setHorizontalAlignment("center").setVerticalAlignment("middle");
    cell_(s, ctx.row, 5).setValue(m.data.emails + m.data.followups).setNumberFormat("0")
      .setFontWeight("bold").setFontColor(COLOR.blueDark).setFontSize(13)
      .setHorizontalAlignment("center").setVerticalAlignment("middle");
    borderRow_(s, ctx.row, COLOR.border);
    ctx.row++;
  });
  setRow(s, ctx.row, 14); ctx.row++;
  if (grandTotal === 0) {
    setRow(s, ctx.row, 30);
    cell_(s, ctx.row, 2)
      .setValue("No Siddhant / Raju entries found. Run CSR Dashboard → Debug Columns.")
      .setFontStyle("italic").setFontColor(COLOR.grey)
      .setHorizontalAlignment("left").setVerticalAlignment("middle");
    borderRow_(s, ctx.row, COLOR.border);
    ctx.row++;
  }
}

/************************************************************
 * SCHEDULE-BASED FU-1 ATTRIBUTION + AFTER 15 DAYS TRACKER
 ************************************************************/
function buildFu1CompletionBySchedule_(rows, emailDateCol, emailStatusCol, fu1StatusCol) {
  const map = {};
  if (emailDateCol < 0 || fu1StatusCol < 0) return map;
  rows.forEach(function(r) {
    if (emailStatusCol < 0 || !isStatusSent(r[emailStatusCol])) return;
    const key = dateKey_(r[emailDateCol]);
    if (!key) return;
    if (!map[key]) map[key] = { total: 0, done: 0 };
    map[key].total++;
    if (isStatusSent(r[fu1StatusCol])) map[key].done++;
  });
  return map;
}

function computeAfter15DaysTracker_(dailyStats, fu1BySchedule) {
  const tz  = Session.getScriptTimeZone();
  const now = new Date();
  const keyForOffset = (offsetDays) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays);
    return Utilities.formatDate(d, tz, "yyyy-MM-dd");
  };
  const buildBlock = (offsetDays) => {
    const targetKey = keyForOffset(offsetDays);
    const sourceKey = keyForOffset(offsetDays - FU_TRACKER_CYCLE_DAYS);
    const sched = (fu1BySchedule && fu1BySchedule[sourceKey]) || { total: 0, done: 0 };
    const total   = Number(sched.total) || 0;
    const sent    = Number(sched.done)  || 0;
    const pending = Math.max(0, total - sent);
    return {
      targetKey, sourceKey,
      targetLabel: shortDate_(targetKey),
      sourceLabel: shortDate_(sourceKey),
      total, sent, rawSent: sent, pending, carryIn: 0, surplus: 0
    };
  };
  return {
    yesterday: buildBlock(-1),
    today:     buildBlock(0),
    tomorrow:  buildBlock(1)
  };
}

function drawAfter15DaysTracker_(ctx) {
  const s = ctx.sheet;
  const tracker = ctx.after15Days;
  if (!tracker) return;
  const startCol = FU_TRACKER_START_COL;
  const endCol   = startCol + 1;
  let   r        = FU_TRACKER_START_ROW;
  s.setColumnWidth(startCol, 240);
  s.setColumnWidth(endCol,   110);

  s.setRowHeight(r, 32);
  s.getRange(r, startCol, 1, 2).merge()
    .setValue("AFTER 15 DAYS  •  FOLLOW-UP 1 TRACKER")
    .setBackground(COLOR.blueDark).setFontColor(COLOR.white)
    .setFontWeight("bold").setFontSize(11)
    .setHorizontalAlignment("center").setVerticalAlignment("middle")
    .setBorder(true, true, true, true, false, false, COLOR.blueDark, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  r++;
  s.setRowHeight(r, 24);
  s.getRange(r, startCol, 1, 2).setValues([["Description", "Count"]])
    .setBackground(COLOR.blue).setFontColor(COLOR.white)
    .setFontWeight("bold").setFontSize(10)
    .setHorizontalAlignment("center").setVerticalAlignment("middle")
    .setBorder(true, true, true, true, false, false, COLOR.blue, SpreadsheetApp.BorderStyle.SOLID);
  r++;

  const blocks = [
    { label: "YESTERDAY", key: "yesterday", accent: COLOR.grey  },
    { label: "TODAY",     key: "today",     accent: COLOR.blue  },
    { label: "TOMORROW",  key: "tomorrow",  accent: COLOR.green }
  ];
  blocks.forEach(block => {
    const d = tracker[block.key];
    s.setRowHeight(r, 22);
    s.getRange(r, startCol, 1, 2).merge()
      .setValue(block.label + "  •  " + d.targetLabel)
      .setBackground(COLOR.greyLight).setFontColor(block.accent)
      .setFontWeight("bold").setFontSize(10)
      .setHorizontalAlignment("left").setVerticalAlignment("middle")
      .setBorder(true, true, true, true, false, false, COLOR.border, SpreadsheetApp.BorderStyle.SOLID);
    r++;
    const metricRows = [{ name: "Total Scheduled", val: d.total, color: block.accent }];
    if (d.carryIn > 0) metricRows.push({ name: "↳ Extra Sent (Carry-in)", val: d.carryIn, color: COLOR.purple });
    metricRows.push(
      { name: "Already Sent",  val: d.sent,    color: COLOR.green },
      { name: "Still Pending", val: d.pending,
        color: d.pending > 0 ? COLOR.red : COLOR.green }
    );
    let bandIdx = 0;
    metricRows.forEach((mr) => {
      const bg = (bandIdx % 2 === 0 ? COLOR.white : COLOR.rowAlt);
      bandIdx++;
      s.setRowHeight(r, 22);
      s.getRange(r, startCol).setValue(mr.name)
        .setBackground(bg).setNumberFormat("@").setFontColor(COLOR.grey)
        .setFontWeight("bold").setFontSize(10)
        .setHorizontalAlignment("left").setVerticalAlignment("middle")
        .setBorder(true, true, true, true, false, false, COLOR.border, SpreadsheetApp.BorderStyle.SOLID);
      s.getRange(r, endCol).setValue(mr.val).setNumberFormat("0")
        .setBackground(bg).setFontColor(mr.color)
        .setFontWeight("bold").setFontSize(12)
        .setHorizontalAlignment("center").setVerticalAlignment("middle")
        .setBorder(true, true, true, true, false, false, COLOR.border, SpreadsheetApp.BorderStyle.SOLID);
      r++;
    });
    s.setRowHeight(r, 6);
    s.getRange(r, startCol, 1, 2).setBackground(COLOR.white).setBorder(false, false, false, false, false, false);
    r++;
  });
  s.setRowHeight(r, 28);
  s.getRange(r, startCol, 1, 2).merge()
    .setValue("Pending = Total Scheduled − (Raw Sent + Carry-in)")
    .setBackground(COLOR.blueLight).setFontColor(COLOR.blueDark)
    .setFontStyle("italic").setFontSize(8)
    .setHorizontalAlignment("center").setVerticalAlignment("middle")
    .setBorder(true, true, true, true, false, false, COLOR.border, SpreadsheetApp.BorderStyle.SOLID);
}

/************************************************************
 * SHEET UTILITIES / ROW / CELL HELPERS
 ************************************************************/
function fullRow_(sheet, row) { return sheet.getRange(row, COL_OFFSET, 1, TOTAL_COLS); }
function cell_(sheet, row, contentCol) { return sheet.getRange(row, COL_OFFSET + contentCol - 1); }

function drawSectionTitle_(sheet, row, title) {
  setRow(sheet, row, 28);
  fullRow_(sheet, row).merge().setValue(title)
    .setBackground(COLOR.greyLight).setFontColor(COLOR.blueDark)
    .setFontSize(12).setFontWeight("bold").setVerticalAlignment("middle");
}

function drawTableHeader_(sheet, row, labels) {
  setRow(sheet, row, 26);
  fullRow_(sheet, row).setValues([labels])
    .setBackground(COLOR.blue).setFontColor(COLOR.white)
    .setFontWeight("bold").setFontSize(11)
    .setHorizontalAlignment("center").setVerticalAlignment("middle");
  cell_(sheet, row, 2).setHorizontalAlignment("left");
  cell_(sheet, row, 1).setBackground(COLOR.white);
  fullRow_(sheet, row).setBorder(true, true, true, true, false, false, COLOR.blue, SpreadsheetApp.BorderStyle.SOLID);
}

function drawThreeCards_(sheet, startRow, cards) {
  const numberRow = startRow;
  const labelRow  = startRow + 1;
  setRow(sheet, numberRow, 48);
  setRow(sheet, labelRow, 26);
  cards.forEach((card, i) => {
    const colA = COL_OFFSET + i * 2;
    const isText = card.isText ||
      (typeof card.value === "string" && !/^-?\d+(\.\d+)?$/.test(card.value));
    const fs = card.fontSize || (isText ? 16 : 30);
    sheet.getRange(numberRow, colA, 1, 2).merge()
      .setValue(card.value).setNumberFormat(isText ? "@" : "0")
      .setBackground(card.bg).setFontColor(card.color)
      .setFontSize(fs).setFontWeight("bold")
      .setHorizontalAlignment("center").setVerticalAlignment("bottom")
      .setBorder(true, true, true, true, false, false, COLOR.border, SpreadsheetApp.BorderStyle.SOLID);
    sheet.getRange(labelRow, colA, 1, 2).merge()
      .setValue(card.label).setBackground(card.bg).setFontColor(card.color)
      .setFontSize(10).setFontWeight("bold")
      .setHorizontalAlignment("center").setVerticalAlignment("top")
      .setBorder(true, true, true, true, false, false, COLOR.border, SpreadsheetApp.BorderStyle.SOLID);
  });
}

function setRow(sheet, row, height) { sheet.setRowHeight(row, height); }
function mergeRow_(sheet, row, text) { return fullRow_(sheet, row).merge().setValue(text); }
function borderRow_(sheet, row, color) {
  fullRow_(sheet, row).setBorder(true, true, true, true, false, false, color, SpreadsheetApp.BorderStyle.SOLID);
}

function countUnique_(rows, colIdx) {
  if (colIdx < 0) return 0;
  const seen = new Set();
  rows.forEach(r => {
    const key = String(r[colIdx] || "").trim().toLowerCase();
    if (key) seen.add(key);
  });
  return seen.size;
}

function countSent_(rows, colIdx) {
  if (colIdx < 0) return 0;
  const NOT_SENT = new Set(["", "no", "n", "false", "not sent", "pending", "-", "na", "n/a", "0"]);
  let count = 0;
  rows.forEach(r => {
    const v = r[colIdx];
    if (v === "" || v === null || v === undefined) return;
    if (v instanceof Date)  { count++; return; }
    if (typeof v === "boolean") { if (v) count++; return; }
    if (typeof v === "number")  { if (v !== 0) count++; return; }
    if (!NOT_SENT.has(String(v).trim().toLowerCase())) count++;
  });
  return count;
}

function countRemainingEmails_(rows) {
  if (!rows || !rows.length) return 0;
  let count = 0;
  for (let i = 0; i < rows.length; i++) {
    const v = rows[i][REMAINING_EMAILS_COL_IDX];
    const isEmpty = v === "" || v === null || v === undefined || String(v).trim() === "";
    if (isEmpty) count++;
  }
  return count;
}

function buildDailyStats_(rows, emailDateCol, fu1DateCol, fu2DateCol,
                          emailStatusCol, fu1StatusCol, fu2StatusCol) {
  const map = {};
  function bump(value, field) {
    const key = dateKey_(value);
    if (!key) return;
    if (!map[key]) map[key] = { emails: 0, fu1: 0, fu2: 0 };
    map[key][field]++;
  }
  function confirmsSent(statusCol, row) {
    if (statusCol < 0) return false;
    return isStatusSent(row[statusCol]);
  }
  rows.forEach(r => {
    if (emailDateCol >= 0 && confirmsSent(emailStatusCol, r)) bump(r[emailDateCol], "emails");
    if (fu1DateCol   >= 0 && confirmsSent(fu1StatusCol,   r)) bump(r[fu1DateCol],   "fu1");
    if (fu2DateCol   >= 0 && confirmsSent(fu2StatusCol,   r)) bump(r[fu2DateCol],   "fu2");
  });
  return Object.keys(map).sort().reverse().map(key => ({
    key, label: dateLabel_(key),
    emails: map[key].emails, fu1: map[key].fu1, fu2: map[key].fu2,
    total:  map[key].emails + map[key].fu1 + map[key].fu2
  }));
}

function sumLast7Days_(dailyStats) {
  const tz = Session.getScriptTimeZone();
  const now = new Date();
  const wanted = new Set();
  for (let i = 0; i < 7; i++) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    wanted.add(Utilities.formatDate(d, tz, "yyyy-MM-dd"));
  }
  const sorted = [...wanted].sort();
  const oldest = sorted[0], newest = sorted[sorted.length - 1];
  const stats = { emails: 0, fu1: 0, fu2: 0, total: 0,
    rangeLabel: shortDate_(oldest) + "  –  " + shortDate_(newest) };
  dailyStats.forEach(d => {
    if (wanted.has(d.key)) {
      stats.emails += d.emails; stats.fu1 += d.fu1; stats.fu2 += d.fu2; stats.total += d.total;
    }
  });
  return stats;
}

function findColumn_(headers, manualName, candidates) {
  const clean = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
  const norm  = headers.map(clean);
  if (manualName && clean(manualName)) {
    const idx = norm.indexOf(clean(manualName));
    if (idx >= 0) return idx;
    throw new Error('Column "' + manualName + '" not found. Headers: ' + headers.join(" | "));
  }
  for (const c of candidates) {
    const idx = norm.indexOf(clean(c));
    if (idx >= 0) return idx;
  }
  return -1;
}

function dateKey_(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d.getTime())) return null;
  if (d.getFullYear() < 2000) return null;
  return Utilities.formatDate(d, Session.getScriptTimeZone(), "yyyy-MM-dd");
}
function dateLabel_(key) {
  const [y, m, d] = key.split("-").map(Number);
  return Utilities.formatDate(new Date(y, m - 1, d), Session.getScriptTimeZone(), "EEE, dd MMM yyyy");
}
function shortDate_(key) {
  const [y, m, d] = key.split("-").map(Number);
  return Utilities.formatDate(new Date(y, m - 1, d), Session.getScriptTimeZone(), "EEE, dd MMM");
}
function getSheetByGid_(ss, gid) {
  return ss.getSheets().find(s => s.getSheetId() === gid) || null;
}

function clearSheet_(sheet) {
  const maxCols = Math.max(sheet.getMaxColumns(), TEAM_PERF_HELPER_COL + 5);
  sheet.getRange(1, 1, sheet.getMaxRows(), maxCols)
    .clearContent().clearFormat().clearNote();
  const filter = sheet.getFilter();
  if (filter) filter.remove();
  sheet.getCharts().forEach(c => sheet.removeChart(c));
  try { sheet.showColumns(1, sheet.getMaxColumns()); } catch (e) {}
  sheet.setFrozenRows(0);
  sheet.setHiddenGridlines(true);
  for (let i = 1; i <= LEFT_PAD; i++) sheet.setColumnWidth(i, PAD_WIDTH);
  CONTENT_WIDTHS.forEach((w, i) => sheet.setColumnWidth(COL_OFFSET + i, w));
  for (let i = 0; i < RIGHT_PAD; i++)
    sheet.setColumnWidth(COL_OFFSET + TOTAL_COLS + i, PAD_WIDTH);
  for (let i = 0; i < 6; i++) sheet.setColumnWidth(TEAM_CHART_START_COL + i, 140);
}

/************************************************************
 * MISC UTILITY (clean / debug / diagnose / serial)
 ************************************************************/
function cleanBogusFollowUpDates() {
  const ss     = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  const source = getSheetByGid_(ss, CONFIG.SOURCE_GID);
  if (!source) { SpreadsheetApp.getUi().alert("Source tab (GID " + CONFIG.SOURCE_GID + ") not found."); return; }
  const lastRow = source.getLastRow();
  const lastCol = source.getLastColumn();
  if (lastRow < 2 || lastCol < 1) { SpreadsheetApp.getUi().alert("Source tab has no data rows."); return; }

  const headers = source.getRange(1, 1, 1, lastCol).getValues()[0];
  const targets = [
    { name: "Follow Up 1 Date & Time", idx: findHeaderIndex(headers, FOLLOW_UP_1_DATETIME_ALIASES) },
    { name: "Follow Up 2 Date & Time", idx: findHeaderIndex(headers, FOLLOW_UP_2_DATETIME_ALIASES) }
  ];
  const found = targets.filter(t => t.idx >= 0);
  if (!found.length) {
    SpreadsheetApp.getUi().alert("Could not find either Follow-Up date column.");
    return;
  }
  const confirm = SpreadsheetApp.getUi().alert(
    "Clean Bogus Follow-Up Dates?",
    "Blanks small integers, pre-2000 dates and other junk in:\n\n" +
    found.map(t => "  • " + t.name).join("\n"),
    SpreadsheetApp.getUi().ButtonSet.YES_NO
  );
  if (confirm !== SpreadsheetApp.getUi().Button.YES) return;

  const report = [];
  found.forEach(t => {
    const range = source.getRange(2, t.idx + 1, lastRow - 1, 1);
    const vals  = range.getValues();
    let cleared = 0;
    const samples = [];
    for (let i = 0; i < vals.length; i++) {
      const v = vals[i][0];
      if (v === "" || v === null || v === undefined) continue;
      let isBogus = false;
      if (typeof v === "number") isBogus = true;
      else if (v instanceof Date) { if (v.getFullYear() < 2000) isBogus = true; }
      else { const d = new Date(v); if (isNaN(d.getTime()) || d.getFullYear() < 2000) isBogus = true; }
      if (isBogus) {
        if (samples.length < 5) samples.push('row ' + (i + 2) + ': "' + String(v) + '"');
        vals[i][0] = "";
        cleared++;
      }
    }
    if (cleared > 0) range.setValues(vals);
    report.push(t.name + ": cleared " + cleared + " bogus cell(s)" +
      (samples.length ? "\n     e.g. " + samples.join(" | ") : ""));
  });
  SpreadsheetApp.getUi().alert("Clean-up complete.\n\n" + report.join("\n\n") +
    "\n\nNext step: CSR Dashboard → Refresh Dashboard.");
}

function debugListSheets() {
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  const lines = ["=== ALL SHEETS IN THIS SPREADSHEET ==="];
  ss.getSheets().forEach(s => lines.push("  Name: \"" + s.getName() + "\"   GID: " + s.getSheetId()));
  lines.push(""); lines.push("CONFIG.SOURCE_GID = " + CONFIG.SOURCE_GID);
  lines.push("CONFIG.DASHBOARD_GID = " + CONFIG.DASHBOARD_GID);
  lines.push("Mail_not_found sheet present: " + (ss.getSheetByName(MAIL_NOT_FOUND_SHEET_NAME) ? "YES" : "NO"));
  const report = lines.join("\n");
  Logger.log(report);
  SpreadsheetApp.getUi().alert(report);
}

function debugColumns() {
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  const source = getSheetByGid_(ss, CONFIG.SOURCE_GID);
  if (!source) { SpreadsheetApp.getUi().alert("Source tab not found."); return; }
  const lastRow = source.getLastRow(), lastCol = source.getLastColumn();
  if (lastRow < 1 || lastCol < 1) { SpreadsheetApp.getUi().alert("Source tab empty."); return; }
  const headers = source.getRange(1, 1, 1, lastCol).getValues()[0];
  const letter = n => {
    let s = ""; n = n + 1;
    while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
    return s;
  };
  const report = [
    "SOURCE TAB: \"" + source.getName() + "\"",
    "Last row: " + lastRow + "   Last column: " + lastCol + "  (" + letter(lastCol - 1) + ")",
    "",
    "HEADERS:",
    headers.map((h, i) => letter(i) + ': "' + h + '"').join("\n")
  ].join("\n");
  Logger.log(report);
  SpreadsheetApp.getUi().alert(report);
}

function checkRemainingEmailQuota() {
  const remaining = getRemainingQuota_();
  const label = remaining < 0 ? "could not be read" : remaining + " recipients";
  SpreadsheetApp.getUi().alert(
    "MailApp quota indicator: " + label + "\n\n" +
    "This is the Apps Script MailApp pool, SEPARATE from the Gmail API's " +
    "per-user limit. This script sends via Gmail.Users.Messages.send, so " +
    "a 0 here does NOT guarantee Gmail will reject."
  );
}

function diagnoseQuota() {
  const lines = [];
  try { lines.push("MailApp.getRemainingDailyQuota() → " + MailApp.getRemainingDailyQuota()); }
  catch (e) { lines.push("MailApp.getRemainingDailyQuota() → ERROR: " + e.message); }
  try {
    if (typeof Gmail === "undefined" || !Gmail.Users) lines.push("Gmail Advanced service → NOT enabled");
    else lines.push("Gmail API reachable → user: " + Gmail.Users.getProfile("me").emailAddress);
  } catch (e) { lines.push("Gmail API check → ERROR: " + e.message); }
  const report = lines.join("\n");
  Logger.log(report);
  try { SpreadsheetApp.getUi().alert("Quota diagnosis", report, SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) {}
  return report;
}

function diagnoseRecipient() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  const data = sheet.getDataRange().getValues();
  if (data.length < 2) { Logger.log("No data."); return; }
  const headers = data[0];
  const recipientCol = headers.indexOf(RECIPIENT_COL);
  const ccCol        = headers.indexOf(CC_COL);
  const lines = [
    "SHEET: " + sheet.getName(),
    "Recipient col index: " + recipientCol,
    "CC col index: " + ccCol
  ];
  if (recipientCol >= 0) {
    const maxCheck = Math.min(15, data.length - 1);
    for (let i = 1; i <= maxCheck; i++) {
      const r = data[i][recipientCol];
      const c = ccCol >= 0 ? data[i][ccCol] : "";
      lines.push("Row " + (i + 1) + " → recipient=" + JSON.stringify(String(r || "")) + "  cc=" + JSON.stringify(String(c || "")));
    }
  }
  const report = lines.join("\n");
  Logger.log(report);
  try { SpreadsheetApp.getUi().alert("Recipient diagnosis", report, SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) {}
  return report;
}

function testAppsScript() { Logger.log("Apps Script is working."); return "Success"; }

function fillSerialNumbersCore_(source) {
  if (!source) return 0;
  const lastRow = source.getLastRow();
  const dataCount = lastRow - 1;
  if (dataCount < 1) return 0;
  const values = [];
  for (let i = 1; i <= dataCount; i++) values.push([i]);
  source.getRange(2, 1, dataCount, 1)
    .setValues(values).setNumberFormat("0")
    .setHorizontalAlignment("center").setVerticalAlignment("middle");
  return dataCount;
}

function fillSerialNumbers() {
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  const source = getSheetByGid_(ss, CONFIG.SOURCE_GID);
  if (!source) { SpreadsheetApp.getUi().alert("Source tab not found."); return; }
  const count = fillSerialNumbersCore_(source);
  if (count === 0) { SpreadsheetApp.getUi().alert("No data rows found to number."); return; }
  SpreadsheetApp.getUi().alert("Column A renumbered 1 to " + count + ".");
}
