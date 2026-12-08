import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "@shared/schema";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL must be set. Add a PostgreSQL database and set DATABASE_URL.");
}

const url = process.env.DATABASE_URL;
const needsSsl = /sslmode=require/.test(url) || process.env.DATABASE_SSL === "true";

export const pool = new pg.Pool({
  connectionString: url,
  ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
  max: 10,
});
export const db = drizzle(pool, { schema });
