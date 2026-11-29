"""Measure built assets and synthetic public requests over a loopback HTTP server."""

from __future__ import annotations

# Force disposable app settings before importing the backend.
from tests import conftest as _test_settings

import argparse
import base64
import gzip
import hashlib
import json
import logging
import math
import random
import socket
import statistics
import struct
import threading
import time
import zlib
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx
import pytest
import uvicorn
from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.main import app
from app.models.tribute import TributeModel
from tests.integration.migrated_postgres import migrated_postgres


def measure_build(dist: Path) -> dict:
    """Sum static entry imports and CSS, then measure additional route chunks."""
    manifest = json.loads((dist / ".vite/manifest.json").read_text(encoding="utf-8"))

    def collect(key: str, visited: set[str]) -> set[str]:
        if key in visited:
            return set()
        visited.add(key)
        chunk = manifest[key]
        files = {chunk["file"], *chunk.get("css", [])}
        for dependency in chunk.get("imports", []):
            files.update(collect(dependency, visited))
        return files

    def sizes(files: set[str]) -> dict:
        totals = {}
        for kind in ("js", "css"):
            bodies = [(dist / f).read_bytes() for f in sorted(files) if f.endswith(f".{kind}")]
            totals[kind] = {
                "bytes": sum(map(len, bodies)),
                "gzip_bytes": sum(len(gzip.compress(body, mtime=0)) for body in bodies),
            }
        return totals

    initial_keys: set[str] = set()
    initial = collect("index.html", initial_keys)
    dynamic_keys = sorted({
        key for item in initial_keys for key in manifest[item].get("dynamicImports", [])
    })
    all_files = {
        file for chunk in manifest.values() for file in [chunk["file"], *chunk.get("css", [])]
    }
    return {
        "initial": sizes(initial),
        "all": sizes(all_files),
        "additional_by_route": {key: sizes(collect(key, set()) - initial) for key in dynamic_keys},
    }


def synthetic_png() -> bytes:
    """Create a reproducible 128×128 RGB PNG without external files."""
    generator = random.Random(42)

    def chunk(kind: bytes, payload: bytes) -> bytes:
        return (
            struct.pack(">I", len(payload)) + kind + payload
            + struct.pack(">I", zlib.crc32(kind + payload))
        )

    rows = b"".join(b"\0" + generator.randbytes(128 * 3) for _ in range(128))
    return b"\x89PNG\r\n\x1a\n" + b"".join((
        chunk(b"IHDR", struct.pack(">IIBBBBB", 128, 128, 8, 2, 0, 0, 0)),
        chunk(b"IDAT", zlib.compress(rows)),
        chunk(b"IEND", b""),
    ))


@contextmanager
def benchmark_database(*, postgres: bool):
    """Select an isolated SQLite or guarded migrated PostgreSQL fixture."""
    if postgres:
        with pytest.MonkeyPatch.context() as overrides:
            with migrated_postgres(overrides) as engine:
                yield engine
    else:
        engine = create_engine(
            "sqlite+pysqlite:///:memory:", poolclass=StaticPool,
            connect_args={"check_same_thread": False},
        )
        try:
            Base.metadata.create_all(engine)
            yield engine
        finally:
            engine.dispose()


def measure_api(engine: Engine, sample_count: int) -> dict:
    """Time the HTTP requests against the supplied synthetic database."""
    png = synthetic_png()
    image = "data:image/png;base64," + base64.b64encode(png).decode("ascii")
    with Session(engine) as db:
        for index in range(12):
            created = datetime(2024, 1, 1, tzinfo=timezone.utc) + timedelta(minutes=index)
            db.add(TributeModel(
                id=f"synthetic-{index:02}", type="message", title="Synthetic title",
                content="Synthetic public tribute for performance measurement.",
                display_mode="anonymous", submitted_name="Synthetic private contributor",
                public_display_name="Anonymous", moderation_notes="Synthetic moderator notes",
                image_data_url=image if index % 2 == 0 else None,
                status="approved" if index < 10 else "hidden", visibility="public",
                is_featured=index == 0, created_at=created, submitted_at=created,
                approved_at=created, updated_at=created,
            ))
        db.commit()

    widths: list[int] = []

    @event.listens_for(engine, "after_cursor_execute")
    def capture_columns(_connection, cursor, _statement, _parameters, _context, _many):
        if cursor.description:
            widths.append(len(cursor.description))

    def synthetic_session():
        with Session(engine) as session:
            yield session

    paths = {
        "wall_light": "/api/tributes?include_images=false",
        "wall_inline": "/api/tributes",
        "detail": "/api/tributes/synthetic-00",
        "image": "/api/tributes/synthetic-00/image",
    }
    config = uvicorn.Config(app, log_level="error", access_log=False, ws="none")
    server = uvicorn.Server(config)
    request_logger = logging.getLogger("kenmemory.requests")
    previous_log_state = request_logger.disabled
    request_logger.disabled = True
    app.dependency_overrides[get_db] = synthetic_session
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
        worker = threading.Thread(target=server.run, kwargs={"sockets": [listener]}, daemon=True)
        worker.start()
        try:
            deadline = time.monotonic() + 10
            while not server.started:
                if not worker.is_alive() or time.monotonic() >= deadline:
                    raise RuntimeError("Benchmark server failed to start")
                time.sleep(0.02)
            result = {}
            with httpx.Client(base_url=f"http://127.0.0.1:{port}", trust_env=False, timeout=5) as client:
                for name, path in paths.items():
                    for _ in range(5):
                        client.get(path).raise_for_status()
                    timings = []
                    expected = None
                    for _ in range(sample_count):
                        widths.clear()
                        started = time.perf_counter_ns()
                        response = client.get(path)
                        timings.append((time.perf_counter_ns() - started) / 1_000_000)
                        response.raise_for_status()
                        # Body and SQL result shape must be stable within each run.
                        observation = (hashlib.sha256(response.content).hexdigest(), tuple(widths))
                        if expected is None:
                            expected = observation
                        assert observation == expected
                    result[name] = {
                        "response_bytes": len(response.content),
                        "response_sha256": expected[0],
                        "queries": len(expected[1]),
                        "result_columns": expected[1],
                        "p50_ms": round(statistics.median(timings), 3),
                        "p95_ms": round(sorted(timings)[math.ceil(sample_count * 0.95) - 1], 3),
                    }
        finally:
            server.should_exit = True
            worker.join(timeout=5)
            app.dependency_overrides.pop(get_db, None)
            request_logger.disabled = previous_log_state
    return {"database": engine.dialect.name, "sample_count": sample_count, "image_fixture_bytes": len(png), "routes": result}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dist", type=Path, required=True, help="Vite output built with --manifest")
    parser.add_argument("--samples", type=int, default=40, help="Timed requests per endpoint")
    parser.add_argument("--postgres", action="store_true", help="Use the migrated disposable PostgreSQL stack")
    args = parser.parse_args()
    if args.samples < 1:
        parser.error("--samples must be positive")
    with benchmark_database(postgres=args.postgres) as engine:
        result = {"bundle": measure_build(args.dist), "api": measure_api(engine, args.samples)}
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
