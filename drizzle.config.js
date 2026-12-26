// For `npm run db:*` from a machine. On the cluster scripts/migrate.mjs applies
// the same files before each deploy.
//
// Set DATABASE_URL_UNPOOLED only when DATABASE_URL goes through a transaction
// pooler, which cannot hold the session some schema changes need.
import "./lib/env.js";

if (!process.env.DATABASE_URL && !process.env.DATABASE_URL_UNPOOLED) {
  throw new Error("DATABASE_URL is not set, so migrations cannot run.");
}

export default {
  schema: "./lib/db/schema.js",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL,
  },
  strict: true,
  verbose: true,
};
