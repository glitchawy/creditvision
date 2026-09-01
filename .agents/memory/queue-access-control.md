---
name: Queue access control
description: Permission boundary for queue viewing and queue mutations.
---

Regular signed-in agents have read-only access to queue turns and call history. Creating or deleting queues, adding or removing agents, and acknowledging calls are admin-only operations.

**Why:** Queue rotation changes and acknowledgments affect every agent, so a normal agent should be able to monitor the queue without changing shared state.

**How to apply:** Keep the UI controls hidden for regular agents, offer an inline admin-password unlock in Queue Stacks, and enforce the same boundary in the API using the existing verified admin password header/session. Do not rely on UI hiding alone.