/** Wording for the activity list and the certificate. */
export const EVENT_TEXT: Record<string, string> = { SENT: 'Sent', INVITED: 'Invited', OPENED: 'Opened', SKIPPED: 'Not needed', IN_PERSON: 'Signing in person', DELEGATED: 'Passed to a stand-in', FILE_ADDED: 'Added a file', TRANSFERRED: 'New owner', CODE_VERIFIED: 'Confirmed email code', CONSENTED: 'Agreed to sign electronically', SIGNED: 'Signed', APPROVED: 'Approved', REASSIGNED: 'Passed to someone else', CORRECTED: 'Details corrected', RESENT: 'Sent again', REMINDED: 'Reminder sent', EXTENDED: 'Dates changed', COMPLETED: 'Completed', DECLINED: 'Declined', VOIDED: 'Cancelled', EXPIRED: 'Expired', EMBEDDED: 'Opened inside another site', WITNESS_NAMED: 'Named a witness', ACCEPTED: 'Read and accepted', SMS_VERIFIED: 'Confirmed text message code', ID_PASSED: 'Showed an ID', ID_FAILED: 'ID check did not pass', OFFLINE: 'Signed without internet', NOTARY_ASKED: 'Notary meeting asked for', NOTARIZED: 'Notarized', NOTARY_ENDED: 'Notary meeting ended', HOLD_ON: 'Put on legal hold', HOLD_OFF: 'Released from legal hold' };
/** "Mozilla/5.0 (...)" becomes "Chrome on Windows". */
export function deviceName(ua: string | null): string | null {
  if (!ua) return null;
  const browser = /Edg/.test(ua) ? 'Edge' : /OPR/.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Unknown browser';
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : null;
  return os ? `${browser} on ${os}` : browser;
}
