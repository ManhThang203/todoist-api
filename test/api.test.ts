import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "@/app.js";
import { prisma } from "@/lib/prisma.js";

const app = createApp();

async function resetDb() {
  await prisma.task.deleteMany();
  await prisma.project.deleteMany();
  await prisma.user.deleteMany();
}

beforeEach(async () => {
  await resetDb();
});

afterEach(async () => {
  await resetDb();
});

describe("health", () => {
  it("GET /health", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });
});

describe("auth + me + projects + tasks", () => {
  async function register(email = "u@test.local", password = "secret") {
    const res = await request(app).post("/api/auth/register").send({ email, password });
    expect(res.status).toBe(201);
    const token = res.body.token as string;
    expect(typeof token).toBe("string");
    expect(res.body.user.email).toBe(email);
    return token;
  }

  it("register duplicate email", async () => {
    await register();
    const res = await request(app).post("/api/auth/register").send({ email: "u@test.local", password: "secret123" });
    expect(res.status).toBe(409);
  });

  it("login fails wrong password", async () => {
    await register("login@test.local", "rightpass");
    const res = await request(app).post("/api/auth/login").send({ email: "login@test.local", password: "wrong" });
    expect(res.status).toBe(401);
  });

  it("login success", async () => {
    await register("login2@test.local", "rightpass");
    const res = await request(app).post("/api/auth/login").send({ email: "login2@test.local", password: "rightpass" });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
  });

  it("me unauthorized", async () => {
    const res = await request(app).get("/api/me");
    expect(res.status).toBe(401);
  });

  it("me + patch + projects", async () => {
    const token = await register();
    let res = await request(app).get("/api/me").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.timezone).toBe("Asia/Ho_Chi_Minh");

    res = await request(app).patch("/api/me").set("Authorization", `Bearer ${token}`).send({ timezone: "UTC" });
    expect(res.status).toBe(200);
    expect(res.body.timezone).toBe("UTC");

    res = await request(app).post("/api/projects").set("Authorization", `Bearer ${token}`).send({ name: "P1", color: "#fff" });
    expect(res.status).toBe(201);
    const projectId = res.body.id as string;

    res = await request(app).get("/api/projects").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);

    res = await request(app).get(`/api/projects/${projectId}`).set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.slug).toBe("p1");

    res = await request(app).patch(`/api/projects/${projectId}`).set("Authorization", `Bearer ${token}`).send({ name: "P1 Renamed" });
    expect(res.status).toBe(200);
    expect(res.body.slug).toBe("p1-renamed");

    res = await request(app).delete(`/api/projects/${projectId}`).set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(204);
  });

  it("tasks CRUD + views + search + delete policy", async () => {
    const token = await register();
    const resP = await request(app).post("/api/projects").set("Authorization", `Bearer ${token}`).send({ name: "Work", color: "#000" });
    const projectId = resP.body.id as string;

    const t0 = new Date();
    const y = t0.getUTCFullYear();
    const m = String(t0.getUTCMonth() + 1).padStart(2, "0");
    const d = String(t0.getUTCDate()).padStart(2, "0");
    const todayStr = `${y}-${m}-${d}`;

    let res = await request(app)
      .post("/api/tasks")
      .set("Authorization", `Bearer ${token}`)
      .send({
        projectId,
        title: "Root",
        priority: 1,
        dueDate: todayStr,
      });
    expect(res.status).toBe(201);
    const rootId = res.body.id as string;

    res = await request(app)
      .post("/api/tasks")
      .set("Authorization", `Bearer ${token}`)
      .send({
        projectId,
        parentTaskId: rootId,
        title: "Child",
        priority: 2,
      });
    expect(res.status).toBe(201);
    const childId = res.body.id as string;

    res = await request(app).delete(`/api/tasks/${rootId}`).set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(409);

    res = await request(app).get("/api/tasks").set("Authorization", `Bearer ${token}`).query({ q: "Child" });
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);

    res = await request(app).get("/api/tasks").set("Authorization", `Bearer ${token}`).query({ view: "today" });
    expect(res.status).toBe(200);

    res = await request(app).post(`/api/tasks/${rootId}/toggle-complete`).set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.completedAt).not.toBeNull();

    res = await request(app).delete(`/api/tasks/${rootId}/tree`).set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(204);

    const exists = await prisma.task.findFirst({ where: { id: BigInt(childId) } });
    expect(exists).toBeNull();
  });

  it("invalid task id", async () => {
    const token = await register();
    const res = await request(app).get("/api/tasks/abc").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(400);
  });
});

describe("edge cases", () => {
  async function register(email = "edge@test.local", password = "secret") {
    const res = await request(app).post("/api/auth/register").send({ email, password });
    expect(res.status).toBe(201);
    return res.body.token as string;
  }

  it("parent must match project", async () => {
    const token = await register("edge1@test.local");
    const p1 = await request(app).post("/api/projects").set("Authorization", `Bearer ${token}`).send({ name: "A", color: "#000" });
    const p2 = await request(app).post("/api/projects").set("Authorization", `Bearer ${token}`).send({ name: "B", color: "#000" });
    const t1 = await request(app)
      .post("/api/tasks")
      .set("Authorization", `Bearer ${token}`)
      .send({ projectId: p1.body.id, title: "In A", priority: 1 });
    const res = await request(app)
      .post("/api/tasks")
      .set("Authorization", `Bearer ${token}`)
      .send({
        projectId: p2.body.id,
        parentTaskId: t1.body.id,
        title: "Bad",
        priority: 1,
      });
    expect(res.status).toBe(400);
  });

  it("empty project patch", async () => {
    const token = await register("edge2@test.local");
    const p = await request(app).post("/api/projects").set("Authorization", `Bearer ${token}`).send({ name: "A", color: "#000" });
    const res = await request(app).patch(`/api/projects/${p.body.id}`).set("Authorization", `Bearer ${token}`).send({});
    expect(res.status).toBe(400);
  });

  it("views upcoming and overdue", async () => {
    const token = await register("edge3@test.local");
    await request(app).post("/api/projects").set("Authorization", `Bearer ${token}`).send({ name: "V", color: "#000" });
    await request(app).patch("/api/me").set("Authorization", `Bearer ${token}`).send({ timezone: "UTC" });

    const resU = await request(app).get("/api/tasks").set("Authorization", `Bearer ${token}`).query({ view: "upcoming" });
    expect(resU.status).toBe(200);

    const resO = await request(app).get("/api/tasks").set("Authorization", `Bearer ${token}`).query({ view: "overdue" });
    expect(resO.status).toBe(200);
  });

  it("priority out of range on create", async () => {
    const token = await register("edge4@test.local");
    const p = await request(app).post("/api/projects").set("Authorization", `Bearer ${token}`).send({ name: "P", color: "#000" });
    const res = await request(app)
      .post("/api/tasks")
      .set("Authorization", `Bearer ${token}`)
      .send({ projectId: p.body.id, title: "T", priority: 9 });
    expect(res.status).toBe(400);
  });
});
