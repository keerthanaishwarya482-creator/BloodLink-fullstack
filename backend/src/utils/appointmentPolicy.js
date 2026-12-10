const APPOINTMENT_STATUSES = ['REQUESTED', 'CONFIRMED', 'DECLINED', 'CANCELLED', 'COMPLETED'];

function canTransitionAppointmentStatus(currentStatus, nextStatus, actorRole, isPatient, isDonor) {
  if (!APPOINTMENT_STATUSES.includes(currentStatus) || !APPOINTMENT_STATUSES.includes(nextStatus)) return false;

  if (actorRole === 'ADMIN') {
    const adminTransitions = {
      REQUESTED: ['CONFIRMED', 'DECLINED', 'CANCELLED'],
      CONFIRMED: ['CANCELLED'],
      DECLINED: [],
      CANCELLED: [],
      COMPLETED: [],
    };
    return adminTransitions[currentStatus].includes(nextStatus);
  }

  if (isDonor && actorRole === 'DONOR') {
    const donorTransitions = {
      REQUESTED: ['CONFIRMED', 'DECLINED'],
      CONFIRMED: ['CANCELLED'],
      DECLINED: [],
      CANCELLED: [],
      COMPLETED: [],
    };
    return donorTransitions[currentStatus].includes(nextStatus);
  }

  if (isPatient && actorRole === 'PATIENT') {
    return ['REQUESTED', 'CONFIRMED'].includes(currentStatus) && nextStatus === 'CANCELLED';
  }

  return false;
}

module.exports = { APPOINTMENT_STATUSES, canTransitionAppointmentStatus };
