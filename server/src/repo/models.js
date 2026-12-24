import mongoose from 'mongoose';

const { Schema } = mongoose;
const paisa = {
  type: Number, required: true, min: 0,
  validate: { validator: Number.isInteger, message: '{PATH} must be a whole number of paisa' }
};

/* ---------- users (PHP: users table) ---------- */
const userSchema = new Schema({
  username: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^[a-z0-9_.-]{3,24}$/ },
  displayName: { type: String, required: true, trim: true, minlength: 2, maxlength: 30 },
  passwordHash: { type: String, required: true } // bcrypt hash, never the password
}, { timestamps: true });

/* ---------- trips + embedded members (PHP: trips + members tables) ---------- */
const memberSchema = new Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 20 },
  userId: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // null = guest without an account
  role: { type: String, enum: ['leader', 'member', 'viewer'], required: true, default: 'member' }
});
const tripSchema = new Schema({
  title: { type: String, required: true, trim: true, minlength: 3, maxlength: 80 },
  budgetPaisa: { ...paisa, required: false, default: 0 },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  members: {
    type: [memberSchema],
    validate: [
      { validator: v => v.length >= 1 && v.length <= 25, message: 'A trip needs 1 to 25 members' },
      { validator: v => v.some(m => m.role === 'leader'), message: 'A trip needs at least one leader' }
    ]
  }
}, { timestamps: true });
tripSchema.index({ 'members.userId': 1 });

/* ---------- expenses + embedded shares (PHP: expenses + expense_shares tables) ---------- */
const shareSchema = new Schema({
  member: { type: Schema.Types.ObjectId, required: true },
  paisa
}, { _id: false });
const expenseSchema = new Schema({
  tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true },
  description: { type: String, required: true, trim: true, minlength: 3, maxlength: 60 },
  amountPaisa: { ...paisa, min: 1 },
  currency: { type: String, enum: ['PKR', 'USD', 'AED', 'SAR', 'GBP', 'EUR'], default: 'PKR' },
  originalPaisa: { ...paisa, min: 1 },
  paidBy: { type: Schema.Types.ObjectId, required: true },
  date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  category: { type: String, required: true, enum: ['Food', 'Travel', 'Stay', 'Leisure', 'Utilities', 'Shopping', 'Emergency'] },
  splitMode: { type: String, required: true, enum: ['equal', 'exact', 'percent', 'shares'] },
  shares: {
    type: [shareSchema],
    validate: [
      { validator: v => v.length > 0, message: 'At least one share is required' },
      // the same rule as the PHP version: shares must add up to the bill
      { validator: function (v) { return v.reduce((s, x) => s + x.paisa, 0) === this.amountPaisa; }, message: 'Shares must add up to the total' }
    ]
  },
  note: { type: String, trim: true, maxlength: 120, default: '' },
  edited: { type: Boolean, default: false },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  deletedAt: { type: Date, default: null } // soft delete so Undo works (PHP: deleted_at)
}, { timestamps: true });
expenseSchema.index({ tripId: 1, deletedAt: 1, date: -1 });

/* ---------- settlements: NEW in Assignment 3 (pending -> confirmed / rejected) ---------- */
const settlementSchema = new Schema({
  tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
  from: { type: Schema.Types.ObjectId, required: true },
  to: { type: Schema.Types.ObjectId, required: true },
  amountPaisa: { ...paisa, min: 1 },
  status: { type: String, enum: ['pending', 'confirmed', 'rejected'], default: 'pending' },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  resolvedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  resolvedAt: { type: Date, default: null }
}, { timestamps: true });

/* ---------- activity log (PHP: activity_log table) ---------- */
const activitySchema = new Schema({
  tripId: { type: Schema.Types.ObjectId, ref: 'Trip', required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  message: { type: String, required: true, maxlength: 200 }
}, { timestamps: { createdAt: true, updatedAt: false } });

export const User = mongoose.models.User || mongoose.model('User', userSchema);
export const Trip = mongoose.models.Trip || mongoose.model('Trip', tripSchema);
export const Expense = mongoose.models.Expense || mongoose.model('Expense', expenseSchema);
export const Settlement = mongoose.models.Settlement || mongoose.model('Settlement', settlementSchema);
export const Activity = mongoose.models.Activity || mongoose.model('Activity', activitySchema);
