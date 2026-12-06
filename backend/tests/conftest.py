import os

os.environ.update(SUPABASE_URL="https://test.supabase.co", SUPABASE_SECRET_KEY="sb_secret_test",
                  SESSION_SECRET="x" * 48, COOKIE_SECURE="false", FRONTEND_DIST="/nonexistent")
