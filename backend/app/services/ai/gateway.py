"""Provider contracts for embedding and checked chat generation."""

from collections.abc import Callable
from typing import Protocol

from app.schemas.chat import HistoryMessage, ModelChatOutput


class Embedder(Protocol):
    def embed(self, texts: list[str]) -> list[list[float]]:
        """Return one vector per input in input order."""
        ...


class ChatGateway(Embedder, Protocol):
    def moderate(self, text: str) -> bool:
        """Return whether the provider flagged the supplied text."""
        ...

    def generate(
        self, *, instructions: str, message: str, history: list[HistoryMessage],
        memory_context: list[dict[str, str]], safety_identifier: str,
    ) -> ModelChatOutput:
        """Return the buffered structured answer for service-side checks."""
        ...


EmbedderFactory = Callable[[], Embedder]
ChatGatewayFactory = Callable[[], ChatGateway]
