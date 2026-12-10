const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Notification = require('../src/models/Notification');
const Appointment = require('../src/models/Appointment');
const { canTransitionAppointmentStatus } = require('../src/utils/appointmentPolicy');
const { createAppointmentSchema, appointmentStatusSchema } = require('../src/validation/appointmentSchemas');
const { notificationQuerySchema } = require('../src/validation/notificationSchemas');

const id = () => new mongoose.Types.ObjectId();

test('appointment schema requires linked request, patient, donor and scheduled time', async () => {
  const appointment = new Appointment({
    request: id(), patient: id(), donor: id(), donorProfile: id(),
    scheduledAt: new Date(Date.now() + 60_000), location: 'City Hospital',
  });
  await appointment.validate();
});

test('appointment schema rejects invalid status and oversized notes', async () => {
  const appointment = new Appointment({
    request: id(), patient: id(), donor: id(), donorProfile: id(),
    scheduledAt: new Date(Date.now() + 60_000), location: 'City Hospital',
    status: 'FAKE', notes: 'x'.repeat(501),
  });
  await assert.rejects(() => appointment.validate(), (error) => Boolean(error.errors.status && error.errors.notes));
});

test('appointment schema has a unique partial index for one active appointment per request', () => {
  const indexes = Appointment.schema.indexes();
  assert.ok(indexes.some(([keys, options]) => keys.request === 1 && keys.active === 1 && options.unique === true && options.partialFilterExpression.active === true));
});

test('appointment creation requires a future ISO date-time with timezone', () => {
  const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  assert.equal(createAppointmentSchema.safeParse({ requestId: id().toString(), scheduledAt: future }).success, true);
  assert.equal(createAppointmentSchema.safeParse({ requestId: id().toString(), scheduledAt: '2030-01-01T10:00:00' }).success, false);
  assert.equal(createAppointmentSchema.safeParse({ requestId: id().toString(), scheduledAt: '2020-01-01T10:00:00Z' }).success, false);
  assert.equal(createAppointmentSchema.safeParse({ requestId: id().toString(), scheduledAt: '2030-02-31T10:00:00Z' }).success, false);
});

test('appointment status schema rejects unsupported transitions', () => {
  assert.equal(appointmentStatusSchema.safeParse({ status: 'CONFIRMED' }).success, true);
  assert.equal(appointmentStatusSchema.safeParse({ status: 'COMPLETED' }).success, false);
  assert.equal(appointmentStatusSchema.safeParse({ status: 'DECLINED' }).success, true);
  assert.equal(appointmentStatusSchema.safeParse({ status: 'CONFIRMED', extra: true }).success, false);
});

test('donor can confirm or decline a requested appointment, but cannot alter a terminal appointment', () => {
  assert.equal(canTransitionAppointmentStatus('REQUESTED', 'CONFIRMED', 'DONOR', false, true), true);
  assert.equal(canTransitionAppointmentStatus('REQUESTED', 'DECLINED', 'DONOR', false, true), true);
  assert.equal(canTransitionAppointmentStatus('DECLINED', 'CONFIRMED', 'DONOR', false, true), false);
});

test('patient can cancel own requested or confirmed appointment only', () => {
  assert.equal(canTransitionAppointmentStatus('REQUESTED', 'CANCELLED', 'PATIENT', true, false), true);
  assert.equal(canTransitionAppointmentStatus('CONFIRMED', 'CANCELLED', 'PATIENT', true, false), true);
  assert.equal(canTransitionAppointmentStatus('REQUESTED', 'CONFIRMED', 'PATIENT', true, false), false);
  assert.equal(canTransitionAppointmentStatus('CANCELLED', 'CONFIRMED', 'PATIENT', true, false), false);
});

test('administrator can moderate appointments but cannot reopen terminal appointments', () => {
  assert.equal(canTransitionAppointmentStatus('REQUESTED', 'CONFIRMED', 'ADMIN', false, false), true);
  assert.equal(canTransitionAppointmentStatus('CONFIRMED', 'CANCELLED', 'ADMIN', false, false), true);
  assert.equal(canTransitionAppointmentStatus('DECLINED', 'CONFIRMED', 'ADMIN', false, false), false);
  assert.equal(canTransitionAppointmentStatus('CONFIRMED', 'COMPLETED', 'ADMIN', false, false), false);
});

test('notification schema accepts supported in-app event and rejects unsupported event', async () => {
  const valid = new Notification({
    recipient: id(), type: 'APPOINTMENT_REQUESTED', title: 'Appointment requested',
    message: 'A patient requested an appointment.', resourceType: 'APPOINTMENT', resourceId: id(),
  });
  await valid.validate();
  const completed = new Notification({
    recipient: id(), type: 'APPOINTMENT_COMPLETED', title: 'Appointment completed',
    message: 'The appointment was completed.', resourceType: 'APPOINTMENT', resourceId: id(),
  });
  await completed.validate();
  valid.type = 'PASSWORD_DISCLOSURE';
  await assert.rejects(() => valid.validate(), (error) => Boolean(error.errors.type));
});

test('notification query handles unreadOnly false correctly', () => {
  assert.equal(notificationQuerySchema.parse({ unreadOnly: 'false' }).unreadOnly, false);
  assert.equal(notificationQuerySchema.parse({ unreadOnly: 'true' }).unreadOnly, true);
  assert.equal(notificationQuerySchema.safeParse({ unreadOnly: 'maybe' }).success, false);
});
