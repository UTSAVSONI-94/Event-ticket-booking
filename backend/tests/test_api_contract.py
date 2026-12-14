import pytest
from fastapi.testclient import TestClient

from app.api.dependencies import get_current_user
from app.db.session import get_session
from app.main import app
from app.models import User

API_OPERATIONS = {
    ("post", "/api/auth/register"): (201, 409, 422),
    ("post", "/api/auth/login"): (200, 401, 422),
    ("get", "/api/auth/me"): (200, 401),
    ("post", "/api/events"): (201, 401, 403, 409, 422),
    ("get", "/api/events"): (200, 401),
    ("get", "/api/events/search"): (200, 401, 422),
    ("put", "/api/events/{id}"): (200, 401, 403, 404, 409, 422),
    ("delete", "/api/events/{id}"): (204, 401, 403, 404, 409, 422),
    ("post", "/api/events/{id}/book"): (201, 401, 404, 409, 422),
    ("post", "/api/events/{id}/add-seats"): (200, 401, 403, 404, 409, 422),
    ("get", "/api/bookings/me"): (200, 401),
    ("post", "/api/bookings/{id}/cancel"): (200, 401, 403, 404, 409, 422),
}


def test_openapi_matches_backend_routes_and_runtime_error_contract():
    schema = app.openapi()
    paths = schema["paths"]
    assert {
        (method, path)
        for path, operations in paths.items()
        if path.startswith("/api/")
        for method in operations
    } == set(API_OPERATIONS)
    [bearer] = schema["components"]["securitySchemes"].values()
    assert (bearer["type"], bearer["scheme"]) == ("http", "bearer")

    for (method, path), statuses in API_OPERATIONS.items():
        operation = paths[path][method]
        protected = path not in {"/api/auth/register", "/api/auth/login"}
        assert bool(operation.get("security")) == protected
        responses = operation["responses"]
        assert set(responses) == {str(status) for status in statuses}
        if "{id}" in path:
            [parameter] = [
                item for item in operation["parameters"] if item["in"] == "path"
            ]
            assert (
                parameter["name"],
                parameter["required"],
                parameter["schema"]["type"],
            ) == ("id", True, "integer")
        if "401" in responses:
            assert "WWW-Authenticate" in responses["401"]["headers"]
        for status in statuses[1:]:
            model = responses[str(status)]["content"]["application/json"]["schema"][
                "$ref"
            ]
            assert model.rsplit("/", 1)[-1] == (
                "ValidationErrorResponse" if status == 422 else "ErrorResponse"
            )

    assert "content" not in paths["/api/events/{id}"]["delete"]["responses"]["204"]
    schemas = schema["components"]["schemas"]
    assert set(schemas["ValidationIssue"]["properties"]) == {"loc", "msg", "type"}
    assert set(schemas["PublicUser"]["properties"]) == {"id", "name", "email", "role"}
    assert set(schemas["AccessToken"]["properties"]) == {
        "access_token",
        "token_type",
        "user",
    }
    assert {
        field["name"] for field in paths["/api/events/search"]["get"]["parameters"]
    } == {
        "name",
        "venue",
        "category",
        "start_date",
        "end_date",
        "min_price",
        "max_price",
    }


@pytest.mark.parametrize(
    ("method", "path", "payload", "params"),
    [
        (
            "post",
            "/api/auth/register",
            {
                "name": "Ada",
                "email": "ada@example.com",
                "password": "password-for-test-only",
                "secret-marker": True,
            },
            {},
        ),
        (
            "post",
            "/api/events",
            {
                "event_code": "TEST",
                "name": "Event",
                "venue": "Hall",
                "category": "Music",
                "event_datetime": "secret-marker",
                "ticket_price": "10.00",
                "seats_available": 3,
            },
            {},
        ),
        ("get", "/api/events/search", None, {"start_date": "secret-marker"}),
    ],
)
def test_validation_never_echoes_supplied_secrets(
    monkeypatch, method, path, payload, params
):
    # Payload rejection is tested before any route needs to access the database.
    monkeypatch.setitem(app.dependency_overrides, get_session, lambda: None)
    monkeypatch.setitem(
        app.dependency_overrides, get_current_user, lambda: User(role="admin")
    )
    with TestClient(app) as client:
        response = client.request(method, path, json=payload, params=params)

    assert response.status_code == 422
    assert "secret-marker" not in response.text
    assert "password-for-test-only" not in response.text
    assert all(
        set(issue) == {"loc", "msg", "type"} for issue in response.json()["detail"]
    )
