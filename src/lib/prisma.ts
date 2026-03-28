import { PrismaMariaDb } from "@prisma/adapter-mariadb";

const mod = await import("@/generated/prisma/client.js");
const PrismaClient = mod.PrismaClient;

/** Khởi tạo PrismaClient với MariaDB adapter từ DATABASE_URL. */
function createPrisma() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is required");
  }
  const adapter = new PrismaMariaDb(url);
  return new PrismaClient({ adapter });
}

const globalForPrisma = globalThis as unknown as {
  prisma?: InstanceType<typeof PrismaClient>;
};

export const prisma = globalForPrisma.prisma ?? createPrisma();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
