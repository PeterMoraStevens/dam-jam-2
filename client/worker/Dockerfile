# DamJam download worker: Node + yt-dlp + ffmpeg.
# Build from the client/ directory: docker build -f worker/Dockerfile .

FROM node:22-bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg python3 python3-venv ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# yt-dlp in its own venv, owned by the runtime user so it can self-update on start.
RUN python3 -m venv /opt/yt-dlp \
 && /opt/yt-dlp/bin/pip install --no-cache-dir "yt-dlp[default]" \
 && chown -R node:node /opt/yt-dlp
ENV PATH="/opt/yt-dlp/bin:$PATH"

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY tsconfig.json ./
COPY convex ./convex
COPY worker ./worker

ENV NODE_ENV=production
USER node
# YouTube changes often and old yt-dlp versions start failing, so update on
# every start (set YT_DLP_AUTO_UPDATE=0 to skip).
CMD ["sh", "-c", "if [ \"${YT_DLP_AUTO_UPDATE:-1}\" = 1 ]; then pip install -q --no-cache-dir -U 'yt-dlp[default]' || echo 'yt-dlp update failed, using bundled version'; fi; exec npx tsx worker/index.mts"]
