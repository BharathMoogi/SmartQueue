import { z } from 'zod';

export const createQueueSchema = z.object({
  name: z
    .string({ required_error: 'Queue name is required' })
    .trim()
    .min(2, 'Queue name must be at least 2 characters')
    .max(100, 'Queue name must be at most 100 characters'),
  description: z
    .string()
    .trim()
    .max(500, 'Description must be at most 500 characters')
    .optional()
    .default(''),
  prefix: z
    .string({ required_error: 'Ticket prefix is required' })
    .trim()
    .min(1, 'Prefix must be at least 1 character')
    .max(6, 'Prefix must be at most 6 characters')
    .regex(/^[A-Za-z0-9]+$/, 'Prefix must contain only letters or numbers')
    .transform((val) => val.toUpperCase()),
  avgServiceTimeSec: z
    .number()
    .int('Average service time must be an integer')
    .min(30, 'Average service time must be at least 30 seconds')
    .max(14400, 'Average service time must be at most 14400 seconds')
    .optional()
    .default(300),
});

export const joinQueueSchema = z.object({
  customerName: z
    .string({ required_error: 'Customer name is required' })
    .trim()
    .min(2, 'Customer name must be at least 2 characters')
    .max(80, 'Customer name must be at most 80 characters'),
  customerMobile: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s()]{7,20}$/, 'Invalid mobile number format')
    .optional()
    .or(z.literal(''))
    .transform((val) => (val ? val : undefined)),
});
