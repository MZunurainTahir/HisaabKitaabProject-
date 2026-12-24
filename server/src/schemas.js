import { z } from 'zod';
import { CATEGORIES, RATES, SPLIT_MODES } from './lib/money.js';
import { ROLES } from './lib/permissions.js';

/**
 * Request-body shapes (zod). They check types and presence; business rules such as
 * "percentages must total 100" live in lib/ and throw 422 errors.
 * Because every field must be a string/number, NoSQL operator objects like {"$gt": ""} are rejected.
 */
const text = (min, max) => z.string().trim().min(min).max(max);
const id = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');

export const registerSchema = z.object({
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_.-]{3,24}$/, '3-24 characters: letters, digits, dot, dash or underscore'),
  displayName: text(2, 30),
  password: z.string().min(8, 'At least 8 characters').max(72)
}).strict();

export const loginSchema = z.object({
  username: z.string().trim().toLowerCase().max(24),
  password: z.string().min(1).max(72)
}).strict();

export const tripCreateSchema = z.object({
  title: text(3, 80),
  budget: z.union([z.string(), z.number()]).optional(),
  demo: z.boolean().optional()
}).strict();

export const tripUpdateSchema = z.object({
  title: text(3, 80).optional(),
  budget: z.union([z.string(), z.number()]).optional()
}).strict().refine(v => Object.keys(v).length > 0, 'Nothing to update');

export const memberCreateSchema = z.object({
  name: z.string().trim(),
  username: z.string().trim().toLowerCase().max(24).optional(),
  role: z.enum(ROLES).optional()
}).strict();

export const memberUpdateSchema = z.object({ role: z.enum(ROLES) }).strict();

export const expenseSchema = z.object({
  description: z.string().trim(),
  amount: z.union([z.string(), z.number()]),
  currency: z.enum(Object.keys(RATES)).default('PKR'),
  paidBy: id,
  date: z.string(),
  category: z.enum(CATEGORIES),
  note: z.string().trim().max(500).optional().default(''),
  splitMode: z.enum(SPLIT_MODES).default('equal'),
  participants: z.array(id).min(1).max(25),
  values: z.record(z.string(), z.union([z.string(), z.number()])).optional()
}).strict();

export const settlementSchema = z.object({
  from: id,
  to: id,
  amountPaisa: z.number().int()
}).strict();

export const expenseQuerySchema = z.object({
  q: z.string().trim().max(60).optional(),
  category: z.enum(CATEGORIES).optional(),
  payer: id.optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  sort: z.enum(['date_desc', 'date_asc', 'amount_desc', 'amount_asc']).optional()
});
