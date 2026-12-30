from datetime import timedelta
import os
import secrets
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status, Request
from fastapi.security import OAuth2PasswordRequestForm
import httpx
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.security import get_password_hash, verify_password, create_access_token
from app.models.user import User, UserRole
from app.schemas.user import (
    UserCreate, UserLogin, UserUpdate, UserOut, Token,
    OAuth2LoginRequest, GoogleAuthRequest, PasswordChangeRequest,
)
from app.api.deps import get_current_user, log_activity

router = APIRouter()

@router.post("/register", response_model=Token, status_code=status.HTTP_201_CREATED)
def register(user_in: UserCreate, request: Request, db: Session = Depends(get_db)):
    """Register a new candidate or recruiter account (admin self-registration is blocked)."""
    if user_in.role == UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin accounts cannot be self-registered."
        )
    existing_user = db.query(User).filter(User.email == user_in.email.lower()).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A user with this email already exists"
        )
    
    hashed_pwd = get_password_hash(user_in.password)
    new_user = User(
        email=user_in.email.lower(),
        hashed_password=hashed_pwd,
        full_name=user_in.full_name,
        role=user_in.role,
        phone=user_in.phone,
        organization=user_in.organization,
        is_active=True
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    log_activity(db, "USER_REGISTER", user_id=new_user.id, details={"role": new_user.role.value}, request=request)

    token = create_access_token(subject=new_user.id, role=new_user.role.value)
    return Token(
        access_token=token,
        token_type="bearer",
        user=UserOut.model_validate(new_user)
    )

@router.post("/login", response_model=Token)
def login(
    user_in: Optional[UserLogin] = None,
    form_data: Optional[OAuth2PasswordRequestForm] = Depends(lambda: None),
    request: Request = None,
    db: Session = Depends(get_db)
):
    """Authenticate via JSON payload or OAuth2 standard form data."""
    email = None
    password = None

    if user_in:
        email = user_in.email.lower()
        password = user_in.password
    elif form_data:
        email = form_data.username.lower()
        password = form_data.password

    if not email or not password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email/username and password required"
        )

    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    if not user.is_active:
        raise HTTPException(status_code=400, detail="User account is deactivated")

    if user_in and user_in.expected_role and user.role != user_in.expected_role:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"This login portal is restricted to {user_in.expected_role.value} accounts.",
        )

    log_activity(db, "USER_LOGIN", user_id=user.id, details={"email": user.email}, request=request)

    token = create_access_token(subject=user.id, role=user.role.value)
    return Token(
        access_token=token,
        token_type="bearer",
        user=UserOut.model_validate(user)
    )

def _get_google_client_id() -> str:
    """Resolve Google OAuth Client ID from settings, env, or .env on disk."""
    cid = (settings.GOOGLE_CLIENT_ID or os.getenv("GOOGLE_CLIENT_ID", "")).strip()
    if cid:
        return cid
    for env_path in (".env", os.path.join(os.path.dirname(__file__), "../../.env")):
        if os.path.exists(env_path):
            try:
                with open(env_path, "r", encoding="utf-8") as f:
                    for raw_line in f:
                        line = raw_line.strip()
                        if not line or line.startswith("#") or "=" not in line:
                            continue
                        key, val = line.split("=", 1)
                        if key.strip() == "GOOGLE_CLIENT_ID":
                            cleaned = val.strip().strip('"').strip("'").strip()
                            if cleaned and not cleaned.startswith("your-"):
                                return cleaned
            except OSError:
                pass
    return ""


def _verify_google_profile(body: GoogleAuthRequest) -> dict:
    """Verify a Google ID token or OAuth2 access token with Google and return {email, full_name}."""
    client_id = _get_google_client_id()
    if body.credential:
        try:
            resp = httpx.get(
                "https://oauth2.googleapis.com/tokeninfo",
                params={"id_token": body.credential},
                timeout=10.0,
            )
            if resp.status_code != 200:
                raise HTTPException(status_code=401, detail="Invalid Google ID token")
            info = resp.json()
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(status_code=502, detail="Could not verify Google token")

        if client_id and info.get("aud") != client_id:
            raise HTTPException(status_code=401, detail="Google token audience mismatch")
        if str(info.get("email_verified", "")).lower() != "true" or not info.get("email"):
            raise HTTPException(status_code=401, detail="Verified Google email is required")
        return {
            "email": str(info["email"]).lower(),
            "full_name": str(info.get("name") or info["email"].split("@")[0]).strip(),
        }

    if body.access_token:
        try:
            resp = httpx.get(
                "https://www.googleapis.com/oauth2/v3/userinfo",
                headers={"Authorization": f"Bearer {body.access_token}"},
                timeout=10.0,
            )
            if resp.status_code != 200:
                raise HTTPException(status_code=401, detail="Invalid or expired Google access token")
            info = resp.json()
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(status_code=502, detail="Could not verify Google user profile")

        if not info.get("email") or info.get("email_verified") is False:
            raise HTTPException(status_code=401, detail="Verified Google email is required")
        return {
            "email": str(info["email"]).lower(),
            "full_name": str(info.get("name") or info["email"].split("@")[0]).strip(),
        }

    raise HTTPException(status_code=400, detail="Google credential or access_token is required")


