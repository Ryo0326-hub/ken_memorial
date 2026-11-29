FROM python:3.14.6-slim

WORKDIR /app
COPY requirements-runtime.lock ./
RUN python -m pip install --no-cache-dir --no-deps -r requirements-runtime.lock && python -m pip check
COPY app ./app
COPY alembic.ini ./
COPY alembic ./alembic

EXPOSE 8000
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --no-access-log --ws none"]
