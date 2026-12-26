// Applies pending migrations. Runs in the image as an Argo CD PreSync job, so a
// failed migration stops the rollout and the old version keeps serving.
//
// drizzle's own migrator, not `drizzle-kit migrate`: the image then needs only
// drizzle-orm and pg.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
  console.log("migrations applied");
} finally {
  await client.end();
}
