# syntax=docker/dockerfile:1

FROM mbentley/alpine:latest

ENV NODE_ENV=production

# install node and tini (init to forward signals and reap zombies) and create a non-root user for the app
RUN apk add --no-cache nodejs tini &&\
  addgroup -g 527 sonos &&\
  adduser -D -H -u 527 -G sonos -h /app -s /sbin/nologin sonos

WORKDIR /app

# install dependencies; npm is only needed for the install so it is removed in the same layer
#   --allow-remote=root is needed as sonos-discovery is installed from a tarball url (blocked by default in npm 12+)
COPY --link package.json package-lock.json /app/
RUN --mount=type=cache,target=/root/.npm \
  apk add --no-cache --virtual .build-deps npm &&\
  npm ci --omit=dev --no-audit --no-fund --allow-remote=root &&\
  apk del .build-deps

COPY --link . /app/

# directories the app writes to at runtime
RUN mkdir -p /app/cache /app/presets /app/static/tts &&\
  chown sonos:sonos /app/cache /app/presets /app/static/tts

USER sonos

ENTRYPOINT ["/sbin/tini","--"]
CMD ["node","server.js"]
