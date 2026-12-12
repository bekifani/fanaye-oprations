# syntax=docker/dockerfile:1

# Stage 1: Build & Prisma Generation
FROM node:22-alpine AS builder

RUN apk add --no-cache bash openssl libc6-compat

WORKDIR /usr/src/app

COPY package.json package-lock.json* ./
RUN --mount=type=cache,target=/root/.npm \
    npm i --legacy-peer-deps --no-audit --no-fund

COPY . .

RUN npx prisma generate
RUN npm run build

# Stage 2: Minimal Production Runtime
FROM node:22-alpine AS runner

RUN apk add --no-cache bash openssl libc6-compat

WORKDIR /usr/src/app

ENV NODE_ENV=production

COPY package.json package-lock.json* ./
RUN --mount=type=cache,target=/root/.npm \
    npm i --omit=dev --legacy-peer-deps --no-audit --no-fund && \
    npm i --no-save --legacy-peer-deps --no-audit --no-fund ts-node@^10.9.2 typescript@^5.9.3

COPY --from=builder /usr/src/app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /usr/src/app/node_modules/@prisma/client ./node_modules/@prisma/client
COPY --from=builder /usr/src/app/dist ./dist
COPY --from=builder /usr/src/app/prisma ./prisma
COPY --from=builder /usr/src/app/src/seed.ts ./src/seed.ts
COPY --from=builder /usr/src/app/src/common ./src/common
COPY tsconfig.json ./

COPY ./startup.prod.sh /opt/startup.prod.sh
RUN sed -i 's/\r$//' /opt/startup.prod.sh && chmod +x /opt/startup.prod.sh

RUN mkdir -p /usr/src/app/uploads

EXPOSE 4000

CMD ["/opt/startup.prod.sh"]

