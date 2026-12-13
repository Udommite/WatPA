import { randomUUID } from "node:crypto";
import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db, transaction } from "./db.ts";
import { admin, defaultRanks, permissionList } from "../shared/model.ts";

type Q = { query: (s: string, p?: any[]) => Promise<{ rows: any[] }> };
const fail = (status: number, message: string) =>
  Object.assign(new Error(message), { status });

// Create the starting ranks of a temple (skips names that already exist). Returns name -> id.
export async function ensureRanks(q: Q, temple: string) {
  const out: Record<string, string> = {};
  for (const [i, r] of defaultRanks.entries()) {
    const row = (
      await q.query(
        "INSERT INTO ranks(id,temple_id,name,description,permissions,signer,sort) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(temple_id,name) DO UPDATE SET name=excluded.name RETURNING id",
        [randomUUID(), temple, r.name, r.description, JSON.stringify(r.permissions), r.signer, i],
      )
    ).rows[0];
    out[r.name] = row.id;
  }
  return out;
}

export const ranksRouter = Router();
const rankBody = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(300).default(""),
  permissions: z.array(z.enum(permissionList)).default([]),
  signer: z.enum(["abbot", "treasurer", "delegate"]).nullable().default(null),
});
// How many active members would still be able to administer after a change.
async function adminsLeft(q: Q, temple: string, rankId: string | null, keepsAdmin: boolean, exceptUser?: string) {
  const r = await q.query(
    `SELECT count(*)::int n FROM temple_memberships m JOIN ranks k ON k.id=m.rank_id
     WHERE m.temple_id=$1 AND m.active AND k.permissions ? 'admin' AND k.id IS DISTINCT FROM $2
       AND ($3::uuid IS NULL OR m.user_id<>$3)`,
    [temple, rankId, exceptUser ?? null],
  );
  const same = rankId && keepsAdmin
    ? (await q.query("SELECT count(*)::int n FROM temple_memberships WHERE temple_id=$1 AND active AND rank_id=$2 AND ($3::uuid IS NULL OR user_id<>$3)", [temple, rankId, exceptUser ?? null])).rows[0].n
    : 0;
  return r.rows[0].n + same;
}
ranksRouter.get("/ranks", async (_req, res) => {
  const u = res.locals.user;
  if (!admin(u)) return res.sendStatus(403);
  res.json(
    await transaction(u.temple_id, async (q) =>
      (
        await q.query(
          `SELECT r.id,r.name,r.description,r.permissions,r.signer,
             (SELECT count(*)::int FROM temple_memberships m WHERE m.rank_id=r.id AND m.active) members
           FROM ranks r WHERE r.temple_id=$1 ORDER BY r.sort,r.name`,
          [u.temple_id],
        )
      ).rows,
    ),
  );
});
ranksRouter.post("/ranks", async (req, res) => {
  const u = res.locals.user;
  if (!admin(u)) return res.sendStatus(403);
  const d = rankBody.parse(req.body),
    id = randomUUID();
  await transaction(u.temple_id, async (q) => {
    if ((await q.query("SELECT 1 FROM ranks WHERE temple_id=$1 AND name=$2", [u.temple_id, d.name])).rows.length)
      throw fail(409, "มีบทบาทชื่อนี้อยู่แล้ว");
    await q.query(
      "INSERT INTO ranks(id,temple_id,name,description,permissions,signer,sort) VALUES($1,$2,$3,$4,$5,$6,(SELECT COALESCE(max(sort),0)+1 FROM ranks WHERE temple_id=$2))",
      [id, u.temple_id, d.name, d.description, JSON.stringify(d.permissions), d.signer],
    );
  });
  res.json({ id });
});
ranksRouter.put("/ranks/:id", async (req, res) => {
  const u = res.locals.user,
    id = z.string().uuid().parse(req.params.id);
  if (!admin(u)) return res.sendStatus(403);
  const d = rankBody.parse(req.body);
  await transaction(u.temple_id, async (q) => {
    if (!(await q.query("SELECT 1 FROM ranks WHERE id=$1 AND temple_id=$2", [id, u.temple_id])).rows.length)
      throw fail(404, "ไม่พบบทบาท");
    if ((await q.query("SELECT 1 FROM ranks WHERE temple_id=$1 AND name=$2 AND id<>$3", [u.temple_id, d.name, id])).rows.length)
      throw fail(409, "มีบทบาทชื่อนี้อยู่แล้ว");
    if ((await adminsLeft(q, u.temple_id, id, d.permissions.includes("admin"))) < 1)
      throw fail(400, "ต้องมีผู้ดูแลระบบที่ใช้งานอยู่อย่างน้อย 1 คน");
    await q.query(
      "UPDATE ranks SET name=$3,description=$4,permissions=$5,signer=$6 WHERE id=$1 AND temple_id=$2",
      [id, u.temple_id, d.name, d.description, JSON.stringify(d.permissions), d.signer],
    );
    // Holders of this rank must sign in again so the new abilities apply.
    await q.query(
      "DELETE FROM sessions s USING temple_memberships m WHERE m.user_id=s.user_id AND m.temple_id=s.temple_id AND m.rank_id=$1 AND s.user_id<>$2",
      [id, u.id],
    );
  });
  res.json({ ok: true });
});
ranksRouter.delete("/ranks/:id", async (req, res) => {
  const u = res.locals.user,
    id = z.string().uuid().parse(req.params.id);
  if (!admin(u)) return res.sendStatus(403);
  await transaction(u.temple_id, async (q) => {
    const n = (await q.query("SELECT count(*)::int n FROM temple_memberships WHERE rank_id=$1 AND temple_id=$2", [id, u.temple_id])).rows[0].n;
    if (n) throw fail(409, `ลบไม่ได้ เพราะมีสมาชิก ${n} คนถือบทบาทนี้อยู่ ให้ย้ายไปบทบาทอื่นก่อน`);
    await q.query("DELETE FROM ranks WHERE id=$1 AND temple_id=$2", [id, u.temple_id]);
  });
  res.json({ ok: true });
});

