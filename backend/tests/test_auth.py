from base64 import urlsafe_b64encode
from datetime import UTC, datetime, timedelta

import jwt
import pytest
from argon2 import PasswordHasher
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.core.config import get_settings
from app.db.session import get_session
from app.main import app
from app.models import User

TEST_JWT_SECRET = "test-only-key-for-isolated-auth-tests"
PASSWORD = "correct horse battery staple"
USER = {"name": "Ada", "email": "  ADA@Example.com ", "password": PASSWORD}


@pytest.fixture
def auth_client(db_session, monkeypatch):
    monkeypatch.setenv("JWT_SECRET", TEST_JWT_SECRET)
    get_settings.cache_clear()
    app.dependency_overrides[get_session] = lambda: db_session
    try:
        with TestClient(app) as client:
            yield client
    finally:
        app.dependency_overrides.pop(get_session)
        get_settings.cache_clear()


def test_register_normalizes_email_and_stores_only_argon2_hash(auth_client, db_session):
    response = auth_client.post("/api/auth/register", json=USER)

    assert response.status_code == 201
    user = db_session.scalar(select(User))
    assert response.json() == {
        "id": user.id,
        "name": "Ada",
        "email": "ada@example.com",
        "role": "user",
    }
    assert user.password_hash.startswith("$argon2id$")
    assert PasswordHasher().verify(user.password_hash, PASSWORD)
    assert PASSWORD not in response.text
    assert user.password_hash not in response.text


@pytest.mark.parametrize(
    "invalid",
    [
        {"email": "invalid"},
        {"password": "short-pw"},
        {"name": "   "},
        {"name": "Ada\x00"},
        {"role": "admin"},
    ],
)
def test_registration_rejects_bad_input_without_echoing_password(
    auth_client, db_session, invalid
):
    payload = USER | invalid
    response = auth_client.post("/api/auth/register", json=payload)

    assert response.status_code == 422
    assert payload["password"] not in response.text
    assert db_session.scalar(select(User)) is None


@pytest.mark.parametrize("email", ["ada@example.com", "  AdA@EXAMPLE.com  "])
def test_registration_rejects_duplicate_normalized_email(
    auth_client, db_session, email
):
    assert auth_client.post("/api/auth/register", json=USER).status_code == 201
    duplicate = auth_client.post("/api/auth/register", json=USER | {"email": email})

    assert duplicate.status_code == 409
    assert duplicate.json() == {"detail": "Email is already registered."}
    assert len(db_session.scalars(select(User)).all()) == 1


def test_login_returns_signed_short_lived_access_token(auth_client):
    assert auth_client.post("/api/auth/register", json=USER).status_code == 201
    response = auth_client.post(
        "/api/auth/login", json={"email": USER["email"], "password": PASSWORD}
    )

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    claims = jwt.decode(body["access_token"], TEST_JWT_SECRET, algorithms=["HS256"])
    assert claims["sub"] == str(body["user"]["id"])
    assert 0 < claims["exp"] - claims["iat"] <= 3600
    assert set(body["user"]) == {"id", "name", "email", "role"}
    assert PASSWORD not in response.text


@pytest.mark.parametrize(
    ("email", "password"),
    [
        ("ada@example.com", "incorrect password"),
        ("unknown@example.com", PASSWORD),
        ("ada\x00@example.com", PASSWORD),
    ],
)
def test_login_rejects_bad_credentials_generically(auth_client, email, password):
    assert auth_client.post("/api/auth/register", json=USER).status_code == 201
    response = auth_client.post(
        "/api/auth/login", json={"email": email, "password": password}
    )

    assert response.status_code == 401
    assert response.json() == {"detail": "Invalid email or password."}


@pytest.fixture
def protected_client(auth_client, db_session):
    from app.api.dependencies import AdminUser, CurrentUser

    probe = FastAPI()

    @probe.get("/current")
    def current(user: CurrentUser):
        return {"id": user.id, "role": user.role}

    @probe.get("/admin")
    def admin(user: AdminUser):
        return {"id": user.id, "role": user.role}

    probe.dependency_overrides[get_session] = lambda: db_session
    with TestClient(probe) as client:
        yield client


def sign_token(subject, *, expired=False, omit=None, **extra):
    now = datetime.now(UTC)
    claims = {
        "sub": str(subject),
        "iat": now - timedelta(minutes=2),
        "exp": now + timedelta(minutes=-1 if expired else 5),
        **extra,
    }
    if omit:
        del claims[omit]
    return jwt.encode(claims, TEST_JWT_SECRET, algorithm="HS256")


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.parametrize(
    "scenario",
    [
        "missing",
        "invalid",
        "expired",
        "tampered",
        "no-exp",
        "no-iat",
        "no-sub",
        "unknown",
        "invalid-sub",
        "invalid-exp",
    ],
)
def test_current_user_rejects_invalid_authentication(
    protected_client, db_session, scenario
):
    user = User(name="Ada", email="ada@example.com", password_hash="unused")
    db_session.add(user)
    db_session.commit()
    header, _, signature = sign_token(user.id).split(".")
    altered = (
        urlsafe_b64encode(b'{"sub":"999","iat":0,"exp":4102444800}')
        .decode()
        .rstrip("=")
    )
    token = {
        "missing": None,
        "invalid": "not-a-jwt",
        "expired": sign_token(user.id, expired=True),
        "tampered": f"{header}.{altered}.{signature}",
        "no-exp": sign_token(user.id, omit="exp"),
        "no-iat": sign_token(user.id, omit="iat"),
        "no-sub": sign_token(user.id, omit="sub"),
        "unknown": sign_token(user.id + 100),
        "invalid-sub": sign_token("not-a-user-id"),
        "invalid-exp": sign_token(user.id, exp="4102444800"),
    }[scenario]
    response = protected_client.get("/current", headers=bearer(token) if token else {})

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


@pytest.mark.parametrize(("role", "expected"), [("admin", 200), ("user", 403)])
def test_admin_access_uses_database_role(protected_client, db_session, role, expected):
    user = User(name="Ada", email="ada@example.com", password_hash="unused", role=role)
    db_session.add(user)
    db_session.commit()
    headers = bearer(sign_token(user.id, role="admin"))
    current = protected_client.get("/current", headers=headers)
    assert current.json() == {"id": user.id, "role": role}

    response = protected_client.get("/admin", headers=headers)
    assert response.status_code == expected


def test_admin_cli_creates_admin_with_hidden_password(db_session, monkeypatch, capsys):
    from app.cli import create_admin

    monkeypatch.setattr(create_admin.sys.stdin, "isatty", lambda: True)
    monkeypatch.setattr(create_admin, "getpass", lambda prompt: PASSWORD)
    monkeypatch.setattr(create_admin, "get_session_factory", lambda: lambda: db_session)

    assert create_admin.main(["--name", "Ada", "--email", "ADA@example.com"]) == 0
    user = db_session.scalar(select(User))
    assert user.email == "ada@example.com"
    assert user.role == "admin"
    assert PasswordHasher().verify(user.password_hash, PASSWORD)
    assert PASSWORD not in capsys.readouterr().out
