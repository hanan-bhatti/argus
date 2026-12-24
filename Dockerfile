# Root Dockerfile for deploying Argus FastAPI backend to Google Cloud Run
# (build context = repository root).
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8080

RUN apt-get update && apt-get install -y --no-install-recommends \
    libglib2.0-0 libsm6 libxext6 libxrender1 libgl1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir torch torchvision --index-url https://download.pytorch.org/whl/cpu && \
    pip install --no-cache-dir -r /app/backend/requirements.txt

# Pre-trust and cache MiDaS_small so Cloud Run starts fast without interactive prompts
RUN python -c "import torch, pathlib; torch.jit.script = getattr(torch.jit, 'script', lambda fn=None, *a, **kw: fn if fn is not None else (lambda f: f)); d=pathlib.Path(torch.hub.get_dir()); d.mkdir(parents=True, exist_ok=True); (d/'trusted_list').write_text('intel-isl_MiDaS\nrwightman_gen-efficientnet-pytorch\n'); torch.hub.load('intel-isl/MiDaS', 'MiDaS_small', trust_repo=True); torch.hub.load('intel-isl/MiDaS', 'transforms', trust_repo=True)"

COPY configs/ /app/configs/
COPY backend/ /app/backend/
COPY artifacts/ /app/artifacts/

WORKDIR /app/backend
EXPOSE 8080

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT}"]
