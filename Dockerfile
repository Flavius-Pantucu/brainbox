# syntax=docker/dockerfile:1
#
# Brainbox: Next.js standalone server, run by Argo CD on flavius-server.
#
#   docker build -t brainbox:local --build-arg NEXT_PUBLIC_APP_URL=http://localhost:3000 .
#
# One image runs two ways:
#   app        node server.js             (default)
#   migrations node scripts/migrate.mjs   (working dir /migrator, Argo CD PreSync job)

ARG NODE_VERSION=24

FROM node:${NODE_VERSION}-trixie-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1 \
    NPM_CONFIG_UPDATE_NOTIFIER=false
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --ignore-scripts --no-audit --no-fund

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# The commit SHA: next.config.js deploymentId.
ARG DEPLOYMENT_ID
# Inlined into the browser bundle, so each environment builds its own image.
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_SENTRY_DSN
ARG NEXT_PUBLIC_GA_ID
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY
ENV DEPLOYMENT_ID=$DEPLOYMENT_ID \
    NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_SENTRY_DSN=$NEXT_PUBLIC_SENTRY_DSN \
    NEXT_PUBLIC_GA_ID=$NEXT_PUBLIC_GA_ID \
    NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY
# copy-engine is the postinstall skipped above: Stockfish into public/.
# The build never connects to anything; the secret does not reach the runtime image.
RUN node scripts/copy-engine.js \
 && test -s public/engine/stockfish-18-lite-single.wasm \
 && BETTER_AUTH_SECRET=build-time-placeholder-not-a-real-secret npm run build

# Migration runner: only what scripts/migrate.mjs imports, at the app's versions.
FROM base AS migrator
WORKDIR /migrator
COPY package.json /tmp/app-package.json
RUN --mount=type=cache,target=/root/.npm node -e " \
      const { dependencies: d } = require('/tmp/app-package.json'); \
      require('fs').writeFileSync('package.json', JSON.stringify({ private: true, \
        dependencies: { 'drizzle-orm': d['drizzle-orm'], pg: d.pg } }));" \
 && npm install --omit=dev --no-audit --no-fund --ignore-scripts
COPY drizzle ./drizzle
COPY scripts/migrate.mjs ./scripts/

FROM base AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=migrator /migrator /migrator
USER node
EXPOSE 3000
CMD ["node", "server.js"]
