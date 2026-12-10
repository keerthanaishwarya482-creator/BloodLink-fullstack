const { z } = require('zod');

const notificationQuerySchema = z.object({
  unreadOnly: z.enum(['true', 'false']).optional().transform((value) => value === 'true'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}).strict();

module.exports = { notificationQuerySchema };
