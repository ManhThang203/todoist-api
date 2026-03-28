---
alwaysApply: true
name: backend-api
description: >-
  Implements and maintains the todoist-api backend using Express.js, TypeScript,
  Prisma 7, and MySQL. Use for routes, middleware, services, Prisma schema,
  migrations, validation, error handling, and API design aligned with the
  todoist-ui productivity domain.
---

This skill guides **production-quality** backend work for **todoist-api**, aligned with the same product discipline as **todoist-ui** (clear errors in Vietnamese, consistent patterns, no unnecessary cleverness), but on the **Express + TypeScript + Prisma 7 + MySQL** stack.

## Required technology stack

Follow versions pinned in the repo (`package.json`, `prisma/schema.prisma`). Defaults unless the repo explicitly differs:

- **Runtime**: **Node.js** (LTS), **TypeScript** for all application source.
- **HTTP**: **Express.js** — routers, middleware, JSON body parsing.
- **ORM**: **Prisma 7** with **MySQL** (`provider = "mysql"` or project-specific adapter — match `schema.prisma` and official Prisma 7 docs).
- **Validation**: **Zod** (preferred, pairs with todoist-ui) or the library already in `package.json` — validate at the boundary (body/query/params) before service/DB.

## Path aliases (đồng bộ với todoist-ui)

- **`@/*`** → `src/*` — khai báo trong `tsconfig.json` (`baseUrl` + `paths`).
- Import mã ứng dụng dạng `@/lib/...`, `@/services/...`, `@/generated/prisma/client.js` (kèm `.js` cho ESM); tránh `../../../` dài.
- **`npm run build`**: `tsc` rồi **`tsc-alias`** để file trong `dist/` dùng đường dẫn tương đối (Node không hiểu `@/` lúc chạy).
- **Vitest**: alias `@` → `src` trong `vitest.config.ts` để test import giống `src/`.
- **Kiểm tra type cả test**: `tsc --noEmit -p tsconfig.test.json`.

## Product fit — todoist-ui

This API backs a **task/productivity** product: predictable resources, **paginated lists**, explicit **dates/deadlines** (mind timezone storage vs display), and **consistent error shapes** so the UI can show friendly messages. Prefer small, composable modules over a single oversized `app.ts`.

## Architecture (recommended)

1. **Middleware**: request logging (optional), CORS, helmet (if public), auth, rate limit (if needed), body parser, request id.
2. **Router** (`src/routes/*.routes.ts`): mount per-domain routers under `/api/...`; chỉ nối middleware và handler từ controller — không logic nghiệp vụ.
3. **Controller** (`src/controllers/user/*`, `src/controllers/admin/*`): HTTP only — status, headers, Zod, gọi service, send JSON. Tách **user** vs **admin** trong code; URL public giữ nguyên (ví dụ `/api/me` không đổi thành `/api/user/me` trừ khi có migration API có chủ đích).
4. **Service** (`src/services/*.service.ts`): business rules, orchestration, **Prisma calls**; no direct `req`/`res`. `project.service` và `task.service` là **shared** giữa user và admin (admin truyền `userId` đích).
5. **Prisma**: schema + migrations; `PrismaClient` as a **singleton** in production.

Chi tiết cây thư mục và mounts: `.cursor/rules/api/project-structure.mdc`.

Keep validation **DTOs** separate from Prisma **entities** when the API must not expose internal fields.

## HTTP and API shape

- **REST-ish** resources; meaningful **HTTP status codes** (200/201/204/400/401/403/404/409/422/500 as appropriate).
- **Error body** (example): `{ "message": string, "code"?: string }` — Vietnamese `message` for end users; stable `code` optional for UI mapping.
- **Success body**: consistent envelopes if the repo adopts one (e.g. `{ data: T }`); otherwise stay consistent file-to-file.

## Prisma 7 and MySQL

- **Single `PrismaClient`** instance; avoid instantiating per request in production.
- Use **`$transaction`** for multi-step operations that must succeed or fail together.
- **Migrations**: `prisma migrate` workflow; never edit applied DB by hand without a migration in repo.
- **Indexes**: add for frequent filters and sorts (task lists, due dates, foreign keys).
- **Charset/collation**: align with MySQL defaults used in dev/prod (UTF-8).
- **Date/time**: document whether deadlines are stored as UTC `DateTime` and how the UI timezone is applied.

## Security and operational hygiene

- Never log secrets, tokens, or full connection strings.
- Validate and sanitize all external input (Zod or equivalent).
- Use **parameterized** Prisma/raw queries only — no string-concatenated SQL from user input.
- Configure **CORS** to known origins in production; use **helmet** when exposing the API to browsers.

## Maintenance — when the repo grows

When the project adds **`package.json`** and **`prisma/schema.prisma`**, re-read this skill and **align** naming, Prisma provider, and scripts with the actual repo (Prisma 7 config can differ from older major versions).

## What not to do

- Do not apply frontend patterns (React, Tailwind, shadcn) here.
- Do not return stack traces or internal DB errors to clients.
- Do not skip pagination on list endpoints that can grow without bound.

Aim for APIs that feel **designed for todoist-api** — clear layers, typed boundaries, and MySQL/Prisma used **deliberately**, not by accident.
