# NOOLSAREE'S — security rules

What protects the shop, and what to keep doing. Code: `backend/app/` (server), `vercel.json` (website headers).

## Admin passwords
- Stored only as **Argon2id** hashes (RFC 9106 settings) with a random salt **and a pepper** (`ADMIN_PEPPER`,
  kept in the server environment, never in the database). Old bcrypt hashes upgrade automatically at sign-in.
- Rules: at least 12 characters (passphrases welcome), not containing the email name, and not found in known
  data breaches (checked with Have I Been Pwned without sending the password).
- Change it under Admin → Settings → My account. That signs out every other device.

## Brute force & rate limits (shared across all server copies, stored in Supabase)
| What | Limit |
|---|---|
| Wrong admin passwords, per email | 5 per 15 min → 15-minute pause; 15 in a day → 1-hour pause |
| Admin sign-in requests, per visitor | 20 per 5 min |
| Any API request, per visitor | 300 per 5 min |
| Admin changes, per admin | 120 per 5 min |
| Uploads, per admin | 40 per 10 min |

Visitors' IP addresses are only stored as keyed hashes. Failed and successful sign-ins are logged in `admin_login_events`.

## Sessions & cookie theft
- The session cookie is `HttpOnly` (scripts can't read it), `Secure`, `SameSite=Strict` and uses the `__Host-` prefix
  on https (only this exact site can set or read it).
- Every session is also recorded in `admin_sessions`, so it can be **ended on the server**: sign-out, "sign out this
  device", "sign out everywhere" and password changes make a copied cookie useless immediately.
- A session only works **in the browser it was opened in**; a cookie copied into another browser is rejected and the
  session is ended. Sessions end after **30 minutes of inactivity** and after 8 hours in any case.

## CSRF (forged requests from other sites)
- Every change needs the CSRF token that is sealed inside the signed session (a page on another site can't read it).
- Requests whose `Origin` / `Sec-Fetch-Site` show they come from another site are refused before anything else.
- Changes must be sent as JSON (or a file upload), which plain HTML forms on other sites can't produce.

## Path traversal & uploads
- Uploaded files get random names chosen by the server (`folder/YYYY/MM/<32 hex>.webp|mp4|webm`); only paths of
  exactly that shape can be listed or deleted.
- Saved image addresses must be a plain path under `assets/` or a file in this project's own Supabase bucket —
  no `..`, no other websites, no `javascript:`.
- The server only serves files inside the built website folder; dot-files, `..`, backslashes and encoded tricks are refused.
- Images are decoded and re-encoded (EXIF/GPS removed, decompression bombs refused); videos are checked by content.

## Strict request rules
- Only this site's hostnames are answered (`ALLOWED_HOSTS`; add your own domain there when you have one).
- JSON bodies ≤ 256 KB, uploads ≤ 13 MB, wrong content types refused, `Content-Length` required.
- Security headers on every page: Content-Security-Policy (no outside scripts), HSTS, `X-Frame-Options: DENY`,
  `nosniff`, Referrer-Policy, Permissions-Policy, Cross-Origin-Opener-Policy.
- Admin tables (`admin`, sessions, events, rate limits, audit log) have row security forced on and no access for
  browsers at all; only the server's secret key can reach them.

## Audit trail
Every admin change (who, what, when, result) is recorded in `admin_audit_log`. Request contents and passwords are never logged.

## Keep doing
- Keep `backend/.env` out of git (it is in `.gitignore`) and never share screenshots of it or of typed passwords.
- Same `ADMIN_PEPPER` locally and on Vercel; if it is lost, reset the admin password with `scripts/create_admin.py`.
- In Supabase → Authentication, for customers: turn on **leaked password protection** (if your plan offers it),
  set a **minimum password length of 8+**, and consider **CAPTCHA** (Cloudflare Turnstile) for sign-up/sign-in.
- Run the tests before deploying: `python -m pytest -q` in `backend/`.