@router.get("/google/config")
def get_google_auth_config():
    """Return whether Google OAuth is configured for candidate sign-in/sign-up."""
    client_id = _get_google_client_id()
    return {"enabled": bool(client_id), "client_id": client_id or None}


@router.post("/google", response_model=Token)
def google_candidate_auth(body: GoogleAuthRequest, request: Request, db: Session = Depends(get_db)):
    """
    Authenticate or sign up a Candidate account via Google.
    Strictly disabled for Recruiter and Admin roles.
    """
    if body.role and body.role != UserRole.CANDIDATE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Google sign-in and sign-up are only available for candidates. Recruiters and admins must sign in with email and password.",
        )

    profile = _verify_google_profile(body)
    email = profile["email"]
    user = db.query(User).filter(User.email == email).first()

    if user:
        if user.role != UserRole.CANDIDATE:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Recruiter and admin accounts cannot sign in with Google. Please use email and password.",
            )
        if not user.is_active:
            raise HTTPException(status_code=400, detail="User account is deactivated")
        log_activity(db, "GOOGLE_LOGIN", user_id=user.id, details={"provider": "google"}, request=request)
    else:
        user = User(
            email=email,
            hashed_password=get_password_hash(secrets.token_urlsafe(32)),
            full_name=profile["full_name"],
            role=UserRole.CANDIDATE,
            organization="Google Account",
            is_active=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        log_activity(db, "GOOGLE_SIGNUP", user_id=user.id, details={"provider": "google", "role": "candidate"}, request=request)

    token = create_access_token(subject=user.id, role=user.role.value)
    return Token(
        access_token=token,
        token_type="bearer",
        user=UserOut.model_validate(user),
    )


@router.post("/oauth2", response_model=Token)
def oauth2_login(oauth_in: OAuth2LoginRequest, request: Request, db: Session = Depends(get_db)):
    """OAuth2 Social Authentication (Candidate only — recruiters and admins must use credentials)."""
    if oauth_in.role and oauth_in.role != UserRole.CANDIDATE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Social login and sign-up are restricted to candidate accounts.",
        )

    email = oauth_in.email.lower()
    user = db.query(User).filter(User.email == email).first()

    if user and user.role != UserRole.CANDIDATE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Recruiter and admin accounts cannot sign in with social login.",
        )

    if not user:
        user = User(
            email=email,
            hashed_password=get_password_hash(secrets.token_urlsafe(32)),
            full_name=oauth_in.full_name,
            role=UserRole.CANDIDATE,
            organization="Social Login",
            is_active=True
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        log_activity(db, "OAUTH_USER_CREATED", user_id=user.id, details={"provider": oauth_in.provider}, request=request)
    else:
        if not user.is_active:
            raise HTTPException(status_code=400, detail="User account is deactivated")
        log_activity(db, "OAUTH_LOGIN", user_id=user.id, details={"provider": oauth_in.provider}, request=request)

    token = create_access_token(subject=user.id, role=user.role.value)
    return Token(
        access_token=token,
        token_type="bearer",
        user=UserOut.model_validate(user)
    )

@router.get("/me", response_model=UserOut)
def get_current_user_profile(current_user: User = Depends(get_current_user)):
    """Get the current authenticated user profile."""
    return UserOut.model_validate(current_user)

@router.put("/me", response_model=UserOut)
def update_current_user_profile(
    profile_in: UserUpdate,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update the authenticated user's own profile details (name, phone, organization)."""
    if profile_in.full_name is not None:
        cleaned_name = profile_in.full_name.strip()
        if not cleaned_name:
            raise HTTPException(status_code=400, detail="Full name cannot be empty")
        current_user.full_name = cleaned_name[:120]
    if profile_in.phone is not None:
        current_user.phone = profile_in.phone.strip()[:40] or None
    if profile_in.organization is not None:
        current_user.organization = profile_in.organization.strip()[:120] or None

    db.commit()
    db.refresh(current_user)
    log_activity(db, "PROFILE_UPDATE", user_id=current_user.id, request=request)
    return UserOut.model_validate(current_user)

@router.post("/change-password")
def change_password(
    body: PasswordChangeRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Change the authenticated user's password after verifying current password."""
    if not verify_password(body.current_password, current_user.hashed_password):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    if len(body.new_password or "") < 8:
        raise HTTPException(status_code=400, detail="New password must be at least 8 characters long")
    current_user.hashed_password = get_password_hash(body.new_password)
    db.commit()
    log_activity(db, "PASSWORD_CHANGE", user_id=current_user.id, request=request)
    return {"message": "Password updated successfully"}

@router.post("/logout")
def logout(request: Request, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Log out current user and create audit trail."""
    log_activity(db, "USER_LOGOUT", user_id=current_user.id, request=request)
    return {"message": "Successfully logged out"}
