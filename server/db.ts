import { project } from "./project.ts";
import "dotenv/config";
import pg from "pg";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
// DATA_DIR only holds uploaded files (photos, scans). All records live in PostgreSQL.
export const dataDir = path.resolve(process.env.DATA_DIR || "data");
await mkdir(dataDir, { recursive: true });
if (!process.env.DATABASE_URL)
  throw new Error(
    "ต้องตั้งค่า DATABASE_URL ของ PostgreSQL ในไฟล์ .env (ดู .env.example)",
  );
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
type Q = { query: (sql: string, params?: any[]) => Promise<{ rows: any[] }> };
export const db: Q = pool;
const files = ["001.sql", "002-domain.sql", "003-access-finance.sql", "004-loans-reminders.sql", "005-treasurer-check.sql", "006-temple-profile.sql", "007-ranks.sql", "008-role-wording.sql"];
const migration = (
  await Promise.all(
    files.map((f) =>
      readFile(new URL("./migrations/" + f, import.meta.url), "utf8"),
    ),
  )
).join("\n");
await pool.query(migration);
export async function transaction<T>(
  tenant: string,
  fn: (q: Q) => Promise<T>,
): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query("SELECT set_config('app.temple_id',$1,true)", [tenant]);
    const result = await fn(c);
    await c.query("COMMIT");
    return result;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
export async function close() {
  await pool.end();
}

await transaction("", async (q) => {
  for (const r of (
    await q.query(
      "SELECT * FROM records ORDER BY CASE kind WHEN 'category' THEN 1 WHEN 'location' THEN 2 WHEN 'asset' THEN 3 ELSE 4 END",
    )
  ).rows)
    await project(q, r);
});
