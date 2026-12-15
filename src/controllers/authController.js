import bcrypt from 'bcryptjs';
import env from '../config/env.js';
import User from '../models/User.js';
import RefreshToken from '../models/RefreshToken.js';
import AppError from '../utils/AppError.js';
import { hashToken, newRefreshToken, signAccessToken } from '../utils/tokens.js';

const DAY_MS = 24 * 60 * 60 * 1000;
// Compared against when the email is unknown, so both cases take about the same time.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

const issueTokens = async (user) => {
  const refreshToken = newRefreshToken();
  await RefreshToken.create({
    user: user.id,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + env.refreshTokenDays * DAY_MS),
  });
  return { accessToken: signAccessToken(user), refreshToken };
};

export const register = async (req, res) => {
  const { name, email, password } = req.valid.body;
  if (await User.exists({ email })) throw new AppError(409, 'An account with this email already exists');

  // The role is never read from the request: every new account is a normal user.
  const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 10) });
  res.status(201).json({ user, ...(await issueTokens(user)) });
};

export const login = async (req, res) => {
  const { email, password } = req.valid.body;
  const user = await User.findOne({ email }).select('+passwordHash');
  const passwordOk = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  // One message for both cases, so the API does not reveal which emails are registered.
  if (!user || !passwordOk) throw new AppError(401, 'Email or password is incorrect');

  res.json({ user, ...(await issueTokens(user)) });
};

// Rotation: a refresh token works once. Using it deletes it and returns a new pair.
export const refresh = async (req, res) => {
  const stored = await RefreshToken.findOneAndDelete({ tokenHash: hashToken(req.valid.body.refreshToken) });
  if (!stored || stored.expiresAt < new Date()) throw new AppError(401, 'Refresh token is invalid or expired');

  const user = await User.findById(stored.user);
  if (!user) throw new AppError(401, 'Refresh token is invalid or expired');
  res.json(await issueTokens(user));
};

export const logout = async (req, res) => {
  await RefreshToken.deleteOne({ tokenHash: hashToken(req.valid.body.refreshToken) });
  res.status(204).end();
};

export const me = async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) throw new AppError(401, 'Account no longer exists');
  res.json({ user });
};
