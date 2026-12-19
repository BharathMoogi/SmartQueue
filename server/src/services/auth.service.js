import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { getJwtConfig } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

const SALT_ROUNDS = 10;

function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

function signAuthToken(user) {
  const { secret, expiresIn } = getJwtConfig();
  return jwt.sign(
    { sub: user._id.toString(), role: user.role },
    secret,
    { expiresIn },
  );
}

function formatUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

/**
 * Registers a new customer account.
 * Public registration always assigns the 'customer' role regardless of input.
 */
export async function registerUser({ name, email, password }) {
  const normalizedEmail = normalizeEmail(email);

  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new AppError('Email is already registered', 409);
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    role: 'customer',
  });

  const token = signAuthToken(user);
  return { user: formatUser(user), token };
}

/**
 * Authenticates an existing user by email and password.
 */
export async function loginUser({ email, password }) {
  const normalizedEmail = normalizeEmail(email);

  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
  if (!user) {
    throw new AppError('Invalid email or password', 401);
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new AppError('Invalid email or password', 401);
  }

  const token = signAuthToken(user);
  return { user: formatUser(user), token };
}

/**
 * Fetches a user profile by ID without exposing passwordHash.
 */
export async function getUserById(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError('User not found', 404);
  }
  return formatUser(user);
}
