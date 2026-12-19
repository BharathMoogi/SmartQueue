import dotenv from 'dotenv';

dotenv.config();

/**
 * Reads and validates required environment variables for server startup.
 * Throws a descriptive Error if any required variable is missing or invalid.
 */
export function loadEnv() {
  const errors = [];

  const nodeEnv = process.env.NODE_ENV || 'development';
  const rawPort = process.env.PORT || '5000';
  const port = Number(rawPort);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    errors.push(`PORT must be an integer between 1 and 65535 (received "${rawPort}")`);
  }

  const mongoUri = process.env.MONGODB_URI?.trim();
  if (!mongoUri) {
    errors.push('MONGODB_URI is required. Copy server/.env.example to server/.env and set a valid MongoDB URI.');
  }

  const jwtSecret = process.env.JWT_SECRET?.trim();
  if (!jwtSecret) {
    errors.push('JWT_SECRET is required. Set a strong random secret in server/.env.');
  }

  if (errors.length > 0) {
    throw new Error(`Environment configuration error:\n- ${errors.join('\n- ')}`);
  }

  return {
    nodeEnv,
    port,
    mongoUri,
    jwtSecret,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN?.trim() || '7d',
    clientUrl: process.env.CLIENT_URL?.trim() || 'http://localhost:5173',
  };
}

export function getJwtConfig() {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw new Error('JWT_SECRET is not configured.');
  }
  return {
    secret,
    expiresIn: process.env.JWT_EXPIRES_IN?.trim() || '7d',
  };
}
