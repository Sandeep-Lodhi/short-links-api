import env from '../config/env.js';
import Link from '../models/Link.js';
import AppError from '../utils/AppError.js';
import { generateCode } from '../utils/code.js';
import { parseLinksCsv } from '../utils/csv.js';
import { csvRowSchema } from '../validations/linkSchemas.js';

const MAX_IMPORT_ROWS = 500;
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const withShortUrl = (req, link) => {
  const base = env.baseUrl || `${req.protocol}://${req.get('host')}`;
  return { ...link.toJSON(), shortUrl: `${base}/${link.code}` };
};

// Saves a link. With an alias a clash is the caller's mistake (409).
// With a generated code a clash is bad luck, so it tries again with a new code.
const saveLink = async ({ owner, url, alias, expiresAt }) => {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await Link.create({ owner, url, expiresAt, code: alias ?? generateCode() });
    } catch (err) {
      if (err.code !== 11000) throw err;
      if (alias) throw new AppError(409, 'This alias is already taken');
    }
  }
  throw new AppError(503, 'Could not create a short code. Please try again.');
};

// Loads a link and checks that the caller owns it. Someone else's link looks the same as a missing one.
const findOwnLink = async (req) => {
  const link = await Link.findOne({ _id: req.valid.params.id, owner: req.user.id });
  if (!link) throw new AppError(404, 'Link not found');
  return link;
};

export const createLink = async (req, res) => {
  const link = await saveLink({ owner: req.user.id, ...req.valid.body });
  res.status(201).json({ link: withShortUrl(req, link) });
};

export const listLinks = async (req, res) => {
  const { page, limit, sort, search } = req.valid.query;
  const filter = { owner: req.user.id };
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ url: pattern }, { code: pattern }];
  }
  const direction = sort.startsWith('-') ? -1 : 1;
  const field = sort.replace('-', '');

  const [links, total] = await Promise.all([
    // _id is the second sort key, so links with equal values keep a fixed order between pages.
    Link.find(filter).sort({ [field]: direction, _id: direction }).skip((page - 1) * limit).limit(limit),
    Link.countDocuments(filter),
  ]);
  res.json({
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
    links: links.map((link) => withShortUrl(req, link)),
  });
};

export const getLink = async (req, res) => {
  res.json({ link: withShortUrl(req, await findOwnLink(req)) });
};

export const updateLink = async (req, res) => {
  const link = await findOwnLink(req);
  Object.assign(link, req.valid.body);
  await link.save();
  res.json({ link: withShortUrl(req, link) });
};

export const deleteLink = async (req, res) => {
  const link = await findOwnLink(req);
  await link.deleteOne();
  res.status(204).end();
};

// CSV upload of "url,alias" rows. Good rows are saved; bad rows are reported with their line number.
export const importLinks = async (req, res) => {
  if (!req.file) throw new AppError(400, 'Attach a CSV file in the "file" field');
  const rows = parseLinksCsv(req.file.buffer.toString('utf8'));
  if (rows.length === 0) throw new AppError(400, 'The CSV file has no rows');
  if (rows.length > MAX_IMPORT_ROWS) throw new AppError(400, `A file can have at most ${MAX_IMPORT_ROWS} rows`);

  const created = [];
  const errors = [];
  for (const { line, ...row } of rows) {
    const { value, error } = csvRowSchema.validate(row);
    if (error) {
      errors.push({ line, message: error.details[0].message });
      continue;
    }
    try {
      created.push(withShortUrl(req, await saveLink({ owner: req.user.id, ...value })));
    } catch (err) {
      if (!(err instanceof AppError)) throw err;
      errors.push({ line, message: err.message });
    }
  }
  res.status(created.length ? 201 : 400).json({ created: created.length, failed: errors.length, links: created, errors });
};

// Public: GET /:code sends the visitor to the long URL and counts the click.
export const redirect = async (req, res) => {
  // One atomic update, so two clicks at the same moment are both counted.
  const link = await Link.findOneAndUpdate(
    { code: req.params.code, $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] },
    { $inc: { clicks: 1 }, $set: { lastClickedAt: new Date() } }
  );
  if (link) return res.redirect(302, link.url);

  const expired = await Link.exists({ code: req.params.code });
  throw expired ? new AppError(410, 'This link has expired') : new AppError(404, 'Link not found');
};
