/**
 * BloodLink blood engine - pure, stateless calculations.
 *
 * MEDICAL SAFETY NOTICE (applies to every function here):
 * These results are preliminary guidance only. Actual transfusion
 * compatibility must be determined by a licensed blood bank through
 * professional testing (typing, antibody screening, cross-matching).
 * Nothing in this module is medical approval.
 */

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

// Recipient group -> donor groups whose red cells they can safely receive
// (ABO/Rh red-cell compatibility, standard table).
const RECIPIENT_COMPATIBLE_DONORS = {
  'A+': ['A+', 'A-', 'O+', 'O-'],
  'A-': ['A-', 'O-'],
  'B+': ['B+', 'B-', 'O+', 'O-'],
  'B-': ['B-', 'O-'],
  'AB+': ['AB+', 'AB-', 'A+', 'A-', 'B+', 'B-', 'O+', 'O-'],
  'AB-': ['AB-', 'A-', 'B-', 'O-'],
  'O+': ['O+', 'O-'],
  'O-': ['O-'],
};

const MEDICAL_DISCLAIMER =
  'Preliminary guidance only. Actual transfusion compatibility requires ' +
  'professional blood-bank testing (typing, antibody screening, and cross-matching) ' +
  'performed by qualified medical staff. This result is not medical approval.';

function isValidGroup(group) {
  return typeof group === 'string' && RECIPIENT_COMPATIBLE_DONORS[group] !== undefined;
}

/**
 * For a patient (recipient) blood group, return the donor groups whose red
 * cells are ABO/Rh compatible, sorted with exact matches first.
 */
function compatibleDonorGroups(recipientGroup) {
  const donors = RECIPIENT_COMPATIBLE_DONORS[recipientGroup];
  const exact = [recipientGroup];
  const others = BLOOD_GROUPS.filter((g) => g !== recipientGroup && donors.includes(g));
  return { exactMatch: exact, compatible: [...exact, ...others] };
}

/**
 * Reverse lookup: for a DONOR blood group, return the recipient (patient)
 * groups whose blood they can donate red cells to. Derived from the same
 * RECIPIENT_COMPATIBLE_DONORS table, so the engine stays one source of truth.
 */
function donationOptions(donorGroup) {
  const exact = [donorGroup]; // a donor group always matches its own recipient group
  const others = BLOOD_GROUPS.filter(
    (g) => g !== donorGroup && RECIPIENT_COMPATIBLE_DONORS[g].includes(donorGroup)
  );
  return { exactMatch: exact, recipients: [...exact, ...others] };
}

/** True if a donor of donorGroup can give red cells to recipientGroup. */
function isCompatiblePair(donorGroup, recipientGroup) {
  if (!isValidGroup(donorGroup) || !isValidGroup(recipientGroup)) return false;
  return RECIPIENT_COMPATIBLE_DONORS[recipientGroup].includes(donorGroup);
}

// ---------------------------------------------------------------------------
// UTC date-only helpers: all calendar arithmetic uses UTC midnight so that
// local timezone settings can never shift a day count. 'YYYY-MM-DD' strings
// always parse as UTC midnight, so both sides of every comparison are UTC.
// ---------------------------------------------------------------------------
const DAY_MS = 24 * 60 * 60 * 1000;

function isValidYmd(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);

  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
}

function parseYmdToUtc(s) {
  if (!isValidYmd(s)) return Number.NaN;
  const [year, month, day] = s.split('-').map(Number);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getTime();
}

function todayUtcMs(now = new Date()) {
  const date = new Date(now);
  date.setUTCHours(0, 0, 0, 0);
  return date.getTime();
}

/**
 * Donor eligibility from last whole-blood donation date.
 * intervalDays default: 90 (commonly used minimum interval; some countries
 * require longer for some donors - the blood bank makes the final call).
 */
function donorEligibility({ lastDonationDate, intervalDays = 90, now = new Date() }) {
  const interval = Number.isFinite(intervalDays) && intervalDays >= 56 ? Math.floor(intervalDays) : 90;
  const lastMs = parseYmdToUtc(lastDonationDate);
  if (Number.isNaN(lastMs)) {
    return { valid: false, reason: 'lastDonationDate is not a valid date.' };
  }
  const todayMs = todayUtcMs(now);
  if (lastMs > todayMs) {
    return { valid: false, reason: 'lastDonationDate is in the future.' };
  }
  const daysSince = Math.round((todayMs - lastMs) / DAY_MS);
  const daysRemaining = Math.max(0, interval - daysSince);
  const nextEligibleDate = new Date(lastMs + interval * DAY_MS).toISOString().slice(0, 10);
  return {
    valid: true,
    intervalDays: interval,
    daysSinceLastDonation: daysSince,
    eligible: daysSince >= interval,
    daysRemaining,
    nextEligibleDate,
    disclaimer: MEDICAL_DISCLAIMER,
  };
}

module.exports = {
  BLOOD_GROUPS,
  MEDICAL_DISCLAIMER,
  isValidGroup,
  compatibleDonorGroups,
  donationOptions,
  isCompatiblePair,
  isValidYmd,
  parseYmdToUtc,
  donorEligibility,
};
