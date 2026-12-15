// Shared test setup: an in-memory MongoDB and small helpers. Import this file before anything from src/.
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';

const mongo = await MongoMemoryServer.create();
process.env.NODE_ENV = 'test';
process.env.MONGO_URI = mongo.getUri();
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-test-secret';
process.env.AUTH_RATE_LIMIT = process.env.AUTH_RATE_LIMIT || '1000';
process.env.WRITE_RATE_LIMIT = process.env.WRITE_RATE_LIMIT || '1000';

const mongoose = (await import('mongoose')).default;
const { createApp } = await import('../src/app.js');
const { connectDB } = await import('../src/config/db.js');
export const User = (await import('../src/models/User.js')).default;
export const Link = (await import('../src/models/Link.js')).default;

await connectDB(process.env.MONGO_URI);
export const app = createApp();
export const api = () => request(app);

export const resetDb = async () => {
  await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
};

export const closeDb = async () => {
  await mongoose.disconnect();
  await mongo.stop();
};

let counter = 0;
// Registers a new user and returns the user with both tokens and a ready Authorization header.
export const registerUser = async (overrides = {}) => {
  counter += 1;
  const body = { name: 'Test User', email: `user${counter}@example.com`, password: 'password123', ...overrides };
  const res = await api().post('/api/auth/register').send(body);
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { ...res.body, password: body.password, auth: { Authorization: `Bearer ${res.body.accessToken}` } };
};

// Registers a user, makes them admin in the database, and signs in again to get an admin token.
export const registerAdmin = async () => {
  const user = await registerUser();
  await User.updateOne({ _id: user.user.id }, { role: 'admin' });
  const res = await api().post('/api/auth/login').send({ email: user.user.email, password: user.password });
  return { ...res.body, auth: { Authorization: `Bearer ${res.body.accessToken}` } };
};
