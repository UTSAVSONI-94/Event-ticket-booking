from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.auth import router as auth_router
from app.api.bookings import router as bookings_router
from app.api.errors import ValidationErrorResponse, ValidationIssue
from app.api.events import router as events_router
from app.core.config import CorsSettings


async def validation_error(
    request: Request, error: RequestValidationError
) -> JSONResponse:
    # Input, context, and unexpected keys can contain sensitive request data.
    details = [
        ValidationIssue(
            loc=issue["loc"][:-1]
            if issue["type"] == "extra_forbidden"
            else issue["loc"],
            msg=issue["msg"],
            type=issue["type"],
        )
        for issue in error.errors()
    ]
    return JSONResponse(
        status_code=422, content=ValidationErrorResponse(detail=details).model_dump()
    )


def health() -> dict[str, str]:
    return {"status": "ok"}


def create_app() -> FastAPI:
    application = FastAPI(title="Event Ticket Booking")
    application.add_middleware(
        CORSMiddleware,
        allow_origins=CorsSettings().cors_allowed_origins,
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )
    application.add_exception_handler(RequestValidationError, validation_error)
    application.include_router(auth_router)
    application.include_router(events_router)
    application.include_router(bookings_router)
    application.add_api_route("/health", health, methods=["GET"])
    return application


app = create_app()
