# Putting NOOLSAREE'S online with Vercel

The project has two parts that must **both** run on Vercel:

| Part | Folder | What it does |
|---|---|---|
| storefront | `frontend/` | The website people see (React) |
| backend | `backend/` | Admin sign-in, admin panel, uploads, invoices (Python / FastAPI) |

`vercel.json` (in the top folder) tells Vercel to run both, and sends every `/api/...` address
to the backend. Vercel only reads it when the project is set up as **Services** — if the project's
Root Directory is `frontend`, only the website is built and admin sign-in answers **404**.

## 1. Project settings (once)

Vercel → your project → **Settings → Build and Deployment**

- **Root Directory**: leave it **empty** (the top folder, where `vercel.json` is) — *not* `frontend`
- **Framework Preset**: **Services**

## 2. Secret settings for the backend (once)

Vercel → **Settings → Environment Variables** — add these for *Production* and *Preview*.
Copy the values from `backend\.env` on your computer. Never put them in the code or in git.

| Name | Value |
|---|---|
| `SUPABASE_URL` | `https://hhndxhyxphmrvfdfrzon.supabase.co` |
| `SUPABASE_SECRET_KEY` | the `sb_secret_…` key from `backend\.env` |
| `SESSION_SECRET` | the long random text from `backend\.env` |
| `ADMIN_PEPPER` | the value `scripts/add_pepper.py` printed — must be **the same** as in `backend\.env` |

(`COOKIE_SECURE` is switched on automatically on Vercel.)

## 3. Deploy

Push the code — Vercel builds both parts:

```
git add -A
git commit -m "Run the admin backend on Vercel"
git push
```

## 4. Check it works

Open **https://noolsaree.vercel.app/api/health** — you should see `{"ok":true,"configured":true}`.

- `404 NOT_FOUND` → step 1 isn't applied (Root Directory / Framework Preset), redeploy after changing it
- `"configured":false` → a value from step 2 is missing; add it and redeploy

Then sign in at **https://noolsaree.vercel.app/admin/login**.

## 5. Supabase emails (once)

Supabase → **Authentication → URL Configuration**

- **Site URL**: `https://noolsaree.vercel.app` (or your own domain later)
- **Redirect URLs**: add `https://noolsaree.vercel.app/**`

Confirmation and password-reset emails then open the live site instead of `localhost`.

## Notes

- Uploads: Vercel limits one request to about 4.5 MB. The admin panel shrinks big photos in the
  browser before uploading, and sends videos straight to Supabase Storage with a one-time link,
  so both work on Vercel.
- The local version still works as before: `start.sh` (or running `uvicorn` in `backend/`).
