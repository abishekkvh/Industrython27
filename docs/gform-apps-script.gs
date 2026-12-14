/**
 * Google Apps Script — Sync Google Form submissions to Supabase (Mepco TechSprint)
 *
 * Setup:
 * 1. Open your Google Form's linked Google Sheet -> Extensions -> Apps Script.
 * 2. Paste this script and replace WEBHOOK_URL and WEBHOOK_SECRET below
 *    (or set them in Project Settings -> Script Properties).
 * 3. Ensure your Google Form collects Verified Email addresses and has a "Team Code" question.
 * 4. Click Triggers (clock icon) -> Add Trigger:
 *      - Function: onFormSubmit
 *      - Event source: From spreadsheet
 *      - Event type: On form submit
 * 5. Authorize the script when prompted.
 */

const WEBHOOK_URL = 'https://vedudhrvicoovqgqovwj.supabase.co/functions/v1/gform-webhook';
const WEBHOOK_SECRET = 'REPLACE_WITH_YOUR_GFORM_WEBHOOK_SECRET';
const TEAM_CODE_COLUMN_HEADER = 'Team Code';

function onFormSubmit(e) {
  if (!e || !e.namedValues) return;

  const named = e.namedValues;
  const teamCodeRaw = (named[TEAM_CODE_COLUMN_HEADER] && named[TEAM_CODE_COLUMN_HEADER][0]) || '';
  const submitterEmailRaw =
    (named['Email Address'] && named['Email Address'][0]) ||
    (named['Email address'] && named['Email address'][0]) ||
    '';

  const teamCode = String(teamCodeRaw).trim().toUpperCase();
  const submitterEmail = String(submitterEmailRaw).trim().toLowerCase();
  if (!teamCode) return;

  const response = UrlFetchApp.fetch(WEBHOOK_URL, {
    method: 'post',
    contentType: 'application/json',
    headers: {
      'x-gform-webhook-secret': WEBHOOK_SECRET,
    },
    payload: JSON.stringify({
      team_code: teamCode,
      submitter_email: submitterEmail,
    }),
    muteHttpExceptions: true,
  });

  Logger.log('G-Form sync %s (%s) -> HTTP %s: %s', teamCode, submitterEmail, response.getResponseCode(), response.getContentText());
}
