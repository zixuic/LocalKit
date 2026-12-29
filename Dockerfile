FROM node:22-bookworm-slim

ARG INSTALL_AI=0

ENV DEBIAN_FRONTEND=noninteractive \
    PYTHONUTF8=1 \
    HOST=0.0.0.0 \
    PORT=4800 \
    TRUST_PROXY=1 \
    OMP_NUM_THREADS=2 \
    U2NET_HOME=/app/models/u2net \
    LOCALKIT_MODELS_DIR=/app/models

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    espeak-ng \
    python3 \
    python3-venv \
    python3-pip \
    ca-certificates \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Create unprivileged user
RUN useradd -m -u 1001 -s /bin/sh localkit

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev --no-audit --no-fund || npm install --omit=dev --no-audit --no-fund

COPY worker/requirements-core.txt ./worker/
RUN python3 -m venv /app/.venv \
    && /app/.venv/bin/pip install --no-cache-dir --upgrade pip \
    && /app/.venv/bin/pip install --no-cache-dir -r worker/requirements-core.txt

COPY . .

RUN if [ "$INSTALL_AI" = "1" ]; then \
      /app/.venv/bin/pip install --no-cache-dir "onnxruntime>=1.20.0" "numpy>=1.26.0" "rapidocr-onnxruntime>=1.4.0" "piper-tts>=1.2.0"; \
    fi

RUN mkdir -p /app/storage /app/models/u2net /app/models/piper \
    && chown -R localkit:localkit /app

USER localkit

EXPOSE 4800

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD sh -c 'curl -fsS "http://127.0.0.1:${PORT:-4800}/api/health" || exit 1'

CMD ["node", "server/index.mjs"]
