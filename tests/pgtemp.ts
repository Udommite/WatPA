import "dotenv/config";
import pg from "pg";
import { randomBytes } from "node:crypto";

// Each test file gets its own empty database on the real PostgreSQL server
// named by DATABASE_URL (the role needs CREATEDB). It is dropped afterwards.
export async function createTempDatabase() {
  const admin = new URL(process.env.DATABASE_URL || "");
  const name = "watassets_test_" + randomBytes(5).toString("hex");
  const pool = new pg.Pool({ connectionString: admin.toString() });
  await pool.query(`CREATE DATABASE ${name}`);
  await pool.end();
  const url = new URL(admin);
  url.pathname = "/" + name;
  return {
    url: url.toString(),
    async drop() {
      const p = new pg.Pool({ connectionString: admin.toString() });
      await p.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      await p.end();
    },
  };
}
