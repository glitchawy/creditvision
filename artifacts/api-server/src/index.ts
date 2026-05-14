import app from "./app";
import { logger } from "./lib/logger";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

async function runStartupMigrations() {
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
  } catch (err) {
    logger.warn({ err }, "Startup migration warning (non-fatal)");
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

runStartupMigrations().then(() => {
  app.listen(port, (err) => {
    if (err) {
      logger.error({ err }, "Error listening on port");
      process.exit(1);
    }
    logger.info({ port }, "Server listening");
  });
});
