import app from "./app";
import { logger } from "./lib/logger";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { startCallbackReminderScheduler } from "./lib/callback-push";

async function runStartupMigrations(): Promise<boolean> {
  try {
    await db.execute(sql`CREATE EXTENSION IF NOT EXISTS pgcrypto`);
    await db.execute(sql`
      CREATE OR REPLACE FUNCTION auto_hash_password()
      RETURNS TRIGGER AS $$
      BEGIN
        IF NEW.password_hash IS NOT NULL
           AND NEW.password_hash NOT LIKE '$2%'
           AND NEW.password_hash NOT SIMILAR TO '[0-9a-f]{128}\\.[0-9a-f]{32}'
        THEN
          NEW.password_hash := crypt(NEW.password_hash, gen_salt('bf', 10));
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql
    `);
    await db.execute(sql`
      DROP TRIGGER IF EXISTS trg_auto_hash_password ON counter_users
    `);
    await db.execute(sql`
      CREATE TRIGGER trg_auto_hash_password
        BEFORE INSERT OR UPDATE OF password_hash ON counter_users
        FOR EACH ROW EXECUTE FUNCTION auto_hash_password()
    `);
    logger.info("Password auto-hash trigger installed");
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS counter_competitions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        prize_cents INTEGER NOT NULL DEFAULT 0,
        month TEXT,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        criteria_type TEXT NOT NULL DEFAULT 'manual',
        criteria_value INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await db.execute(sql`ALTER TABLE counter_competitions ADD COLUMN IF NOT EXISTS criteria_type TEXT NOT NULL DEFAULT 'manual'`);
    await db.execute(sql`ALTER TABLE counter_competitions ADD COLUMN IF NOT EXISTS criteria_value INTEGER NOT NULL DEFAULT 0`);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS counter_competition_awards (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        competition_id UUID NOT NULL REFERENCES counter_competitions(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES counter_users(id) ON DELETE CASCADE,
        month TEXT NOT NULL,
        prize_cents INTEGER NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        awarded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    logger.info("Competition tables ready");
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS callback_push_subscriptions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        agent_id UUID NOT NULL REFERENCES counter_users(id) ON DELETE CASCADE,
        endpoint TEXT NOT NULL UNIQUE,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL,
        user_agent TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS callback_reminder_deliveries (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        callback_id UUID NOT NULL REFERENCES callbacks(id) ON DELETE CASCADE,
        subscription_id UUID NOT NULL REFERENCES callback_push_subscriptions(id) ON DELETE CASCADE,
        milestone TEXT NOT NULL,
        payload TEXT NOT NULL DEFAULT '{}',
        status TEXT NOT NULL DEFAULT 'pending',
        delivered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT callback_reminder_delivery_unique UNIQUE (callback_id, subscription_id, milestone)
      )
    `);
    await db.execute(sql`ALTER TABLE callback_reminder_deliveries ADD COLUMN IF NOT EXISTS payload TEXT NOT NULL DEFAULT '{}'`);
    await db.execute(sql`ALTER TABLE callback_reminder_deliveries ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending'`);
    await db.execute(sql`ALTER TABLE callback_reminder_deliveries ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);
    logger.info("Callback push tables ready");
    return true;
  } catch (err) {
    logger.warn({ err }, "Startup migration warning (non-fatal)");
    return false;
  }
}

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }
  logger.info({ port }, "Server listening");
  void runStartupMigrations().then((ready) => {
    if (ready) {
      startCallbackReminderScheduler();
    } else {
      logger.error("Callback push scheduler not started because database setup failed");
    }
  });
});
