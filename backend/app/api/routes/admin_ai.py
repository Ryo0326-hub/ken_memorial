"""Authenticated HTTP adapters for profile, memory, and feedback governance."""

from fastapi import APIRouter, Depends

from app.api.dependencies import AiGatewayFactory, DatabaseSession
from app.schemas.admin import AdminAIIncludeRequest, AdminFeedbackPatch
from app.schemas.chat import Feedback
from app.schemas.persona import PersonaCreate, PersonaPatch, PersonaProfile
from app.schemas.tribute import Tribute
from app.security import require_admin
from app.services.ai import feedback, governance, persona

router = APIRouter(tags=["admin-ai"], dependencies=[Depends(require_admin)])


@router.get("/ai/personas", response_model=list[PersonaProfile])
def get_personas(db: DatabaseSession) -> list[PersonaProfile]:
    return [PersonaProfile.model_validate(item) for item in persona.list_personas(db)]


@router.post("/ai/personas", response_model=PersonaProfile, status_code=201)
def post_persona(
    payload: PersonaCreate,
    db: DatabaseSession,
    admin: dict = Depends(require_admin),
) -> PersonaProfile:
    return PersonaProfile.model_validate(persona.create_persona(db, payload, str(admin.get("sub", "admin"))))


@router.patch("/ai/personas/{persona_id}", response_model=PersonaProfile)
def update_persona(persona_id: str, payload: PersonaPatch, db: DatabaseSession) -> PersonaProfile:
    return PersonaProfile.model_validate(persona.update_persona_by_id(db, persona_id, payload))


@router.post("/ai/personas/{persona_id}/activate", response_model=PersonaProfile)
def activate_persona_version(
    persona_id: str,
    db: DatabaseSession,
    admin: dict = Depends(require_admin),
) -> PersonaProfile:
    return PersonaProfile.model_validate(persona.activate_persona_by_id(db, persona_id, str(admin.get("sub", "admin"))))


@router.post("/tributes/{tribute_id}/ai-include", response_model=Tribute)
def include_tribute_memory(tribute_id: str, payload: AdminAIIncludeRequest, db: DatabaseSession, gateway: AiGatewayFactory) -> Tribute:
    return Tribute.model_validate(governance.include_tribute_memory(db, tribute_id, payload, gateway))


@router.post("/tributes/{tribute_id}/ai-exclude", response_model=Tribute)
def exclude_tribute_memory(tribute_id: str, db: DatabaseSession) -> Tribute:
    return Tribute.model_validate(governance.exclude_tribute_memory(db, tribute_id))


@router.post("/tributes/{tribute_id}/ai-reindex", response_model=Tribute)
def reindex_tribute_memory(tribute_id: str, db: DatabaseSession, gateway: AiGatewayFactory) -> Tribute:
    return Tribute.model_validate(governance.reindex_tribute_memory(db, tribute_id, gateway))


@router.get("/ai/feedback", response_model=list[Feedback])
def get_feedback(db: DatabaseSession) -> list[Feedback]:
    return [Feedback.model_validate(item) for item in feedback.list_feedback(db)]


@router.patch("/ai/feedback/{feedback_id}", response_model=Feedback)
def update_feedback(feedback_id: str, payload: AdminFeedbackPatch, db: DatabaseSession) -> Feedback:
    return Feedback.model_validate(feedback.review_feedback(db, feedback_id, payload))
