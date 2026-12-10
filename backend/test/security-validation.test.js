const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Donor = require('../src/models/Donor');
const {
  BCRYPT_MAX_PASSWORD_BYTES,
  eligibilitySchema,
  isoDateSchema,
  loginSchema,
  passwordSchema,
  registrationSchema,
} = require('../src/validation/schemas');
const { donorEligibility, isValidYmd } = require('../src/utils/blood');

const validRegistration = {
  role: 'DONOR',
  name: 'Test Donor',
  email: 'donor@example.com',
  password: 'BloodLink123',
  phone: '9876543210',
  city: 'Chennai',
  bloodGroup: 'O+',
};

test('date validation accepts real dates including leap days', () => {
  assert.equal(isValidYmd('2024-02-29'), true);
  assert.equal(isoDateSchema.safeParse('2024-02-29').success, true);
  assert.equal(isValidYmd('2025-02-29'), false);
});

test('date validation rejects impossible calendar dates', () => {
  for (const value of ['2026-02-30', '2026-02-31', '2026-04-31', '2026-13-01', '2026-00-10']) {
    assert.equal(isValidYmd(value), false, `${value} should be invalid`);
    assert.equal(isoDateSchema.safeParse(value).success, false, `${value} should fail schema validation`);
    assert.equal(eligibilitySchema.safeParse({ lastDonationDate: value }).success, false);
  }
});

test('donor eligibility rejects impossible dates instead of normalizing them', () => {
  const result = donorEligibility({ lastDonationDate: '2026-02-30' });
  assert.equal(result.valid, false);
});

test('Donor model rejects impossible lastDonationDate values', async () => {
  const donor = new Donor({
    user: new mongoose.Types.ObjectId(),
    lastDonationDate: '2026-02-30',
  });
  await assert.rejects(
    donor.validate(),
    (error) => {
      assert.ok(error.errors.lastDonationDate);
      assert.equal(error.errors.lastDonationDate.kind, 'user defined');
      return true;
    }
  );
});

test('registration password is limited by bcrypt UTF-8 byte length', () => {
  assert.equal(BCRYPT_MAX_PASSWORD_BYTES, 72);
  assert.equal(passwordSchema.safeParse('A1'.repeat(36)).success, true);
  assert.equal(passwordSchema.safeParse('A1'.repeat(37)).success, false);
  assert.equal(passwordSchema.safeParse('A1'.repeat(36) + '😀').success, false);

  const tooLong = { ...validRegistration, password: 'A1'.repeat(37) };
  assert.equal(registrationSchema.safeParse(tooLong).success, false);
});

test('login rejects passwords exceeding bcrypt UTF-8 byte length', () => {
  assert.equal(loginSchema.safeParse({ email: 'donor@example.com', password: 'A1'.repeat(36) }).success, true);
  assert.equal(loginSchema.safeParse({ email: 'donor@example.com', password: 'A1'.repeat(37) }).success, false);
  assert.equal(loginSchema.safeParse({ email: 'donor@example.com', password: '😀'.repeat(19) }).success, false);
});
