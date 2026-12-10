const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');

const auth = require('../src/middleware/auth');
const Appointment = require('../src/models/Appointment');
const BloodRequest = require('../src/models/BloodRequest');
const Donor = require('../src/models/Donor');
const User = require('../src/models/User');
const Notification = require('../src/models/Notification');

const originalAuth = auth.requireAuth;
const originals = new Map();
for (const [model, methods] of [
  [Appointment, ['create', 'findById', 'findOneAndUpdate']],
  [BloodRequest, ['findById', 'exists', 'findOneAndUpdate']],
  [Donor, ['findById', 'updateOne']],
  [User, ['findOne']],
  [Notification, ['create', 'find', 'countDocuments', 'findOneAndUpdate']],
]) {
  for (const method of methods) originals.set(`${model.modelName}.${method}`, [model, method, model[method]]);
}

auth.requireAuth = (req, res, next) => {
  const identity = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const users = {
    patient: { _id: new mongoose.Types.ObjectId('aaaaaaaaaaaaaaaaaaaaaaaa'), role: 'PATIENT' },
    donor: { _id: new mongoose.Types.ObjectId('bbbbbbbbbbbbbbbbbbbbbbbb'), role: 'DONOR' },
    other: { _id: new mongoose.Types.ObjectId('cccccccccccccccccccccccc'), role: 'PATIENT' },
    admin: { _id: new mongoose.Types.ObjectId('dddddddddddddddddddddddd'), role: 'ADMIN' },
  };
  if (!users[identity]) return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } });
  req.user = users[identity];
  return next();
};

const appointmentId = new mongoose.Types.ObjectId('eeeeeeeeeeeeeeeeeeeeeeee');
const requestId = new mongoose.Types.ObjectId('ffffffffffffffffffffffff');
const donorProfileId = new mongoose.Types.ObjectId('999999999999999999999999');
const donorUser = { _id: new mongoose.Types.ObjectId('bbbbbbbbbbbbbbbbbbbbbbbb'), name: 'Test Donor' };
const patientUser = { _id: new mongoose.Types.ObjectId('aaaaaaaaaaaaaaaaaaaaaaaa'), name: 'Test Patient' };
let notifications = [];
let donorAvailabilityUpdate = null;
let requestReopened = false;
let appointmentRecord;

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use('/requests', require('../src/routes/requests'));
  app.use('/appointments', require('../src/routes/appointments'));
  app.use('/notifications', require('../src/routes/notifications'));
  return app;
}

function withServer(app, callback) {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, async () => {
      try {
        await callback(`http://127.0.0.1:${server.address().port}`);
        server.close((error) => error ? reject(error) : resolve());
      } catch (error) {
        server.close(() => reject(error));
      }
    });
  });
}

test('appointment API creates for matched owner and donor decline reopens request', async () => {
  notifications = [];
  donorAvailabilityUpdate = null;
  requestReopened = false;
  appointmentRecord = {
    _id: appointmentId, request: requestId, patient: patientUser._id, donor: donorUser._id,
    donorProfile: donorProfileId, scheduledAt: new Date(Date.now() + 3600000),
    location: 'City Hospital', notes: '', status: 'REQUESTED', active: true,
  };

  BloodRequest.findById = async () => ({
    _id: requestId, requester: patientUser._id, status: 'MATCHED', matchedDonor: donorProfileId, hospital: 'City Hospital',
  });
  BloodRequest.exists = async () => true;
  BloodRequest.findOneAndUpdate = async (filter, update) => {
    assert.equal(String(filter.matchedDonor), String(donorProfileId));
    assert.equal(update.$set.status, 'PENDING');
    assert.equal(update.$set.matchedDonor, null);
    requestReopened = true;
    return { _id: requestId, status: 'PENDING', matchedDonor: null };
  };
  Donor.findById = async () => ({ _id: donorProfileId, user: donorUser._id });
  Donor.updateOne = async (filter, update) => { donorAvailabilityUpdate = update.$set.availability; return { modifiedCount: 1 }; };
  User.findOne = () => ({ select: async () => donorUser });
  Appointment.create = async (data) => { appointmentRecord = { ...data, _id: appointmentId }; return appointmentRecord; };
  Appointment.findById = () => Object.assign({ populate: async () => ({ ...appointmentRecord, patient: patientUser, donor: donorUser }) }, appointmentRecord);
  Appointment.findOneAndUpdate = () => ({ populate: async () => ({ ...appointmentRecord, status: 'DECLINED', active: false, patient: patientUser, donor: donorUser }) });
  Notification.create = async (data) => { notifications.push(data); return data; };

  const app = makeApp();
  await withServer(app, async (base) => {
    const create = await fetch(`${base}/appointments`, {
      method: 'POST',
      headers: { Authorization: 'Bearer patient', 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: String(requestId), scheduledAt: new Date(Date.now() + 3600000).toISOString() }),
    });
    assert.equal(create.status, 201);
    assert.equal((await create.json()).appointment.status, 'REQUESTED');
    assert.equal(notifications.length, 1);
    assert.equal(notifications[0].type, 'APPOINTMENT_REQUESTED');

    const decline = await fetch(`${base}/appointments/${appointmentId}/status`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer donor', 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'DECLINED' }),
    });
    assert.equal(decline.status, 200);
    assert.equal(requestReopened, true);
    assert.equal(donorAvailabilityUpdate, false, 'declining donor must not be immediately rematched');
    assert.equal(notifications.at(-1).type, 'APPOINTMENT_DECLINED');
  });
});


