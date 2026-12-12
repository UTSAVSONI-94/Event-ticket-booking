from fastapi import APIRouter, HTTPException, status

from app.api.dependencies import DatabaseSession, unauthorized
from app.core.security import issue_access_token
from app.schemas.auth import AccessToken, Login, PublicUser, Registration
from app.services.auth import DuplicateEmailError, authenticate, create_user

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post(
    "/register", response_model=PublicUser, status_code=status.HTTP_201_CREATED
)
def register(registration: Registration, session: DatabaseSession) -> PublicUser:
    try:
        user = create_user(session, registration, role="user")
    except DuplicateEmailError as error:
        raise HTTPException(
            status_code=409, detail="Email is already registered."
        ) from error
    return PublicUser.model_validate(user)


@router.post("/login", response_model=AccessToken)
def login(credentials: Login, session: DatabaseSession) -> AccessToken:
    user = authenticate(session, credentials)
    if user is None:
        raise unauthorized("Invalid email or password.")
    return AccessToken(
        access_token=issue_access_token(user.id), user=PublicUser.model_validate(user)
    )
