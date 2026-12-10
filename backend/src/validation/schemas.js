/**
 * Zod schemas for BloodLink input validation.
 * Roles: normal users may only ever register as PATIENT, DONOR, or ORGANIZER.
 * The route normalizes role case/whitespace first, then rejects any role
 * containing "ADMIN" with 403; any other unsupported role fails validation.
 */
const { z } = require('zod');
const { BLOOD_GROUPS, isValidGroup, isValidYmd, parseYmdToUtc } = require('../utils/blood');

const bloodGroupSchema = z.string().refine(isValidGroup, {
  message: `bloodGroup must be one of: ${BLOOD_GROUPS.join(', ')}`,
});

// Roles a user is allowed to self-select. ADMIN / SUPER_ADMIN are absent on purpose.
const USER_ROLE = z.enum(['PATIENT', 'DONOR', 'ORGANIZER']);
const FORBIDDEN_ROLE_PATTERN = /ADMIN/; // ADMIN, SUPER_ADMIN, SUPERADMIN, SUPER-ADMIN, ...

const emailSchema = z.string().trim().toLowerCase().email('email must be a valid address').max(254);

// At least 8 characters, at least one letter, at least one number.
// Passwords are never logged or echoed in responses.
const BCRYPT_MAX_PASSWORD_BYTES = 72;
const bcryptPasswordLength = (value) =>
  Buffer.byteLength(value, 'utf8') <= BCRYPT_MAX_PASSWORD_BYTES;
const bcryptPasswordLengthMessage =
  'password must not exceed 72 bytes when encoded as UTF-8 (bcrypt limit)';

const passwordSchema = z
  .string()
  .min(8, 'password must be at least 8 characters')
  .max(128, 'password must be at most 128 characters')
  .refine(bcryptPasswordLength, bcryptPasswordLengthMessage)
  .regex(/[A-Za-z]/, 'password must contain at least one letter')
  .regex(/[0-9]/, 'password must contain at least one number');

const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9]{7,15}$/, 'phone must be 7-15 digits, optional leading +');

// Names must contain at least one letter. Spaces, hyphens, and apostrophes
// are allowed; no unnecessarily restrictive character set is imposed.
const nameSchema = z
  .string()
  .trim()
  .min(2, 'name must be at least 2 characters')
  .max(100, 'name must be at most 100 characters')
  .regex(/\p{L}/u, 'name must contain at least one letter');

const citySchema = z.string().trim().min(2).max(85);

// Date strings: strict YYYY-MM-DD, real calendar date.
const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be in YYYY-MM-DD format')
  .refine(isValidYmd, 'date is not a real calendar date');

// neededBy: today or the future (UTC calendar-date comparison), never the past.
function ymdToUtcMs(d) {
  return parseYmdToUtc(d);
}
const todayUtcMs = () => {
  const n = new Date();
  return Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate());
};
const notPastDateSchema = isoDateSchema.refine(
  (d) => ymdToUtcMs(d) >= todayUtcMs(),
  'neededBy cannot be in the past'
);

const registrationSchema = z
  .object({
    role: USER_ROLE,
    name: nameSchema,
    email: emailSchema,
    password: passwordSchema,
    phone: phoneSchema,
    city: citySchema,
    bloodGroup: bloodGroupSchema.optional(),
  })
  .strict();

const loginSchema = z
  .object({
    email: emailSchema,
    password: z
      .string()
      .min(1, 'password is required')
      .max(128)
      .refine(bcryptPasswordLength, bcryptPasswordLengthMessage),
  })
  .strict();

const donationRequestSchema = z
  .object({
    patientName: nameSchema,
    patientBloodGroup: bloodGroupSchema,
    units: z.number().int().min(1).max(10),
    hospital: z.string().trim().min(2).max(150),
    city: citySchema,
    urgency: z.enum(['NORMAL', 'URGENT', 'CRITICAL']),
    contactPhone: phoneSchema,
    neededBy: notPastDateSchema.optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

const eligibilitySchema = z
  .object({
    lastDonationDate: isoDateSchema,
    intervalDays: z.number().int().min(56).max(365).optional(),
  })
  .strict();

const compatibilityQuerySchema = z
  .object({
    donorGroup: bloodGroupSchema,
    recipient: bloodGroupSchema,
  })
  .strict();

module.exports = {
  bloodGroupSchema,
  nameSchema,
  passwordSchema,
  isoDateSchema,
  BCRYPT_MAX_PASSWORD_BYTES,
  USER_ROLE,
  FORBIDDEN_ROLE_PATTERN,
  registrationSchema,
  loginSchema,
  donationRequestSchema,
  eligibilitySchema,
  compatibilityQuerySchema,
};
