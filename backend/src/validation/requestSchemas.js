const { z } = require('zod');
const { isValidYmd } = require('../utils/blood');

const neededBySchema = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'neededBy must use YYYY-MM-DD format.')
  .refine(isValidYmd, 'neededBy must be a real calendar date.')
  .refine((value) => value >= new Date().toISOString().slice(0, 10), 'neededBy cannot be in the past.')
  .optional();

const createRequestSchema = z.object({
  units: z.number().int().min(1).max(10),
  hospital: z.string().trim().min(2).max(150),
  hospitalLocation: z.string().trim().min(2).max(240).optional(),
  city: z.string().trim().min(2).max(85),
  urgency: z.enum(['NORMAL', 'URGENT', 'CRITICAL']),
  contactPhone: z.string().trim().regex(/^\+?[0-9]{7,15}$/),
  neededBy: neededBySchema,
  notes: z.string().trim().max(500).optional(),
}).strict();


const guestCreateRequestSchema = z.object({
  patientName: z.string().trim().min(2).max(100),
  patientBloodGroup: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']),
  units: z.number().int().min(1).max(10),
  hospital: z.string().trim().min(2).max(150),
  hospitalLocation: z.string().trim().min(2).max(240),
  city: z.string().trim().min(2).max(85),
  urgency: z.enum(['NORMAL', 'URGENT', 'CRITICAL']),
  contactPhone: z.string().trim().regex(/^\+?[0-9]{7,15}$/),
  neededBy: neededBySchema,
  notes: z.string().trim().max(500).optional(),
}).strict();

const statusSchema = z.object({
  status: z.enum(['MATCHED', 'COMPLETED', 'CANCELLED']),
  matchedDonorId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
}).strict().superRefine((data, ctx) => {
  if (data.status === 'MATCHED' && !data.matchedDonorId) {
    ctx.addIssue({ code: 'custom', path: ['matchedDonorId'], message: 'Select an eligible donor to match this request.' });
  }
  if (data.status !== 'MATCHED' && data.matchedDonorId) {
    ctx.addIssue({ code: 'custom', path: ['matchedDonorId'], message: 'matchedDonorId is only allowed when status is MATCHED.' });
  }
});

const matchQuerySchema = z.object({
  requestId: z.string().regex(/^[a-f\d]{24}$/i),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}).strict();

module.exports = { createRequestSchema, guestCreateRequestSchema, statusSchema, matchQuerySchema };
