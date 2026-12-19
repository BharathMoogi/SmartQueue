import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { getJwtConfig } from '../config/env.js';
import { AppError } from './errorHandler.js';

/**
 * Verifies the Bearer JWT token and attaches the user record to req.user.
 */
export async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Authentication token is required', 401);
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AppError('Authentication token is required', 401);
    }

    const { secret } = getJwtConfig();
    const payload = jwt.verify(token, secret);

    const user = await User.findById(payload.sub);
    if (!user) {
      throw new AppError('User belonging to this token no longer exists', 401);
    }

    req.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
    };

    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Attaches req.user if a Bearer token is present, but allows anonymous requests through.
 */
export async function optionalAuthenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  return authenticate(req, res, next);
}

/**
 * Restricts route access to users with one of the allowed roles.
 */
export function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError('You do not have permission to perform this action', 403));
    }

    return next();
  };
}