// ---- Members hold one rank each ----
ranksRouter.get("/members", async (_req, res) => {
  const u = res.locals.user;
  if (!admin(u)) return res.sendStatus(403);
  res.json(
    (
      await db.query(
        `SELECT u.id,u.name,u.email,m.active,m.rank_id,r.name rank_name,r.permissions,r.signer
         FROM users u JOIN temple_memberships m ON m.user_id=u.id LEFT JOIN ranks r ON r.id=m.rank_id
         WHERE m.temple_id=$1 ORDER BY m.active DESC,r.sort,u.name`,
        [u.temple_id],
      )
    ).rows,
  );
});
const rankOf = async (q: Q, temple: string, id: string) => {
  const r = (await q.query("SELECT id,permissions FROM ranks WHERE id=$1 AND temple_id=$2", [id, temple])).rows[0];
  if (!r) throw fail(400, "ไม่พบบทบาทที่เลือก");
  return r;
};
ranksRouter.post("/members", async (req, res) => {
  const u = res.locals.user;
  if (!admin(u)) return res.sendStatus(403);
  const d = z
    .object({
      email: z.string().email(),
      name: z.string().trim().min(1).max(200),
      password: z.string().min(12).max(200),
      rank_id: z.string().uuid(),
    })
    .parse(req.body);
  const id = randomUUID();
  await transaction(u.temple_id, async (q) => {
    const rank = await rankOf(q, u.temple_id, d.rank_id);
    await q.query("INSERT INTO users(id,email,name,password_hash) VALUES($1,$2,$3,$4)", [
      id,
      d.email.toLowerCase(),
      d.name,
      await bcrypt.hash(d.password, 12),
    ]);
    await q.query(
      "INSERT INTO temple_memberships(temple_id,user_id,role,active,rank_id) VALUES($1,$2,$3,true,$4)",
      [u.temple_id, id, rank.permissions.includes("admin") ? "temple_admin" : "editor", d.rank_id],
    );
  });
  res.json({ id });
});
// Change name, rank or status of a member (and optionally reset the password).
ranksRouter.put("/members/:id", async (req, res) => {
  const u = res.locals.user,
    id = z.string().uuid().parse(req.params.id);
  if (!admin(u)) return res.sendStatus(403);
  const d = z
    .object({
      name: z.string().trim().min(1).max(200),
      rank_id: z.string().uuid(),
      active: z.boolean().default(true),
      password: z.string().min(12).max(200).optional().or(z.literal("")),
    })
    .parse(req.body);
  await transaction(u.temple_id, async (q) => {
    const rank = await rankOf(q, u.temple_id, d.rank_id);
    const makesAdmin = rank.permissions.includes("admin");
    if (id === u.id && (!d.active || !makesAdmin))
      throw fail(400, "ไม่สามารถลดสิทธิ์หรือปิดบัญชีของตัวเองได้");
    if (!makesAdmin || !d.active)
      if ((await adminsLeft(q, u.temple_id, null, false, id)) < 1)
        throw fail(400, "ต้องมีผู้ดูแลระบบที่ใช้งานอยู่อย่างน้อย 1 คน");
    const m = await q.query(
      "UPDATE temple_memberships SET rank_id=$3,role=$4,active=$5 WHERE temple_id=$1 AND user_id=$2 RETURNING user_id",
      [u.temple_id, id, d.rank_id, makesAdmin ? "temple_admin" : "editor", d.active],
    );
    if (!m.rows.length) throw fail(404, "ไม่พบผู้ใช้");
    await q.query("UPDATE users SET name=$2 WHERE id=$1", [id, d.name]);
    if (d.password)
      await q.query("UPDATE users SET password_hash=$2 WHERE id=$1", [id, await bcrypt.hash(d.password, 12)]);
    if (id !== u.id)
      await q.query("DELETE FROM sessions WHERE temple_id=$1 AND user_id=$2", [u.temple_id, id]);
  });
  res.json({ ok: true });
});
