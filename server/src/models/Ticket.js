import mongoose from 'mongoose';

export const TICKET_STATUSES = ['waiting', 'serving', 'completed', 'cancelled', 'no_show'];

const ticketSchema = new mongoose.Schema(
  {
    queueId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Queue',
      required: true,
      index: true,
    },
    ticketNumber: {
      type: String,
      required: true,
      trim: true,
    },
    seq: {
      type: Number,
      required: true,
      min: 1,
    },
    customerName: {
      type: String,
      required: [true, 'Customer name is required'],
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    customerMobile: {
      type: String,
      trim: true,
      default: undefined,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: undefined,
    },
    cancelTokenHash: {
      type: String,
      select: false,
      default: undefined,
    },
    status: {
      type: String,
      enum: TICKET_STATUSES,
      default: 'waiting',
      index: true,
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
    calledAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        delete ret.customerMobile;
        delete ret.cancelTokenHash;
        return ret;
      },
    },
  },
);

// Guarantees unique sequence numbers per queue.
ticketSchema.index({ queueId: 1, seq: 1 }, { unique: true });

// Guarantees at most one ticket per queue is in 'serving' status at a time (standalone-safe).
ticketSchema.index(
  { queueId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'serving' },
    name: 'unique_serving_ticket_per_queue',
  },
);

// Prevents duplicate active tickets for the same mobile number in a queue.
ticketSchema.index(
  { queueId: 1, customerMobile: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ['waiting', 'serving'] },
      customerMobile: { $type: 'string' },
    },
    name: 'unique_active_mobile_per_queue',
  },
);

// Prevents duplicate active tickets for the same authenticated user in a queue.
ticketSchema.index(
  { queueId: 1, customerId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ['waiting', 'serving'] },
      customerId: { $type: 'objectId' },
    },
    name: 'unique_active_user_per_queue',
  },
);

const Ticket = mongoose.model('Ticket', ticketSchema);
export default Ticket;
