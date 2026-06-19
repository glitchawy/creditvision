---
name: Express TS early returns
description: How to write early-return guards in Express 5 route handlers without TypeScript TS7030 errors.
---

In Express 5 + TypeScript strict mode, this pattern causes **TS7030 "Not all code paths return a value"**:

```typescript
// ❌ Bad
router.post("/route", async (req, res) => {
  if (!valid) return res.status(400).json({ error: "bad" });
  // ...more code
});
```

Use this instead:

```typescript
// ✅ Good
router.post("/route", async (req, res) => {
  if (!valid) { res.status(400).json({ error: "bad" }); return; }
  // ...more code
});
```

**Why:** TypeScript sees `res.status().json()` returns `Response`, so `return response` on one path creates a union with the implicit `return undefined` on the other path, causing TS7030 in strict mode. Separating the send and the `return;` keeps the function's return type `void` on all paths.

**How to apply:** Any time you write an early guard in a route handler (auth check, validation check, etc.), use the `{ send; return; }` two-statement pattern.
