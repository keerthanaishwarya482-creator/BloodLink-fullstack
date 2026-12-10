const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createRequestSchema, statusSchema, matchQuerySchema } = require('../src/validation/requestSchemas');
const { canTransitionRequestStatus } = require('../src/utils/requestPolicy');
const BloodRequest = require('../src/models/BloodRequest');
const mongoose = require('mongoose');
const { isCompatiblePair, compatibleDonorGroups } = require('../src/utils/blood');

const validRequest = {
  units: 2,
  hospital: 'General Hospital',
  hospitalLocation: 'General Hospital, Anna Salai, Chennai',
  city: 'Chennai',
  urgency: 'URGENT',
  contactPhone: '+919876543210',
  neededBy: '2027-01-15',
  notes: 'Please contact after 9 AM.',
};


test('BloodRequest model enforces required fields and valid request dates', async () => {
  const base = {
    requester: new mongoose.Types.ObjectId(),
    patientName: 'Test Patient',
    patientBloodGroup: 'A+',
    units: 2,
    hospital: 'General Hospital',
    hospitalLocation: 'General Hospital, Anna Salai, Chennai',
    city: 'Chennai',
    urgency: 'URGENT',
    contactPhone: '9876543210',
    neededBy: '2027-01-15',
  };
  const valid = new BloodRequest(base);
  await valid.validate();
  assert.equal(valid.status, 'PENDING');
  assert.equal(valid.hospitalLocation, 'General Hospital, Anna Salai, Chennai');

  const invalid = new BloodRequest({ ...base, neededBy: '2027-02-30' });
  await assert.rejects(invalid.validate());
  const invalidGroup = new BloodRequest({ ...base, patientBloodGroup: 'X+' });
  await assert.rejects(invalidGroup.validate());
});

test('request validation accepts a well-formed request', () => {
  const result = createRequestSchema.safeParse(validRequest);
  assert.equal(result.success, true);
});

test('request validation rejects impossible and past dates', () => {
  assert.equal(createRequestSchema.safeParse({ ...validRequest, neededBy: '2027-02-30' }).success, false);
  assert.equal(createRequestSchema.safeParse({ ...validRequest, neededBy: '2020-01-01' }).success, false);
});

test('request validation rejects invalid units, urgency, phone, and unexpected fields', () => {
  assert.equal(createRequestSchema.safeParse({ ...validRequest, units: 0 }).success, false);
  assert.equal(createRequestSchema.safeParse({ ...validRequest, units: 11 }).success, false);
  assert.equal(createRequestSchema.safeParse({ ...validRequest, urgency: 'LOW' }).success, false);
  assert.equal(createRequestSchema.safeParse({ ...validRequest, contactPhone: 'abc' }).success, false);
  assert.equal(createRequestSchema.safeParse({ ...validRequest, patientBloodGroup: 'O+' }).success, false);
});

test('matching status requires a donor ID and other statuses reject one', () => {
  assert.equal(statusSchema.safeParse({ status: 'MATCHED' }).success, false);
  assert.equal(statusSchema.safeParse({ status: 'MATCHED', matchedDonorId: '507f1f77bcf86cd799439011' }).success, true);
  assert.equal(statusSchema.safeParse({ status: 'CANCELLED', matchedDonorId: '507f1f77bcf86cd799439011' }).success, false);
});

test('matching query validates request ID and pagination', () => {
  assert.equal(matchQuerySchema.safeParse({ requestId: '507f1f77bcf86cd799439011' }).success, true);
  assert.equal(matchQuerySchema.safeParse({ requestId: 'not-an-id' }).success, false);
  assert.equal(matchQuerySchema.safeParse({ requestId: '507f1f77bcf86cd799439011', limit: 1000 }).success, false);
});

test('request status transitions are restricted to owners and administrators', () => {
  assert.equal(canTransitionRequestStatus('PENDING', 'CANCELLED', 'PATIENT', true), true);
  assert.equal(canTransitionRequestStatus('MATCHED', 'CANCELLED', 'PATIENT', true), false);
  assert.equal(canTransitionRequestStatus('PENDING', 'MATCHED', 'PATIENT', true), false);
  assert.equal(canTransitionRequestStatus('PENDING', 'MATCHED', 'ADMIN', false), true);
  assert.equal(canTransitionRequestStatus('MATCHED', 'COMPLETED', 'ADMIN', false), true);
  assert.equal(canTransitionRequestStatus('COMPLETED', 'PENDING', 'ADMIN', false), false);
});

test('donor matching uses the red-cell compatibility engine', () => {
  assert.equal(isCompatiblePair('O+', 'A+'), true);
  assert.equal(isCompatiblePair('A+', 'O+'), false);
  assert.deepEqual(compatibleDonorGroups('AB+').compatible.length, 8);
});
