# NOOLSAREE — Kanchipuram Silk

The complete website for NOOLSAREE: the shop, customer accounts, orders and an admin panel.

| Part | Technology | Folder |
|---|---|---|
| Website (shop + admin panel) | React (Vite) | `frontend/` |
| API for the admin panel | Python (FastAPI) | `backend/` |
| Database, customer sign-in, image storage | Supabase | `database/` |

## First-time setup (Windows)

Install **Python 3.10+** and **Node.js 18+**, then run these commands in Command Prompt from the `noolsaree` folder.

```cmd
cd backend
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe scripts\setup_env.py
cd ..\frontend
npm ci
npm run build
```

The setup script prompts for the **Supabase secret key** and saves it to `backend/.env`. Use the secret key from your project's API Keys settings.

To create the first admin account, replace `admin@example.com` with your admin email. The script asks for the password twice and stores a salted bcrypt hash.

```cmd
cd ..\backend
.venv\Scripts\python.exe scripts\create_admin.py admin@example.com --name "Store Admin"
```

From `backend`, start the website and open **http://localhost:8000**.

```cmd
.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload --reload-dir app
```

Sign in on the normal **Login** page with the admin email and password → you go straight to the
**admin panel** (`/admin`). Customers who sign in stay in the shop.

For frontend live reload, leave the backend running on port 8000 and run `npm run dev` from `frontend` in a second Command Prompt. Open **http://localhost:5173**.

To upload the email logos, run `.venv\Scripts\python.exe scripts\upload_email_logo.py` from `backend` after setup.

## Folder map

```
noolsaree/
├─ start.sh                      macOS / Linux launcher
├─ backend/                      Python API (only the server knows the database secret key)
│  ├─ app/
│  │  ├─ main.py                 app, security headers, serves the built website
│  │  ├─ config.py               settings from backend/.env
│  │  ├─ security.py             bcrypt, admin sessions, CSRF, login rate limit
│  │  ├─ supabase.py             database + storage client
│  │  └─ admin/                  one file per admin area
│  │     ├─ auth.py              admin sign in / out
│  │     ├─ dashboard.py         numbers for the dashboard
│  │     ├─ products.py          sarees: add, edit, delete, prices, discounts, linked ornaments
│  │     ├─ uploads.py           image / video uploads (checked, resized, saved as WebP)
│  │     ├─ collections.py       the "Six Moods" collections
│  │     ├─ orders.py            orders, status, courier, tracking, CSV export
│  │     ├─ complaints.py        complaints (within 2 days of delivery)
│  │     ├─ cancellations.py     cancellation requests
│  │     ├─ customers.py         customer list
│  │     ├─ site_settings.py     homepage text, ticker, sections, sale, reels, WhatsApp
│  │     └─ admins.py            admin accounts
│  ├─ scripts/create_admin.py · scripts/setup_env.py
│  ├─ tests/test_security.py     run: python -m pytest
│  └─ requirements.txt · .env.example
├─ frontend/                     React website
│  ├─ public/assets/
│  │  ├─ images/ bridal · collections · looks · ornaments · pick-a-silk · rack · reels · try-the-look · library
│  │  └─ videos/                 reel videos
│  └─ src/
│     ├─ pages/                  Home (home/), Collections, Product, Login, Cart, Liked, Checkout, Orders
│     ├─ components/             header, footer, logo, password box with eye button, dialogs
│     ├─ lib/store.js            bag, liked, customer sign-in (Supabase)
│     └─ admin/                  the admin panel
│        ├─ AdminApp.jsx · AdminLayout.jsx · AdminLogin.jsx · api.js
│        ├─ dashboard/           overview
│        ├─ sarees/              list + editor (details, price, photos, linked ornaments)
│        ├─ images/              upload saree / ornament / model images and videos
│        ├─ prices/              prices & discounts table + site-wide sale
│        ├─ collections/         collections
│        ├─ orders/              order list + order detail
│        ├─ complaints/ · cancellations/ · customers/
│        ├─ homepage/            hero, ticker, sections, reel videos
│        └─ settings/            admins, contact & WhatsApp, my account (change password)
└─ database/schema.sql           tables, security rules and functions (reference)
```

## Security

- **Admin passwords**: bcrypt (cost 12) with a random salt per password; never stored or logged in plain text.
  Wrong email and wrong password give the same answer in the same time. After 5 wrong tries, sign-in
  pauses for 15 minutes.
- **Admin sessions**: signed token in an HttpOnly, SameSite=Strict cookie (JavaScript can't read it), 8 hours.
  Every change also needs a CSRF token bound to that session. Removing an admin signs them out at once.
- **Secret key** stays in `backend/.env` on the server. The browser only has the public key, and Supabase
  row-level security means customers can see only their own bag, orders and complaints. The `admin` table
  can't be read from the browser at all.
- **Uploads** are checked by decoding the image, resized, stripped of EXIF/GPS data and saved under random
  names. Videos must really be MP4/WebM.
- **Headers**: Content-Security-Policy, X-Frame-Options DENY, nosniff and Referrer-Policy on every response,
  plus HSTS when `COOKIE_SECURE=true`.
- Prices for orders are calculated in the database, not the browser.

## Going live

Run `npm ci` and `npm run build` in `frontend`, then run the backend on a server behind HTTPS and set
`COOKIE_SECURE=true` in `backend/.env`. The backend serves the React site, so one address covers
the shop, `/admin` and `/api`. Never upload `backend/.env` anywhere public.
