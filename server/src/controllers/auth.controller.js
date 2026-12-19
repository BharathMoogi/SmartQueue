import { registerUser, loginUser, getUserById } from '../services/auth.service.js';

export async function register(req, res, next) {
  try {
    const result = await registerUser(req.body);
    return res.status(201).json({
      status: 'ok',
      ...result,
    });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const result = await loginUser(req.body);
    return res.status(200).json({
      status: 'ok',
      ...result,
    });
  } catch (err) {
    return next(err);
  }
}

export async function me(req, res, next) {
  try {
    const user = await getUserById(req.user.id);
    return res.status(200).json({
      status: 'ok',
      user,
    });
  } catch (err) {
    return next(err);
  }
}
