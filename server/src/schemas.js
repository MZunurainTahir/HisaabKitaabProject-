import { z } from 'zod';
import { CATEGORIES, CURRENCIES, GROUP_CATEGORIES, SPLIT_MODES } from './lib/money.js';
import { ROLES } from './lib/permissions.js';

const text = (min, max) => z.string().trim().min(min).max(max);
const uuid = z.string().uuid('Invalid id format');

export const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/\d/, 'Password must include at least one number')
  .regex(/[^A-Za-z0-9\s]/, 'Password must include at least one special character');

export function validateDobString(dob, minAge = 13) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) return 'Date of birth must be in YYYY-MM-DD format';
  const [y, m, d] = dob.split('-').map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  if (
    Number.isNaN(parsed.getTime())
    || parsed.getUTCFullYear() !== y
    || parsed.getUTCMonth() !== m - 1
    || parsed.getUTCDate() !== d
  ) {
    return 'Please enter a valid calendar date of birth';
  }
  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (parsed > todayUtc) return 'Date of birth cannot be in the future';
  const cutoff = new Date(Date.UTC(now.getUTCFullYear() - minAge, now.getUTCMonth(), now.getUTCDate()));
  if (parsed > cutoff) return `You must be at least ${minAge} years old to register`;
  if (y < 1900) return 'Please enter a valid year of birth';
  return null;
}

const dobSchema = z.string().trim().superRefine((val, ctx) => {
  const err = validateDobString(val, 13);
  if (err) ctx.addIssue({ code: z.ZodIssueCode.custom, message: err });
});

const namePartSchema = z
  .string()
  .trim()
  .min(2, 'Must be at least 2 characters')
  .max(40, 'Must be at most 40 characters')
  .regex(/^[\p{L}][\p{L}\s'-]*$/u, 'May only contain letters, spaces, hyphens, or apostrophes');

export const registerSchema = z.object({
  firstName: namePartSchema,
  lastName: namePartSchema,
  email: z.string().trim().toLowerCase().email('Please enter a valid email address').max(120),
  password: strongPasswordSchema,
  confirmPassword: z.string().min(1, 'Please confirm your password').max(72),
  dob: dobSchema,
  termsAccepted: z.literal(true, { errorMap: () => ({ message: 'You must accept the Terms of Service & Privacy Policy' }) }),
  captchaToken: z.string().min(1, 'Security CAPTCHA is required'),
  captchaAnswer: z.union([z.string(), z.number()]).optional()
}).strict().superRefine((data, ctx) => {
  if (data.password !== data.confirmPassword) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['confirmPassword'], message: 'Passwords do not match' });
  }
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address').max(120),
  password: z.string().min(1, 'Password is required').max(72),
  rememberMe: z.boolean().optional().default(false),
  captchaToken: z.string().min(1, 'Security CAPTCHA is required'),
  captchaAnswer: z.union([z.string(), z.number()]).optional()
}).strict();

export const profileUpdateSchema = z.object({
  firstName: namePartSchema.optional(),
  lastName: namePartSchema.optional(),
  dob: dobSchema.optional(),
  avatarUrl: z.string().trim().max(500).nullable().optional(),
  defaultCurrency: z.enum(CURRENCIES).optional(),
  theme: z.enum(['light', 'dark']).optional()
}).strict().refine(v => Object.keys(v).length > 0, 'Nothing to update');

export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(72),
  newPassword: strongPasswordSchema,
  confirmPassword: z.string().min(1, 'Please confirm your new password').max(72)
}).strict().superRefine((data, ctx) => {
  if (data.newPassword !== data.confirmPassword) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['confirmPassword'], message: 'Passwords do not match' });
  }
  if (data.currentPassword === data.newPassword) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['newPassword'], message: 'New password must differ from current password' });
  }
});

export const groupCreateSchema = z.object({
  title: text(3, 80),
  description: z.string().trim().max(240).optional().default(''),
  category: z.enum(GROUP_CATEGORIES).optional().default('Trips'),
  currency: z.enum(CURRENCIES).optional().default('PKR'),
  budget: z.union([z.string(), z.number()]).optional(),
  demo: z.boolean().optional()
}).strict();

export const groupUpdateSchema = z.object({
  title: text(3, 80).optional(),
  description: z.string().trim().max(240).optional(),
  category: z.enum(GROUP_CATEGORIES).optional(),
  budget: z.union([z.string(), z.number()]).optional(),
  archived: z.boolean().optional()
}).strict().refine(v => Object.keys(v).length > 0, 'Nothing to update');

export const memberCreateSchema = z.object({
  name: z.string().trim().min(2).max(24),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address').max(120).optional().or(z.literal('')),
  role: z.enum(ROLES).optional()
}).strict();

export const memberUpdateSchema = z.object({ role: z.enum(ROLES) }).strict();

export const expenseSchema = z.object({
  description: z.string().trim(),
  amount: z.union([z.string(), z.number()]),
  currency: z.enum(CURRENCIES).default('PKR'),
  paidBy: uuid,
  date: z.string(),
  category: z.enum(CATEGORIES),
  note: z.string().trim().max(240).optional().default(''),
  splitMode: z.enum(SPLIT_MODES).default('equal'),
  participants: z.array(uuid).min(1).max(30),
  values: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
  receiptUrl: z.string().trim().max(500).nullable().optional()
}).strict();

export const settlementSchema = z.object({
  from: uuid,
  to: uuid,
  amountPaisa: z.number().int().positive(),
  note: z.string().trim().max(200).optional().default('')
}).strict();

export const expenseQuerySchema = z.object({
  q: z.string().trim().max(60).optional(),
  category: z.enum(CATEGORIES).optional(),
  payer: uuid.optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  minAmount: z.coerce.number().min(0).optional(),
  maxAmount: z.coerce.number().min(0).optional(),
  status: z.enum(['active', 'deleted']).optional().default('active'),
  sort: z.enum(['date_desc', 'date_asc', 'amount_desc', 'amount_asc']).optional().default('date_desc'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20)
});
