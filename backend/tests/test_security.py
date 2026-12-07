import io
import json

import httpx
import pytest
import respx
from fastapi.testclient import TestClient
from PIL import Image

from app.main import app
from app.passwords import hash_password, password_problem, verify_password
from app.security import ip_limiter, login_limiter

BASE = "https://test.supabase.co"
ADMIN = {"uuid": "6f1c0e3e-1111-4c0b-9a52-000000000001", "name": "Manju", "email": "manju@example.com"}
PW = "Silk-Thread-2026"


@pytest.fixture()
def db(monkeypatch):
    login_limiter._hits.clear()
    ip_limiter._hits.clear()
    async def never_breached(pw):
        return False
    monkeypatch.setattr("app.admin.admins.is_breached", never_breached)
    with respx.mock(base_url=BASE, assert_all_called=False) as m:
        h, pepper_id = hash_password(PW)
        state = {"row": dict(ADMIN, password=h, pepper_id=pepper_id, session_version=1), "events": []}

        def admin_rows(request):
            q = dict(request.url.params)
            if q.get("email") == f"eq.{ADMIN['email']}" or q.get("uuid") == f"eq.{ADMIN['uuid']}" or not (q.get("email") or q.get("uuid")):
                row = state["row"]
                cols = q.get("select", "*").split(",")
                return httpx.Response(200, json=[{k: v for k, v in row.items() if q.get("select") in (None, "*") or k in cols}])
            return httpx.Response(200, json=[])

        def admin_update(request):
            state["row"].update(json.loads(request.content))
            return httpx.Response(200, json=[state["row"]])

        def events_get(request):   # emulate: email/ip_hash eq, ok is false, at gte
            q = dict(request.url.params)
            rows = [e for e in state["events"] if not e["ok"]
                    and (("email" not in q) or q["email"] == f"eq.{e['email']}")
                    and (("ip_hash" not in q) or q["ip_hash"] == f"eq.{e['ip_hash']}")]
            return httpx.Response(200, json=[{"at": e["at"]} for e in rows][: int(q.get("limit", 1000))])

        def events_post(request):
            from datetime import datetime, timezone
            e = json.loads(request.content)
            e["at"] = datetime.now(timezone.utc).isoformat()
            state["events"].append(e)
            return httpx.Response(201, json=[e])

        m.get("/rest/v1/admin").mock(side_effect=admin_rows)
        m.patch("/rest/v1/admin").mock(side_effect=admin_update)
        m.get("/rest/v1/admin_login_events").mock(side_effect=events_get)
        m.post("/rest/v1/admin_login_events").mock(side_effect=events_post)
        m.delete("/rest/v1/admin_login_events").mock(return_value=httpx.Response(200, json=[]))
        m.state = state
        yield m


def login(c, pw=PW, email=ADMIN["email"]):
    return c.post("/api/auth/admin/login", json={"email": email, "password": pw})


def test_argon2id_hash_is_salted_and_peppered(monkeypatch):
    monkeypatch.setattr("app.passwords.settings", type("S", (), {"admin_pepper": "p" * 40})())
    a, pa = hash_password(PW)
    b, _ = hash_password(PW)
    assert a != b and a.startswith("$argon2id$v=19$m=65536,t=3,p=4$") and pa == "p1"
    assert verify_password(PW, a, pa) == (True, False)
    assert verify_password("wrong", a, pa) == (False, False)
    assert verify_password(PW, None) == (False, False)
    # the same hash is useless without the pepper (a stolen database alone can't be guessed against)
    monkeypatch.setattr("app.passwords.settings", type("S", (), {"admin_pepper": "q" * 40})())
    assert verify_password(PW, a, pa) == (False, False)


def test_old_bcrypt_hash_still_works_and_asks_for_upgrade():
    import bcrypt
    old = bcrypt.hashpw(PW.encode(), bcrypt.gensalt(4)).decode()
    assert verify_password(PW, old) == (True, True)
    assert verify_password("wrong", old) == (False, False)


def test_password_rules():
    assert password_problem("short") and password_problem("aaaaaaaaaaaaaaaa")
    assert password_problem("manju-loves-silk", "manju@example.com")       # contains the email name
    assert not password_problem(PW) and not password_problem("four calm silk threads")   # passphrases are fine


def test_login_success_sets_httponly_cookie_and_hides_hash(db):
    c = TestClient(app)
    r = login(c)
    assert r.status_code == 200, r.text
    assert "password" not in r.text and r.json()["admin"]["email"] == ADMIN["email"]
    set_cookie = r.headers.get_list("set-cookie")
    assert any(h.startswith("ns_admin=") and "HttpOnly" in h and "SameSite=strict" in h for h in set_cookie)
    me = c.get("/api/auth/admin/me")
    assert me.status_code == 200 and me.json()["admin"]["name"] == "Manju"


