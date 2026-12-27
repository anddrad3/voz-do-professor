FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /srv
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-fund --no-audit
COPY server/modules/instagram-reel.js server/modules/instagram-reel-frames.js server/modules/instagram-image.js server/modules/instagram-copy.js ./server/modules/
COPY scripts/instagram-reel-frames.mjs ./scripts/
COPY hosting/render/service.mjs ./hosting/render/
ENV NODE_ENV=production INSTAGRAM_FFMPEG_PATH=/usr/bin/ffmpeg REEL_AUDIO_BASE64_FILE=/etc/secrets/reel-music.b64
USER node
CMD ["node","hosting/render/service.mjs"]