test('cancelling a matched blood request closes its active appointment', async () => {
  notifications = [];
  const matchedRequest = {
    _id: requestId, requester: patientUser._id, patientName: 'Test Patient',
    patientBloodGroup: 'A+', units: 2, hospital: 'City Hospital', city: 'Chennai',
    urgency: 'URGENT', contactPhone: '9876543210', status: 'MATCHED', matchedDonor: donorProfileId,
  };
  BloodRequest.findById = async () => matchedRequest;
  BloodRequest.findOneAndUpdate = async (filter, update) => ({
    ...matchedRequest, status: update.$set.status, matchedDonor: update.$set.matchedDonor || matchedRequest.matchedDonor,
  });
  Donor.findById = () => ({ select: async () => ({ user: donorUser._id }) });
  Appointment.findOneAndUpdate = async (filter, update) => {
    assert.equal(String(filter.request), String(requestId));
    assert.equal(filter.active, true);
    assert.equal(update.$set.status, 'CANCELLED');
    assert.equal(update.$set.active, false);
    return { _id: appointmentId, patient: patientUser._id, donor: donorUser._id };
  };
  Notification.create = async (data) => { notifications.push(data); return data; };

  const app = makeApp();
  await withServer(app, async (base) => {
    const response = await fetch(`${base}/requests/${requestId}/status`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'CANCELLED' }),
    });
    assert.equal(response.status, 200);
    assert.ok(notifications.some((item) => item.type === 'APPOINTMENT_CANCELLED'));
  });
});


test('completing a matched blood request completes appointment and records donor date', async () => {
  notifications = [];
  let donorCompletionUpdate;
  const matchedRequest = {
    _id: requestId, requester: patientUser._id, patientName: 'Test Patient',
    patientBloodGroup: 'A+', units: 2, hospital: 'City Hospital', city: 'Chennai',
    urgency: 'URGENT', contactPhone: '9876543210', status: 'MATCHED', matchedDonor: donorProfileId,
  };
  BloodRequest.findById = async () => matchedRequest;
  BloodRequest.findOneAndUpdate = async (filter, update) => ({ ...matchedRequest, status: update.$set.status });
  Donor.findById = () => ({ select: async () => ({ user: donorUser._id }) });
  Donor.updateOne = async (filter, update) => { donorCompletionUpdate = update.$set; return { modifiedCount: 1 }; };
  Appointment.findOneAndUpdate = async (filter, update) => {
    assert.equal(update.$set.status, 'COMPLETED');
    assert.equal(update.$set.active, false);
    return { _id: appointmentId, patient: patientUser._id, donor: donorUser._id };
  };
  Notification.create = async (data) => { notifications.push(data); return data; };

  const app = makeApp();
  await withServer(app, async (base) => {
    const response = await fetch(`${base}/requests/${requestId}/status`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'COMPLETED' }),
    });
    assert.equal(response.status, 200);
    assert.equal(donorCompletionUpdate.availability, false);
    assert.match(donorCompletionUpdate.lastDonationDate, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(notifications.some((item) => item.type === 'APPOINTMENT_COMPLETED'));
    assert.ok(notifications.some((item) => item.type === 'BLOOD_REQUEST_COMPLETED'));
  });
});

test('notification API scopes reads and read updates to the authenticated recipient', async () => {
  const ownId = new mongoose.Types.ObjectId('aaaaaaaaaaaaaaaaaaaaaaaa');
  const notificationId = new mongoose.Types.ObjectId('121212121212121212121212');
  let queriedFilter;
  let updatedFilter;
  Notification.find = (filter) => {
    queriedFilter = filter;
    return { sort: () => ({ skip: () => ({ limit: () => ({ lean: async () => [] }) }) }) };
  };
  Notification.countDocuments = async () => 0;
  Notification.findOneAndUpdate = async (filter) => {
    updatedFilter = filter;
    return null;
  };
  const app = makeApp();
  await withServer(app, async (base) => {
    const list = await fetch(`${base}/notifications`, { headers: { Authorization: 'Bearer patient' } });
    assert.equal(list.status, 200);
    assert.equal(String(queriedFilter.recipient), String(ownId));

    const mark = await fetch(`${base}/notifications/${notificationId}/read`, {
      method: 'PATCH', headers: { Authorization: 'Bearer patient' },
    });
    assert.equal(mark.status, 404);
    assert.equal(String(updatedFilter.recipient), String(ownId));
    assert.equal(String(updatedFilter._id), String(notificationId));
  });
});

// Restore module methods so this test file cannot leak mocks to other tests.
test('restore model and auth methods', () => {
  auth.requireAuth = originalAuth;
  for (const [model, method, original] of originals.values()) model[method] = original;
});
