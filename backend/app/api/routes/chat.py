"""HTTP adapters for chat readiness, checked answers and explicit feedback."""

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse

from app.api.dependencies import AiGatewayFactory, DatabaseSession, StreamSessionFactory
from app.api.streaming import chat_stream_events
from app.request_telemetry import note_stream_failure
from app.schemas.chat import ChatConfig, ChatMessageRequest, ChatMessageResponse, FeedbackCreate
from app.services.ai import chat_workflow, feedback

router = APIRouter(prefix="/ai-chat", tags=["ai-chat"])


@router.get("/config", response_model=ChatConfig)
def get_chat_config(db: DatabaseSession) -> ChatConfig:
    return chat_workflow.chat_config(db)


@router.post("/messages", response_model=ChatMessageResponse)
def post_chat_message(
    payload: ChatMessageRequest, request: Request, db: DatabaseSession, gateway: AiGatewayFactory
) -> ChatMessageResponse:
    return chat_workflow.answer_chat(db, payload, request.client.host if request.client else "unknown", gateway)


@router.post("/messages/stream")
def post_chat_message_stream(
    payload: ChatMessageRequest,
    request: Request,
    db: DatabaseSession,
    session_factory: StreamSessionFactory,
    gateway: AiGatewayFactory,
) -> StreamingResponse:
    prepared = chat_workflow.prepare_stream_reply(
        db, payload, request.client.host if request.client else "unknown"
    )
    return StreamingResponse(
        chat_stream_events(
            lambda: chat_workflow.complete_stream_reply(prepared, session_factory, gateway),
            on_error=lambda: note_stream_failure(request.scope),
        ),
        media_type="application/x-ndjson",
        headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"},
    )


@router.post("/feedback", status_code=201)
def post_chat_feedback(payload: FeedbackCreate, db: DatabaseSession) -> dict[str, str]:
    feedback.submit_feedback(db, payload)
    return {"status": "received"}
