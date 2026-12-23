# Dockerfile for deploying Argus FastAPI backend to Hugging Face Spaces (port 7860)
# or Google Cloud Run (set PORT env var as needed).
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=7860

RUN apt-get update && apt-get install -y --no-install-recommends \
    libglib2.0-0 libsm6 libxext6 libxrender1 libgl1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir -r /app/backend/requirements.txt

COPY configs/ /app/configs/
COPY backend/ /app/backend/
# Optional: copy trained weights into /app/artifacts/ when building for production
# COPY artifacts/ /app/artifacts/

WORKDIR /app/backend
EXPOSE 7860

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT}"]
