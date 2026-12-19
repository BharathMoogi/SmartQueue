import mongoose from 'mongoose';

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

/**
 * Connects to MongoDB using Mongoose.
 * Uses a 5s server selection timeout so misconfigured or unreachable databases fail fast.
 */
export async function connectDB(mongoUri) {
  if (!mongoUri) {
    throw new Error('Cannot connect to MongoDB: MONGODB_URI is empty.');
  }

  const conn = await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 5000,
  });

  console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  return conn;
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export function getDbStatus() {
  return READY_STATES[mongoose.connection.readyState] || 'unknown';
}
