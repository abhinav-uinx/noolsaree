# Branded emails for Supabase Auth

Paste these into **Supabase → Authentication → Emails → Templates**
(project hhndxhyxphmrvfdfrzon). For each template: set the **Subject**, switch the body
to the **Source / HTML** view, paste the whole file, and **Save**.

| Template in Supabase | File | Subject |
|---|---|---|
| Confirm signup | `confirm-signup.html` | Confirm your Noolsaree account ✦ |
| Reset password | `reset-password.html` | Reset your Noolsaree password |
| Magic link | `magic-link.html` | Your Noolsaree sign-in link |
| Change email address | `change-email.html` | Confirm your new Noolsaree email |

Keep the `{{ .SiteURL }}`, `{{ .TokenHash }}`, `{{ .Email }}` and `{{ .NewEmail }}` parts exactly as they are — Supabase fills them in. The buttons open `/auth/confirm` on your own site, where the customer presses a button to confirm (mail scanners that pre-open links can no longer use up the one-time link).

## Make the button open your site
Authentication → URL Configuration:
- **Site URL**: your website address (for now `http://localhost:8000`)
- **Redirect URLs**: add `http://localhost:8000/**` (and your real domain later, e.g. `https://noolsaree.com/**`)

## Sender name
Emails come from "Supabase Auth <noreply@mail.app.supabase.io>" until you set up your own email
sender: Authentication → Emails → **SMTP Settings** (e.g. Resend, Brevo, Zoho, Gmail SMTP).
There you can set the sender to "Noolsaree <care@yourdomain>". The built-in sender also only
sends a few emails per hour, so custom SMTP is needed before going live.
