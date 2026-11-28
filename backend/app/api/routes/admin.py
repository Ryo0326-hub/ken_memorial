"""HTTP adapters for authenticated moderation commands."""

from fastapi import APIRouter, Depends

from app.api.dependencies import AiGatewayFactory, DatabaseSession
from app.schemas.admin import AdminTributePatch
from app.schemas.tribute import Tribute, TributeStatus
from app.security import require_admin
from app.services import moderation
from app.services.tributes import list_tributes_by_status

router = APIRouter(tags=["admin"], dependencies=[Depends(require_admin)])


@router.get("/tributes", response_model=list[Tribute])
def get_tributes(
    db: DatabaseSession,
    status: TributeStatus | None = None,
    page: int = 1,
    page_size: int = 50,
) -> list[Tribute]:
    return [Tribute.model_validate(item) for item in list_tributes_by_status(db, status, page, page_size)]


@router.get("/tributes/{tribute_id}", response_model=Tribute)
def get_tribute(tribute_id: str, db: DatabaseSession) -> Tribute:
    return Tribute.model_validate(moderation.require_tribute(db, tribute_id))


@router.patch("/tributes/{tribute_id}", response_model=Tribute)
def patch_tribute(tribute_id: str, payload: AdminTributePatch, db: DatabaseSession, gateway: AiGatewayFactory) -> Tribute:
    return Tribute.model_validate(moderation.patch_tribute(db, tribute_id, payload, gateway))


@router.post("/tributes/{tribute_id}/approve", response_model=Tribute)
def approve_tribute(tribute_id: str, db: DatabaseSession, gateway: AiGatewayFactory) -> Tribute:
    return Tribute.model_validate(moderation.change_status(db, tribute_id, TributeStatus.approved, gateway))


@router.post("/tributes/{tribute_id}/reject", response_model=Tribute)
def reject_tribute(tribute_id: str, db: DatabaseSession, gateway: AiGatewayFactory) -> Tribute:
    return Tribute.model_validate(moderation.change_status(db, tribute_id, TributeStatus.rejected, gateway))


@router.post("/tributes/{tribute_id}/hide", response_model=Tribute)
def hide_tribute(tribute_id: str, db: DatabaseSession, gateway: AiGatewayFactory) -> Tribute:
    return Tribute.model_validate(moderation.change_status(db, tribute_id, TributeStatus.hidden, gateway))


@router.post("/tributes/{tribute_id}/unhide", response_model=Tribute)
def unhide_tribute(tribute_id: str, db: DatabaseSession, gateway: AiGatewayFactory) -> Tribute:
    return Tribute.model_validate(moderation.change_status(db, tribute_id, TributeStatus.approved, gateway))


@router.post("/tributes/{tribute_id}/pin", response_model=Tribute)
def pin_tribute(tribute_id: str, db: DatabaseSession) -> Tribute:
    return Tribute.model_validate(moderation.change_featured(db, tribute_id, True))


@router.post("/tributes/{tribute_id}/unpin", response_model=Tribute)
def unpin_tribute(tribute_id: str, db: DatabaseSession) -> Tribute:
    return Tribute.model_validate(moderation.change_featured(db, tribute_id, False))
