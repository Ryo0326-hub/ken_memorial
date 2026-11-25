"""HTTP aliases for tribute submission."""

from fastapi import APIRouter

from app.api.dependencies import DatabaseSession
from app.schemas.tribute import SubmissionCreate, Tribute
from app.services.tributes import create_submission as create_submission_service

router = APIRouter(tags=["submissions"])


@router.post("/submissions", response_model=Tribute, status_code=201)
@router.post("/tributes", response_model=Tribute, status_code=201)
def create_submission(payload: SubmissionCreate, db: DatabaseSession) -> Tribute:
    return Tribute.model_validate(create_submission_service(db, payload))
