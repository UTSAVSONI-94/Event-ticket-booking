import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError


@pytest.fixture
def cors_client(monkeypatch):
    from app.main import create_app

    monkeypatch.setenv(
        "CORS_ALLOWED_ORIGINS", '["http://localhost:5173","https://tickets.example"]'
    )
    with TestClient(create_app()) as client:
        yield client


def preflight(client, origin, method="POST"):
    return client.options(
        "/api/events/1/book",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": method,
            "Access-Control-Request-Headers": "authorization,content-type",
        },
    )


@pytest.mark.parametrize("origin", ["http://localhost:5173", "https://tickets.example"])
def test_explicit_origins_allow_browser_bearer_requests(cors_client, origin):
    response = preflight(cors_client, origin)
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == origin
    assert {"authorization", "content-type"} <= set(
        response.headers["access-control-allow-headers"].lower().split(", ")
    )
    assert "access-control-allow-credentials" not in response.headers

    authenticated_route = cors_client.get("/api/events", headers={"Origin": origin})
    assert authenticated_route.status_code == 401
    assert authenticated_route.headers["access-control-allow-origin"] == origin


def test_unlisted_origin_and_unused_method_are_denied(cors_client):
    denied = preflight(cors_client, "https://tickets.example.attacker.test")
    assert denied.status_code == 400
    assert "access-control-allow-origin" not in denied.headers
    assert (
        preflight(cors_client, "https://tickets.example", method="PATCH").status_code
        == 400
    )


def test_empty_allowlist_disables_cross_origin_access(monkeypatch):
    from app.main import create_app

    monkeypatch.setenv("CORS_ALLOWED_ORIGINS", "[]")
    with TestClient(create_app()) as client:
        response = client.get("/health", headers={"Origin": "https://tickets.example"})
    assert response.status_code == 200
    assert "access-control-allow-origin" not in response.headers


@pytest.mark.parametrize(
    "value",
    [
        '["*"]',
        '["https://*.example.test"]',
        '["https://tickets.example/path"]',
        '["null"]',
    ],
)
def test_cors_configuration_rejects_non_origins(monkeypatch, value):
    from app.main import create_app

    monkeypatch.setenv("CORS_ALLOWED_ORIGINS", value)
    with pytest.raises(ValidationError):
        create_app()
