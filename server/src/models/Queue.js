import mongoose from 'mongoose';

export const QUEUE_STATUSES = ['open', 'paused', 'closed'];

const queueSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Queue name is required'],
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    prefix: {
      type: String,
      required: [true, 'Ticket prefix is required'],
      trim: true,
      uppercase: true,
      minlength: 1,
      maxlength: 6,
    },
    status: {
      type: String,
      enum: QUEUE_STATUSES,
      default: 'open',
      index: true,
    },
    avgServiceTimeSec: {
      type: Number,
      required: true,
      min: 30,
      max: 14400,
      default: 300,
    },
    lastTicketSeq: {
      type: Number,
      default: 0,
      min: 0,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  },
);

const Queue = mongoose.model('Queue', queueSchema);
export default Queue;
