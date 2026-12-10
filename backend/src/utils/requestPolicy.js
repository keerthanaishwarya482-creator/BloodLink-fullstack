const ALLOWED_STATUSES = ['PENDING', 'MATCHED', 'COMPLETED', 'CANCELLED'];

function canTransitionRequestStatus(currentStatus, nextStatus, actorRole, isOwner) {
  if (!ALLOWED_STATUSES.includes(currentStatus) || !ALLOWED_STATUSES.includes(nextStatus)) {
    return false;
  }

  // A requester may only cancel their own request before a donor is matched.
  if (isOwner && actorRole !== 'ADMIN') {
    return currentStatus === 'PENDING' && nextStatus === 'CANCELLED';
  }

  if (actorRole !== 'ADMIN') return false;

  const transitions = {
    PENDING: ['MATCHED', 'CANCELLED'],
    MATCHED: ['COMPLETED', 'CANCELLED'],
    COMPLETED: [],
    CANCELLED: [],
  };

  return transitions[currentStatus].includes(nextStatus);
}

module.exports = { ALLOWED_STATUSES, canTransitionRequestStatus };
