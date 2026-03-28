import "dotenv/config";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { hashPassword } from "../src/lib/password.js";
import { slugify, uniqueProjectSlug } from "../src/lib/slug.js";

async function makePrisma() {
  const mod = await import("../src/generated/prisma/client.js");
  const Ctor = mod.PrismaClient ?? (mod as any).default?.PrismaClient;
  const adapter = new PrismaMariaDb(process.env.DATABASE_URL!);
  return new Ctor({ adapter });
}

const prisma = await makePrisma();

async function main() {
  const adminEmail = process.env.ADMIN_EMAIL?.trim();
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (adminEmail && adminPassword) {
    const passwordHash = await hashPassword(adminPassword);
    const adminUsername = process.env.ADMIN_USERNAME?.trim() || "admin";
    await prisma.user.upsert({
      where: { email: adminEmail },
      update: { passwordHash, role: "ADMIN" },
      create: {
        email: adminEmail,
        username: adminUsername,
        passwordHash,
        timezone: "Asia/Ho_Chi_Minh",
        role: "ADMIN",
      },
    });
    console.log("Admin user upserted:", adminEmail);
  } else {
    console.log("Skip admin seed (set ADMIN_EMAIL and ADMIN_PASSWORD to create/update an ADMIN user).");
  }

  const email = "demo@todoist-ui.local";
  const passwordHash = await hashPassword("demo");

  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      username: "demo",
      passwordHash,
      timezone: "Asia/Ho_Chi_Minh",
      role: "USER",
    },
  });

  const existing = await prisma.project.findMany({ where: { userId: user.id }, select: { slug: true } });
  const used = new Set(existing.map((p) => p.slug));

  const defs = [
    { name: "Công việc", color: "#e44332" },
    { name: "Cá nhân", color: "#4073ff" },
    { name: "Học tập", color: "#25b84c" },
  ];

  let sortOrder = 0;
  for (const d of defs) {
    const slug = uniqueProjectSlug(slugify(d.name), used);
    used.add(slug);
    await prisma.project.upsert({
      where: { userId_slug: { userId: user.id, slug } },
      update: {},
      create: {
        userId: user.id,
        name: d.name,
        color: d.color,
        slug,
        sortOrder: sortOrder++,
      },
    });
  }

  console.log("Seed done for", email);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
