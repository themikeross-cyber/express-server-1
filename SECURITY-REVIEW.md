# Security review

Cadence is a task app. This repo (`express-server-1`) is the Express API, deployed on Render at `https://cadence-mobile-express1.onrender.com`. The Expo client is the separate repo `cadence-mobile`. This note is the Day 4 security review, written for someone who has not seen either project. It does not include secret values.

## 1. What was checked

### Express API audit

Eleven checks on the API:

1. **Secrets.** The MongoDB connection string, JWT signing secret, OpenWeatherMap key, and Resend key are read from environment variables. They are not written into source files.
2. **Ignored env files.** `.gitignore` lists `.env`, `*.env`, and `atlas-credentials.env`. None of those files are tracked.
3. **Password hashing.** A password is hashed with bcrypt at cost 12 in the User model's save hook before it is stored.
4. **JWT.** Tokens are signed with `process.env.JWT_SECRET` and expire after 1 hour.
5. **CORS.** A browser origin is allowed only when it matches an entry in `CLIENT_URL`. That variable may be a comma-separated list. There is no wildcard. When `CLIENT_URL` is unset, the allowed origin is `http://localhost:8081`.
6. **Auth on task routes.** Every `/tasks` route, and the task-photo upload route, runs `requireAuth`.
7. **Per-user data.** Task reads, updates, and deletes filter on the user id from the token. A task that belongs to someone else gets the same 404 as a task that does not exist.
8. **Input validation.** Login and forgot-password check the email before any user lookup. Task title, done, due date, sort, page, and limit are checked before they are saved or used in a query. A body that is not valid JSON gets 400.
9. **Upload limits.** A task photo must be PNG, JPEG, or WEBP, and must be 5 MB or smaller.
10. **Generic client errors.** The client receives a short fixed message, such as "Invalid data" or "Internal server error". Database and validation details stay on the server.
11. **Request logging.** Access logs record the path without the query string, so a `/verify` or reset link does not write its token into the log.

### Git history

The full history of both repos (every commit, every branch) was scanned for API keys, JWT secrets, MongoDB connection strings, passwords, and committed `.env` or credentials files. The scan reported the commit, file, and type of secret. It did not keep the secret values.

- `express-server-1` (`master` and `account-interests`): no connection strings, JWT secret values, API keys, private keys, or env files. The only password strings are fixture values inside the test files.
- `cadence-mobile` (`master` and `pwa-install`): no matches.

### npm audit

`npm audit` was run in both repos, including a production-only audit (`npm audit --omit=dev`) on the API. Production dependencies have no critical or high findings. Moderate findings are confined to dev and build tooling and are listed under Remaining risks. The one critical finding in the frontend build tools is listed under Found and fixed.

## 2. Attacks tried

`tests/attacks.test.js` was run against the deployed Render API with a dedicated test account. The five cases:

1. **Missing token.** Delete a task with no `Authorization` header. The API returns 401 and the task is still there.
2. **Tampered token.** Change one character of a real token and call the API. The API returns 401. The token is not printed.
3. **Bad task input.** Create a task with no title, a title that is not a string, and a title of 100,000 characters. Each request returns 400, and nothing is saved.
4. **Another user's task id.** Read, update, and delete a random id this account does not own. Each request returns 404.
5. **Oversized and disallowed uploads.** Send a PNG larger than 5 MB, then a plain-text file. Each request returns 400 or 413, and the task's image URL stays empty.

All 5 passed. `tests/live.test.js` passed 5/5 against the same deployed API. `npm test` (local Jest; the live and attack files are excluded) passed 11/11.

## 3. Found and fixed

- `PUT /tasks/:id` loaded the task before it checked the body. Title, done, and due date are now validated first, and the database is read only after those checks pass.
- `POST /login` only checked that email was a string. It now requires a non-empty email, a non-empty password, and a valid email format before the user lookup.
- `POST /forgot-password` did not check the email format. It now uses the same email check as signup.
- Request logs printed user ids and full URLs, including `/verify?token=`. Those lines were removed. Morgan logs the method, path, status, and response time, and the path omits the query string. The process still prints one startup line with the listen port.
- Upload filenames were the task id plus a timestamp, so a URL could be guessed. The stored name is now `crypto.randomUUID()` plus an extension chosen from the file type (`.png`, `.jpg`, or `.webp`).
- The frontend `npm audit` reported 1 critical finding in `cross-spawn`, which is build tooling. `npm audit fix` moved `cross-spawn` to 7.1.2. That audit now reports 0 critical.
- Email verification and password-reset tokens were stored in plain text in MongoDB, so a database leak would expose any unused reset link. They are now stored as SHA-256 hashes. The raw token only exists in the emailed link. Links sent before the change stop working and must be requested again.

## 4. Remaining risks

- Task photos are served as public static files under `/uploads`. Anyone who has the exact URL can view the photo. The filename is a random UUID, so the URL is not derived from the task id. Moving photos to private storage with signed URLs is parked in `cadence-mobile`'s `FUTURE.md`.
- Uploads sit on Render's ephemeral disk. A redeploy or restart deletes them.
- `npm audit` still reports moderate findings in dev and build dependencies only: 18 in this API (Jest, through `glob` and `minimatch`) and 3 in the frontend (Expo, through `minimatch`). Production dependencies have 0 high and 0 critical.
