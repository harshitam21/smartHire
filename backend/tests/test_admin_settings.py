from app.core.security import create_access_token, get_password_hash
from app.models.user import User, UserRole


def test_admin_settings_persistence_and_rbac(client, db_session):
    """Verify PUT /api/v1/admin/settings enforces Admin RBAC, validates sum=100%, and persists."""
    cand = client.post(
        "/api/v1/auth/register",
        json={"email": "cand_set@smarthire.ai", "password": "Password123!", "full_name": "Cand", "role": "candidate"},
    ).json()
    admin_user = User(
        email="adm_set@smarthire.ai",
        hashed_password=get_password_hash("Password123!"),
        full_name="Adm",
        role=UserRole.ADMIN,
        is_active=True,
    )
    db_session.add(admin_user)
    db_session.commit()
    db_session.refresh(admin_user)
    admin_token = create_access_token(subject=admin_user.id, role=admin_user.role.value)
    cand_h = {"Authorization": f"Bearer {cand['access_token']}"}
    adm_h = {"Authorization": f"Bearer {admin_token}"}

    # Candidate must be rejected with 403
    r_403 = client.put("/api/v1/admin/settings", headers=cand_h, json={"scoring_weights": {"communication": 0.25, "confidence": 0.25, "technical": 0.25, "professionalism": 0.25}})
    assert r_403.status_code == 403

    # Invalid sum (!= 100%) must be rejected with 400
    r_bad = client.put("/api/v1/admin/settings", headers=adm_h, json={"scoring_weights": {"communication": 0.5, "confidence": 0.5, "technical": 0.5, "professionalism": 0.1}})
    assert r_bad.status_code == 400

    # Valid update persists and appears in GET /admin/settings
    payload = {
        "scoring_weights": {"communication": 0.35, "confidence": 0.20, "technical": 0.30, "professionalism": 0.15},
        "ai_providers": {"speech_to_text": "whisper", "facial_monitoring": "mediapipe", "llm_engine": "gemini-2.5-flash"},
    }
    r_ok = client.put("/api/v1/admin/settings", headers=adm_h, json=payload)
    assert r_ok.status_code == 200
    r_get = client.get("/api/v1/admin/settings", headers=adm_h)
    assert r_get.status_code == 200
    assert r_get.json()["scoring_weights"]["communication"] == 0.35
    assert r_get.json()["ai_providers"]["llm_engine"] == "gemini-2.5-flash"
