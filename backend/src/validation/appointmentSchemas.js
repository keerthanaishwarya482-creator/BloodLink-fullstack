const { z } = require('zod');
const { isValidYmd } = require('../utils/blood');

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'A valid ID is required.');
const scheduledAt = z.string()
  .min(20)
  .refine((value) => /(?:Z|[+-]\d{2}:\d{2})$/.test(value) && !Number.isNaN(Date.parse(value)) && isValidYmd(value.slice(0, 10)), 'scheduledAt must be a valid ISO date-time with a timezone and real calendar date.')
  .refine((value) => Date.parse(value) > Date.now(), 'scheduledAt must be in the future.');

const createAppointmentSchema = z.object({
  requestId: objectId,
  scheduledAt,
  location: z.string().trim().min(2).max(150).optional(),
  notes: z.string().trim().max(500).optional(),
}).strict();

const appointmentStatusSchema = z.object({
  status: z.enum(['CONFIRMED', 'DECLINED', 'CANCELLED']),
}).strict();

const appointmentQuerySchema = z.object({
  status: z.enum(['REQUESTED', 'CONFIRMED', 'DECLINED', 'CANCELLED', 'COMPLETED']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}).strict();

module.exports = { createAppointmentSchema, appointmentStatusSchema, appointmentQuerySchema };
