import User from '../models/User.js';
import Link from '../models/Link.js';
import RefreshToken from '../models/RefreshToken.js';
import AppError from '../utils/AppError.js';

export const listUsers = async (req, res) => {
  const { page, limit } = req.valid.query;
  const [users, total] = await Promise.all([
    User.find().sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit),
    User.countDocuments(),
  ]);
  res.json({ page, limit, total, totalPages: Math.ceil(total / limit), users });
};

export const changeRole = async (req, res) => {
  const { id } = req.valid.params;
  const { role } = req.valid.body;
  // An admin cannot remove their own admin role, so the system always keeps at least one admin.
  if (id === req.user.id && role !== 'admin') throw new AppError(400, 'You cannot remove your own admin role');

  const user = await User.findByIdAndUpdate(id, { role }, { new: true, runValidators: true });
  if (!user) throw new AppError(404, 'User not found');
  // Old sessions carry the old role, so the user has to sign in again.
  await RefreshToken.deleteMany({ user: id });
  res.json({ user });
};

export const deleteAnyLink = async (req, res) => {
  const link = await Link.findByIdAndDelete(req.valid.params.id);
  if (!link) throw new AppError(404, 'Link not found');
  res.status(204).end();
};
