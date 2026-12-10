const test = require('node:test');
const assert = require('node:assert/strict');
const { guestCreateRequestSchema } = require('../src/validation/requestSchemas');

test('guest emergency request accepts a complete no-account request', () => {
  const result = guestCreateRequestSchema.safeParse({
    patientName: 'Emergency Contact',
    patientBloodGroup: 'A+',
    units: 2,
    hospital: '123ABC Hospital',
    hospitalLocation: 'Thanjavur, Tamil Nadu',
    city: 'Thanjavur',
    urgency: 'CRITICAL',
    contactPhone: '+919876543210',
    neededBy: new Date().toISOString().slice(0, 10),
    notes: 'Platelets',
  });
  assert.equal(result.success, true);
});

test('guest emergency request rejects missing identity, invalid blood group, and invalid phone', () => {
  const result = guestCreateRequestSchema.safeParse({
    patientBloodGroup: 'INVALID',
    units: 2,
    hospital: '123ABC Hospital',
    hospitalLocation: 'Thanjavur, Tamil Nadu',
    city: 'Thanjavur',
    urgency: 'CRITICAL',
    contactPhone: 'not-a-phone',
  });
  assert.equal(result.success, false);
});
