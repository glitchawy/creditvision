# Threat Model

## Project Overview

Publicly deployed pnpm monorepo with an Express 5 API (`artifacts/api-server`) and a React/Vite agent portal (`artifacts/us-time-zones`). The production system supports debt-settlement call-center workflows: agent login, call and enrollment tracking, callback scheduling, compliance verifications, queue management, and multiple OpenAI-backed assistant features. A separate `mockup-sandbox` artifact is development-only and out of scope unless production reachability is demonstrated.

## Assets

- **Agent accounts and identity context** — usernames, password hashes, user IDs, incentive-plan assignments. Compromise allows impersonation and unauthorized changes to agent-facing records.
- **Operational and performance data** — call counts, talk time, enrollments, leaderboard standings, agent goals, competitions, announcements, and queue state. Tampering affects compensation, reporting, and business operations.
- **Customer-related workflow data** — callback records include client names and phone numbers; compliance verification records include enrollment identifiers and structured checklist answers that may encode sensitive client details.
- **LLM-backed business tools** — OpenAI-backed summarization, objection handling, and compliance guidance endpoints consume paid API capacity and may process sensitive call or enrollment context.
- **Application secrets** — `ADMIN_PASSWORD`, `SESSION_SECRET`, database credentials, and OpenAI API credentials. Exposure would enable privileged access or API abuse.
- **Production logs** — pino application logs can retain AI prompts, AI responses, and other workflow context if routes log request-derived content.

## Trust Boundaries

- **Browser to API** — all portal traffic crosses an untrusted client/server boundary. Client-side session state and headers must not be treated as proof of identity.
- **Public internet to deployed API** — deployment visibility is public, so any unauthenticated route is reachable by arbitrary internet users.
- **API to PostgreSQL** — the API has direct read/write access to operational and customer workflow data.
- **API to OpenAI** — multiple routes invoke OpenAI using server-held credentials; unauthenticated or unbounded access can create cost and data-exposure risk.
- **Regular agent to admin boundary** — admin analytics, agent-goal management, and password-reset operations require server-side privileged access controls.
- **Runtime to logging boundary** — sensitive business and customer content sent through assistant workflows must not be copied into broadly accessible log sinks.
- **Production vs dev-only artifacts** — `artifacts/mockup-sandbox` is assumed non-production per platform guidance and should usually be ignored during production vulnerability analysis.

## Scan Anchors

- **Production entry points**: `artifacts/api-server/src/app.ts`, `artifacts/api-server/src/routes/*.ts`, `artifacts/us-time-zones/src/App.tsx`, `artifacts/us-time-zones/src/pages/*.tsx`
- **Highest-risk code areas**: `artifacts/api-server/src/routes/counter.ts`, `queue.ts`, `call-signal.ts`, `callbacks.ts`, `enrollment-verifications.ts`, `knowledge-ask.ts`, `summarize.ts`, `objection-handler.ts`
- **Public surfaces**: unauthenticated API routes under `/api`, especially `/counter/register`, `/counter/leaderboard`, `/counter/call-signal/*`, `/counter/announcements`, and any route that accepts a user ID or header-based identity from the client
- **Admin surfaces**: routes guarded only by `x-admin-secret` in `counter.ts`, `admin-analytics.ts`, `agent-goals.ts`, and `announcements.ts`
- **Sensitive logging surfaces**: success/error logs in AI and analytics routes, especially where prompts, transcripts, screenshots, or generated content are included in `logger.*` payloads
- **Dev-only areas usually out of scope**: `artifacts/mockup-sandbox/**`, local scripts, codegen support under `lib/api-spec/**`

## Threat Categories

### Spoofing

The portal stores the effective session in browser `localStorage` as a JSON object containing the agent ID, username, and plan. The API must not trust client-supplied user IDs, `x-agent-id`, or similar headers as identity. Public users also must not be able to create arbitrary internal agent identities or perform identity-changing actions such as password changes without first presenting a server-verified session bound to that account.

### Tampering

Operational routes update call stats, enrollments, leads, callbacks, queue state, and other compensation-relevant records. The server must enforce that agents can only modify their own records and that shared operational resources such as queues cannot be altered by arbitrary newly created or low-trust accounts. Client-side UI restrictions are not a security control.

### Information Disclosure

Callback and verification records can contain client phone numbers, enrollment identifiers, and structured compliance answers. Public routes must not expose internal leaderboard metrics, announcements, live call-status telemetry, or other business-sensitive workflow data. AI routes also must not copy customer or enrollment context into production logs or analytics sinks that have a broader audience than the originating workflow.

### Denial of Service

Several public or semi-public routes invoke OpenAI or accept relatively large JSON bodies. The production API must rate-limit or otherwise constrain high-cost operations, and password-based authentication or admin-secret verification paths must also be throttled so they cannot be abused for brute-force attacks or service degradation.

### Elevation of Privilege

Admin functions and user-specific records must not be reachable solely by knowing another user ID, setting a custom header, or guessing a shared secret. The system must enforce server-side authorization for user-to-user separation and for the admin boundary, and it must treat unauthenticated registration, unauthenticated password-change paths, and shared-secret-only admin routes as likely privilege-escalation hotspots.