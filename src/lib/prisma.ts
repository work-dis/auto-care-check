import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function resolveDatabaseUrl(): string {
  // An explicit DATABASE_URL must win in tests, containers and custom deployments.
  return (
    process.env.DATABASE_URL ||
    process.env.AUTOPULSE_DATABASE_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    'postgresql://localhost:5432/autopulse'
  );
}

function createPrismaClient(): PrismaClient {
  const databaseUrl = resolveDatabaseUrl();
  // Prisma 6's standard TCP engine works with Neon's pooled endpoint.
  // Avoid loading an incompatible Prisma 7 driver adapter in Vercel Node.js.
  return new PrismaClient({
    datasources: {
      db: {
        url: databaseUrl,
      },
    },
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });
}

// Map Supabase-provided env vars to Prisma's expected names.
// Vercel + Supabase auto-provisions POSTGRES_PRISMA_URL / POSTGRES_URL_NON_POOLING
// but Prisma schema expects DATABASE_URL / DIRECT_URL.
if (!process.env.DATABASE_URL) {
  const url = process.env.AUTOPULSE_DATABASE_URL || process.env.POSTGRES_PRISMA_URL;
  if (url) process.env.DATABASE_URL = url;
}
if (!process.env.DIRECT_URL) {
  const url = process.env.AUTOPULSE_DATABASE_URL_UNPOOLED || process.env.POSTGRES_URL_NON_POOLING;
  if (url) process.env.DIRECT_URL = url;
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

export async function disconnectPrisma(): Promise<void> {
  if (globalForPrisma.prisma) {
    await globalForPrisma.prisma.$disconnect();
    globalForPrisma.prisma = undefined;
  }
}