def test_wrong_password_and_unknown_email_look_the_same(db):
    c = TestClient(app)
    a, b = login(c, pw="nope"), login(c, email="ghost@example.com")
    assert a.status_code == b.status_code == 401 and a.json() == b.json()


def test_rate_limit_after_five_failures(db):
    c = TestClient(app)
    for _ in range(5):
        assert login(c, pw="bad").status_code == 401
    r = login(c)  # even the right password is blocked for a while
    assert r.status_code == 429 and "Retry-After" in r.headers


def test_admin_api_requires_session(db):
    assert TestClient(app).get("/api/admin/admins").status_code == 401


def test_csrf_required_for_changes(db):
    c = TestClient(app)
    csrf = login(c).json()["csrf"]
    db.post("/rest/v1/collections").mock(return_value=httpx.Response(201, json=[{"id": 1}]))
    db.get("/rest/v1/collections").mock(return_value=httpx.Response(200, json=[]))
    body = {"slug": "new-mood", "name": "New mood"}
    assert c.post("/api/admin/collections", json=body).status_code == 403
    assert c.post("/api/admin/collections", json=body, headers={"X-CSRF-Token": "forged"}).status_code == 403
    assert c.post("/api/admin/collections", json=body, headers={"X-CSRF-Token": csrf}).status_code == 201


def test_admin_list_never_returns_password(db):
    c = TestClient(app)
    login(c)
    r = c.get("/api/admin/admins")
    assert r.status_code == 200 and "password" not in r.text and "$2b$" not in r.text


def test_new_admin_password_is_hashed(db):
    c = TestClient(app)
    csrf = login(c).json()["csrf"]
    seen = {}

    def capture(request):
        seen.update(json.loads(request.content))
        return httpx.Response(201, json=[{"uuid": "u2", "name": "B", "email": "b@example.com", "created_at": "now", "password": seen["password"]}])
    db.post("/rest/v1/admin").mock(side_effect=capture)
    h = {"X-CSRF-Token": csrf}
    assert c.post("/api/admin/admins", json={"name": "B", "email": "b@example.com", "password": "weak"}, headers=h).status_code == 422
    r = c.post("/api/admin/admins", json={"name": "B", "email": "B@Example.com", "password": "An0ther-Strong!"}, headers=h)
    assert r.status_code == 201 and "password" not in r.json()
    assert seen["email"] == "b@example.com" and seen["password"].startswith("$argon2id$") and "An0ther" not in seen["password"]


def test_upload_reencodes_image_and_rejects_fakes(db):
    c = TestClient(app)
    csrf = login(c).json()["csrf"]
    up = db.post(url__regex=r"/storage/v1/object/media/.*").mock(return_value=httpx.Response(200, json={"Key": "x"}))
    img = Image.new("RGB", (3000, 1000), (180, 20, 40))
    buf = io.BytesIO()
    img.save(buf, "JPEG")
    r = c.post("/api/admin/uploads", files={"file": ("saree.jpg", buf.getvalue(), "image/jpeg")}, data={"folder": "sarees"}, headers={"X-CSRF-Token": csrf})
    assert r.status_code == 201, r.text
    j = r.json()
    assert j["path"].endswith(".webp") and j["width"] == 2400 and up.called
    assert up.calls.last.request.content[:4] == b"RIFF"   # stored as WebP, not the original bytes
    bad = c.post("/api/admin/uploads", files={"file": ("evil.jpg", b"<script>alert(1)</script>", "image/jpeg")}, data={"folder": "sarees"}, headers={"X-CSRF-Token": csrf})
    assert bad.status_code == 415
    path = c.post("/api/admin/uploads", files={"file": ("a.jpg", buf.getvalue(), "image/jpeg")}, data={"folder": "../../etc"}, headers={"X-CSRF-Token": csrf})
    assert path.status_code == 422


def test_settings_validation(db):
    c = TestClient(app)
    csrf = login(c).json()["csrf"]
    db.post("/rest/v1/site_settings").mock(return_value=httpx.Response(201, json=[{}]))
    h = {"X-CSRF-Token": csrf}
    assert c.put("/api/admin/settings/sale", json={"pct": 95}, headers=h).status_code == 422
    assert c.put("/api/admin/settings/sale", json={"pct": 15, "label": "Festive"}, headers=h).status_code == 200
    assert c.put("/api/admin/settings/reels", json=[{"video": "javascript:alert(1)"}], headers=h).status_code == 422
    assert c.put("/api/admin/settings/secret", json={}, headers=h).status_code == 404


