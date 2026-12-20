# syntax=docker/dockerfile:1
FROM node:22-alpine AS build
WORKDIR /app
# husky's "prepare" script fails without .git
ENV HUSKY=0 NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
# Install and build in one stage: copying node_modules between stages took ~50s
# on the server. Cache mounts (npm here, .next/cache below) only help when the
# build cache is on: in Coolify, leave "Disable Build Cache" unticked.
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund

# NEXT_PUBLIC_* values are inlined into the bundle at build time, so they must
# never hold secrets. The Sanity ones are also required: sanity/env.ts throws
# if they're missing, and pages fetch Sanity during `next build`.
# Secrets (SANITY_API_WRITE_TOKEN, STRIPE_SECRET_KEY, ...) are runtime-only:
# set them in Coolify without "Build Variable" ticked.
# Declared after `npm ci` so changing a value doesn't force a reinstall.
ARG NEXT_PUBLIC_DOMAIN
ARG NEXT_PUBLIC_ENABLESHOPPING
ARG NEXT_PUBLIC_SANITY_PROJECT_ID
ARG NEXT_PUBLIC_SANITY_DATASET
ARG NEXT_PUBLIC_SANITY_API_VERSION
ARG NEXT_PUBLIC_STRIPE_PUBLIC_KEY
ARG NEXT_PUBLIC_UMAMI_WEBSITE_ID
ENV NEXT_PUBLIC_DOMAIN=$NEXT_PUBLIC_DOMAIN \
    NEXT_PUBLIC_ENABLESHOPPING=$NEXT_PUBLIC_ENABLESHOPPING \
    NEXT_PUBLIC_SANITY_PROJECT_ID=$NEXT_PUBLIC_SANITY_PROJECT_ID \
    NEXT_PUBLIC_SANITY_DATASET=$NEXT_PUBLIC_SANITY_DATASET \
    NEXT_PUBLIC_SANITY_API_VERSION=$NEXT_PUBLIC_SANITY_API_VERSION \
    NEXT_PUBLIC_STRIPE_PUBLIC_KEY=$NEXT_PUBLIC_STRIPE_PUBLIC_KEY \
    NEXT_PUBLIC_UMAMI_WEBSITE_ID=$NEXT_PUBLIC_UMAMI_WEBSITE_ID
COPY . .
# Next's compile cache persists between builds, so only changed code recompiles
RUN --mount=type=cache,target=/app/.next/cache npm run build

FROM node:22-alpine AS runner
# HOSTNAME="::" listens on IPv4 + IPv6: Alpine resolves "localhost" to ::1,
# so binding 0.0.0.0 made Coolify's health check (wget localhost) fail
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME="::"
# npm's bundled deps (e.g. tar) carry CVEs the app never uses; don't ship them
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx \
           /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3000
CMD ["node", "server.js"]
