# Short Links API

[![CI](https://github.com/Sandeep-Lodhi/short-links-api/actions/workflows/ci.yml/badge.svg)](https://github.com/Sandeep-Lodhi/short-links-api/actions/workflows/ci.yml)

A URL shortener REST API built with Node.js, Express 5 and MongoDB. Users sign in, create short links, and see how many times each link was opened. Admins manage users and can remove any link.

I built it to show how I structure a backend service: validation at the edge, one error handler, tests that run against a real database engine, and a container setup that starts with one command.

## Features

- **Auth:** register and login with JWT access tokens (15 minutes) and refresh tokens (7 days)
- **Refresh-token rotation:** a refresh token works once; only its SHA-256 hash is stored
- **Roles:** `user` and `admin`; the role is never taken from the request body
- **Links:** create with a generated code or your own alias, optional expiry date, update, delete
- **Redirect:** `GET /:code` sends a 302 and counts the click with one atomic update
- **List:** pagination, sorting by date or clicks, and text search
- **CSV import:** upload up to 500 links in one file; bad rows are reported with their line number
- **Rate limiting:** per IP address on auth routes, per user on write routes
- **Validation:** every body, query and URL parameter is checked with Joi
- **Operations:** health check, graceful shutdown, Docker image that runs as a non-root user

## Tech stack

| Part | Technology |
|---|---|
| Runtime | Node.js 22+ (ES modules) |
| Framework | Express 5 |
| Database | MongoDB with Mongoose 8 |
| Auth | jsonwebtoken, bcryptjs |
| Validation | Joi |
| Security | helmet, cors, express-rate-limit |
| Upload | multer (in memory) |
| Tests | Node.js test runner, supertest, mongodb-memory-server |
| Delivery | Docker, Docker Compose, GitHub Actions |

## Quick start with Docker

You need Docker. Create a `.env` file with a secret, then start the API and MongoDB:

```bash
echo "JWT_SECRET=$(node -e "console.log(require('crypto').randomBytes(48).toString('hex'))")" > .env
docker compose up --build
```

The API is on http://localhost:5000. Check it with `curl http://localhost:5000/health`.

## Run without Docker

You need Node.js 22 or newer and a running MongoDB.

```bash
npm install
cp .env.example .env    # then set JWT_SECRET (at least 32 characters)
npm run dev
```

### Environment variables

| Name | Required | Default | Purpose |
|---|---|---|---|
| `MONGO_URI` | Yes | | MongoDB connection string |
| `JWT_SECRET` | Yes | | Signing key, at least 32 characters |
| `PORT` | No | `5000` | Port the server listens on |
| `ACCESS_TOKEN_TTL` | No | `15m` | Lifetime of an access token |
| `REFRESH_TOKEN_DAYS` | No | `7` | Lifetime of a refresh token |
| `CORS_ORIGINS` | No | none | Comma-separated list of allowed browser origins |
| `BASE_URL` | No | request host | Public address used to build short URLs |
| `TRUST_PROXY` | No | `0` | Number of reverse proxies in front of the app |
| `AUTH_RATE_LIMIT` | No | `10` | Auth requests per IP address in 15 minutes |
| `WRITE_RATE_LIMIT` | No | `30` | Link-creating requests per user in 1 minute |

The app stops at start-up with a clear message if a required value is missing.

## API

All `/api/links` and `/api/admin` routes need the header `Authorization: Bearer <accessToken>`.

### Auth

| Method | Route | Body | Result |
|---|---|---|---|
| POST | `/api/auth/register` | `name`, `email`, `password` | 201 with the user and both tokens |
| POST | `/api/auth/login` | `email`, `password` | 200 with the user and both tokens |
| POST | `/api/auth/refresh` | `refreshToken` | 200 with a new pair of tokens |
| POST | `/api/auth/logout` | `refreshToken` | 204 |
| GET | `/api/auth/me` | | 200 with the signed-in user |

### Links

| Method | Route | Body or query | Result |
|---|---|---|---|
| POST | `/api/links` | `url`, optional `alias`, optional `expiresAt` | 201 with the link and its `shortUrl` |
| POST | `/api/links/import` | form field `file` (CSV of `url,alias`) | 201 with created links and row errors |
| GET | `/api/links` | `page`, `limit` (max 100), `sort`, `search` | 200 with one page of your links |
| GET | `/api/links/:id` | | 200 with one link |
| PATCH | `/api/links/:id` | `url` and/or `expiresAt` | 200 with the updated link |
| DELETE | `/api/links/:id` | | 204 |
| GET | `/:code` | | 302 to the long URL, 404 if unknown, 410 if expired |

`sort` is one of `createdAt`, `-createdAt`, `clicks`, `-clicks`.

### Admin

| Method | Route | Body or query | Result |
|---|---|---|---|
| GET | `/api/admin/users` | `page`, `limit` | 200 with one page of users |
| PATCH | `/api/admin/users/:id/role` | `role` (`user` or `admin`) | 200 with the user |
| DELETE | `/api/admin/links/:id` | | 204 |

To create the first admin, register an account and run `npm run make-admin -- you@example.com`.

### Errors

Every error has the same shape. Validation errors also list the fields.

```json
{
  "message": "Validation failed",
  "errors": [{ "field": "email", "message": "\"email\" must be a valid email" }]
}
```

| Status | Meaning |
|---|---|
| 400 | Invalid input |
| 401 | Missing, invalid or expired token; wrong email or password |
| 403 | Signed in, but the role is not allowed |
| 404 | Not found (also returned for a link that belongs to someone else) |
| 409 | Email or alias already in use |
| 410 | The short link has expired |
| 429 | Rate limit reached |

### Example

```bash
# Register and keep the access token
TOKEN=$(curl -s -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Asha","email":"asha@example.com","password":"password123"}' \
  | node -pe "JSON.parse(require('fs').readFileSync(0)).accessToken")

# Create a short link
curl -s -X POST http://localhost:5000/api/links \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"url":"https://nodejs.org/en/docs","alias":"node-docs"}'

# Follow it
curl -i http://localhost:5000/node-docs
```

## Tests

```bash
npm test
```

33 tests run against an in-memory MongoDB, so no database needs to be installed. The first run downloads the MongoDB binary. The tests cover auth, token rotation, ownership checks, pagination, the click counter under parallel requests, CSV import, admin rules and the rate limiter.

## Project structure

```
src/
  app.js            Builds the Express app (no listening, so tests can use it)
  server.js         Connects to MongoDB, starts the server, handles shutdown
  config/           Environment variables and database connection
  models/           User, Link, RefreshToken
  routes/           Route definitions with their middleware
  controllers/      Request handlers
  middleware/       Authentication, roles, validation, rate limits, error handler
  validations/      Joi schemas
  utils/            Tokens, short codes, CSV parsing, AppError
scripts/            make-admin
tests/              API tests
```

## Design decisions

- **A missing link and someone else's link both return 404.** A 403 would confirm that the id exists.
- **Login gives one message for a wrong password and an unknown email,** and compares against a dummy hash when the email is unknown, so the response does not reveal which emails are registered.
- **Clicks are counted with `$inc` in a single `findOneAndUpdate`.** Reading the number and writing it back would lose clicks when two requests arrive together.
- **Lists sort by the chosen field and then by `_id`.** Without a second key, rows with equal values can move between pages.
- **Search text is escaped before it is used in a regular expression,** so user input cannot run an expensive pattern.
- **Short codes leave out look-alike characters** (`0`/`O`, `1`/`l`/`I`). A code clash is retried with a new code; an alias clash returns 409.
- **Changing a user's role deletes their refresh tokens.** Access tokens carry the role, so the old role can last at most 15 minutes.

## Limits and next steps

- Rate-limit counters are kept in memory, so they are per process. Running several instances needs a shared store such as Redis.
- The redirect reads MongoDB on every request. A Redis cache in front of it is the next step for high traffic.
- The CSV parser does not support quoted fields.
- A changed role takes effect when the current access token expires (up to 15 minutes).

## License

MIT
