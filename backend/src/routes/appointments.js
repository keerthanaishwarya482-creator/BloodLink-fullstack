const express = require('express');
const mongoose = require('mongoose');
const Appointment = require('../models/Appointment');
const BloodRequest = require('../models/BloodRequest');
const Donor = require('../models/Donor');
const User = require('../models/User');
const { requireAuth } = require('../middleware/auth');
const { sendError } = require('../utils/http');
const { createAppointmentSchema, appointmentStatusSchema, appointmentQuerySchema } = require('../validation/appointmentSchemas');
const { canTransitionAppointmentStatus } = require('../utils/appointmentPolicy');
const { notifyUsers } = require('../utils/notificationService');

const router = express.Router();

function isParticipant(appointment, user) {
  return String(appointment.patient) === String(user._id) || String(appointment.donor) === String(user._id);
}

function publicAppointment(item) {
  return {
    id: item._id,
    requestId: item.request,
    patient: item.patient && item.patient.name ? { id: item.patient._id, name: item.patient.name } : item.patient,
    donor: item.donor && item.donor.name ? { id: item.donor._id, name: item.donor.name } : item.donor,
    scheduledAt: item.scheduledAt,
    location: item.location,
    notes: item.notes,
    status: item.status,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

const participantPopulate = [
  { path: 'patient', select: 'name' },
  { path: 'donor', select: 'name' },
];

router.post('/', requireAuth, async (req, res, next) => {
  try {
    if (req.user.role !== 'PATIENT') return sendError(res, 403, 'FORBIDDEN', 'Only patients can request an appointment.');
    const parsed = createAppointmentSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid appointment details.', parsed.error.issues.slice(0, 10));

    const request = await BloodRequest.findById(parsed.data.requestId);
    if (!request) return sendError(res, 404, 'REQUEST_NOT_FOUND', 'Blood request was not found.');
    if (String(request.requester) !== String(req.user._id)) return sendError(res, 403, 'FORBIDDEN', 'You can only schedule an appointment for your own request.');
    if (request.status !== 'MATCHED' || !request.matchedDonor) return sendError(res, 409, 'REQUEST_NOT_MATCHED', 'A donor must be matched before scheduling an appointment.');

    const donorProfile = await Donor.findById(request.matchedDonor);
    if (!donorProfile) return sendError(res, 409, 'DONOR_NOT_FOUND', 'The matched donor profile is no longer available.');
    const donorUser = await User.findOne({ _id: donorProfile.user, role: 'DONOR', status: 'ACTIVE' }).select('_id name');
    if (!donorUser) return sendError(res, 409, 'DONOR_UNAVAILABLE', 'The matched donor account is not active.');

    const appointment = await Appointment.create({
      request: request._id,
      patient: req.user._id,
      donor: donorUser._id,
      donorProfile: donorProfile._id,
      scheduledAt: new Date(parsed.data.scheduledAt),
      location: parsed.data.location || request.hospital,
      notes: parsed.data.notes || '',
      status: 'REQUESTED',
      active: true,
    });

    // Recheck the parent request after insertion to avoid leaving a live
    // appointment behind if the request was cancelled/unmatched concurrently.
    const stillMatched = await BloodRequest.exists({
      _id: request._id, status: 'MATCHED', matchedDonor: donorProfile._id,
    });
    if (!stillMatched) {
      await Appointment.updateOne({ _id: appointment._id, active: true }, {
        $set: { status: 'CANCELLED', active: false },
      });
      return sendError(res, 409, 'REQUEST_NO_LONGER_MATCHED', 'The blood request changed while the appointment was being created. Refresh and try again.');
    }

    await notifyUsers([donorUser._id], {
      type: 'APPOINTMENT_REQUESTED',
      title: 'New donation appointment request',
      message: 'A patient has requested an appointment for a matched blood request.',
      resourceType: 'APPOINTMENT',
      resourceId: appointment._id,
    });

    const populated = await Appointment.findById(appointment._id).populate(participantPopulate);
    return res.status(201).json({ message: 'Appointment request created.', appointment: publicAppointment(populated) });
  } catch (error) {
    if (error && error.code === 11000) return sendError(res, 409, 'APPOINTMENT_ALREADY_ACTIVE', 'An active appointment already exists for this blood request.');
    return next(error);
  }
});

router.get('/', requireAuth, async (req, res, next) => {
  try {
    if (!['PATIENT', 'DONOR', 'ADMIN'].includes(req.user.role)) return sendError(res, 403, 'FORBIDDEN', 'You cannot view appointments.');
    const parsed = appointmentQuerySchema.safeParse(req.query);
    if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid appointment query.', parsed.error.issues.slice(0, 10));
    const { page, limit, status } = parsed.data;
    const filter = req.user.role === 'ADMIN' ? {} : { [req.user.role === 'PATIENT' ? 'patient' : 'donor']: req.user._id };
    if (status) filter.status = status;
    const [items, total] = await Promise.all([
      Appointment.find(filter).populate(participantPopulate).sort({ scheduledAt: 1 }).skip((page - 1) * limit).limit(limit),
      Appointment.countDocuments(filter),
    ]);
    return res.status(200).json({ appointments: items.map(publicAppointment), pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { return next(error); }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return sendError(res, 400, 'INVALID_ID', 'Appointment ID is invalid.');
    const item = await Appointment.findById(req.params.id).populate(participantPopulate);
    if (!item) return sendError(res, 404, 'APPOINTMENT_NOT_FOUND', 'Appointment was not found.');
    if (req.user.role !== 'ADMIN' && !isParticipant(item, req.user)) return sendError(res, 404, 'APPOINTMENT_NOT_FOUND', 'Appointment was not found.');
    return res.status(200).json({ appointment: publicAppointment(item) });
  } catch (error) { return next(error); }
});

router.patch('/:id/status', requireAuth, async (req, res, next) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return sendError(res, 400, 'INVALID_ID', 'Appointment ID is invalid.');
    const parsed = appointmentStatusSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid appointment status.', parsed.error.issues.slice(0, 10));

    const current = await Appointment.findById(req.params.id);
    if (!current) return sendError(res, 404, 'APPOINTMENT_NOT_FOUND', 'Appointment was not found.');
    const isPatient = String(current.patient) === String(req.user._id);
    const isDonor = String(current.donor) === String(req.user._id);
    if (!canTransitionAppointmentStatus(current.status, parsed.data.status, req.user.role, isPatient, isDonor)) {
      return sendError(res, 403, 'STATUS_TRANSITION_FORBIDDEN', 'You are not allowed to make this appointment status change.');
    }

    const terminal = ['DECLINED', 'CANCELLED', 'COMPLETED'].includes(parsed.data.status);

    // A donor decline (or administrator cancellation) releases the reservation
    // and reopens the request so another eligible donor can be matched. A
    // patient cancellation leaves the match intact so the patient can reschedule.
    const releaseMatch = parsed.data.status === 'DECLINED' ||
      (parsed.data.status === 'CANCELLED' && req.user.role === 'ADMIN');
    if (releaseMatch) {
      const reopened = await BloodRequest.findOneAndUpdate(
        { _id: current.request, status: 'MATCHED', matchedDonor: current.donorProfile },
        { $set: { status: 'PENDING', matchedDonor: null } },
        { new: true, runValidators: true }
      );
      if (!reopened) return sendError(res, 409, 'REQUEST_ALREADY_UPDATED', 'The matched blood request changed. Refresh and try again.');
      await Donor.updateOne(
        { _id: current.donorProfile },
        { $set: { availability: parsed.data.status === 'DECLINED' ? false : true } }
      );
    }

    const updated = await Appointment.findOneAndUpdate(
      { _id: current._id, status: current.status },
      { $set: { status: parsed.data.status, active: terminal ? false : true } },
      { new: true, runValidators: true }
    ).populate(participantPopulate);
    if (!updated) return sendError(res, 409, 'APPOINTMENT_ALREADY_UPDATED', 'This appointment changed. Refresh and try again.');

    const notificationType = {
      CONFIRMED: 'APPOINTMENT_CONFIRMED',
      DECLINED: 'APPOINTMENT_DECLINED',
      CANCELLED: 'APPOINTMENT_CANCELLED',
      COMPLETED: 'BLOOD_REQUEST_COMPLETED',
    }[parsed.data.status];
    const recipients = req.user.role === 'ADMIN'
      ? [current.patient, current.donor]
      : [isDonor ? current.patient : current.donor];
    await notifyUsers(recipients, {
      type: notificationType,
      title: `Appointment ${parsed.data.status.toLowerCase()}`,
      message: parsed.data.status === 'COMPLETED'
        ? 'The donation appointment has been completed.'
        : `The donation appointment has been ${parsed.data.status.toLowerCase()}.`,
      resourceType: 'APPOINTMENT',
      resourceId: current._id,
    });

    return res.status(200).json({ message: 'Appointment updated.', appointment: publicAppointment(updated) });
  } catch (error) { return next(error); }
});

module.exports = router;