def test_security_headers(db):
    r = TestClient(app).get("/api/health")
    assert r.headers["X-Frame-Options"] == "DENY" and "frame-ancestors 'none'" in r.headers["Content-Security-Policy"]
    assert r.headers["Cache-Control"] == "no-store"


def test_admin_adds_customer_with_name(db):
    c = TestClient(app)
    csrf = login(c).json()["csrf"]
    uid = "a0d2bfb9-97b0-4c96-bef6-96f6f59e2d92"
    db.get("/rest/v1/customers").mock(return_value=httpx.Response(200, json=[]))
    created = db.post("/auth/v1/admin/users").mock(return_value=httpx.Response(200, json={"id": uid}))
    db.patch("/rest/v1/customers").mock(return_value=httpx.Response(200, json=[{"uuid": uid, "name": "Abhinav", "email": "a@example.com", "phone": "98765 43210"}]))
    body = {"name": " Abhinav ", "email": "A@Example.com", "phone": "98765 43210", "password": "Thread-2026"}
    r = c.post("/api/admin/customers", json=body, headers={"X-CSRF-Token": csrf})
    assert r.status_code == 201 and r.json()["name"] == "Abhinav" and "password" not in r.text
    sent = json.loads(created.calls.last.request.content)
    assert sent["email"] == "a@example.com" and sent["email_confirm"] is True and sent["user_metadata"]["full_name"] == "Abhinav"
    assert c.post("/api/admin/customers", json={**body, "email": "nope"}, headers={"X-CSRF-Token": csrf}).status_code == 422


def test_customer_history_needs_admin_and_valid_id(db):
    assert TestClient(app).get("/api/admin/customers/a0d2bfb9-97b0-4c96-bef6-96f6f59e2d92").status_code == 401
    c = TestClient(app)
    login(c)
    assert c.get("/api/admin/customers/not-a-uuid").status_code == 404


def test_other_emails_failing_do_not_lock_the_admin_out(db):
    c = TestClient(app)
    for i in range(8):   # e.g. customers mistyping on the shop login page, all from the same address
        assert login(c, pw="wrong-password", email=f"customer{i}@example.com").status_code == 401
    assert login(c).status_code == 200


def test_login_refuses_when_server_is_not_configured(db, monkeypatch):
    import app.admin.auth as auth_mod
    class Bad:
        def problems(self):
            return ["SESSION_SECRET must be at least 32 characters"]
    monkeypatch.setattr(auth_mod, "settings", Bad())
    r = login(TestClient(app))
    assert r.status_code == 503 and "SESSION_SECRET" in r.json()["detail"] and "x" * 10 not in r.text


def test_bcrypt_is_upgraded_to_argon2id_on_sign_in(db):
    import bcrypt
    db.state["row"].update(password=bcrypt.hashpw(PW.encode(), bcrypt.gensalt(4)).decode(), pepper_id=None)
    assert login(TestClient(app)).status_code == 200
    assert db.state["row"]["password"].startswith("$argon2id$") and db.state["row"]["last_login_at"]


def test_lockout_is_shared_through_the_database(db):
    for _ in range(5):
        assert login(TestClient(app), pw="bad").status_code == 401
    login_limiter._hits.clear(); ip_limiter._hits.clear()       # a different server copy has empty memory…
    r = login(TestClient(app))                                  # …but the database remembers
    assert r.status_code == 429 and len([e for e in db.state["events"] if not e["ok"]]) == 5
    assert all(len(e["ip_hash"]) == 32 and "." not in e["ip_hash"] for e in db.state["events"])   # no raw IPs


def test_password_change_signs_out_other_sessions(db):
    a, b = TestClient(app), TestClient(app)
    csrf = login(a).json()["csrf"]
    login(b)
    new = "a-brand-new-silk-passphrase"
    r = a.patch(f"/api/admin/admins/{ADMIN['uuid']}", json={"password": new, "current_password": PW}, headers={"X-CSRF-Token": a.cookies.get("ns_csrf") or csrf})
    assert r.status_code == 200, r.text
    assert b.get("/api/auth/admin/me").status_code == 401        # the other device is signed out
    assert a.get("/api/auth/admin/me").status_code == 200        # this browser got a fresh session
    assert db.state["row"]["session_version"] == 2 and "argon2" not in r.text and '"password"' not in r.text
