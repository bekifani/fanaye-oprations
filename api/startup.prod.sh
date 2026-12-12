#!/usr/bin/env bash
set -e

echo "Deploying Prisma database migrations..."
npx prisma migrate deploy

if [ "${RUN_SEED:-true}" = "true" ]; then
  echo "Running database seeder..."
  TS_NODE_TRANSPILE_ONLY=true npm run db:seed || echo "Notice: Seeder finished with notices or already seeded."
else
  echo "RUN_SEED is set to false, skipping seeder."
fi

echo "Starting production NestJS server..."
exec node dist/main.js

