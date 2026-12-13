import { project } from "./project.ts";
import { isDeepStrictEqual } from "node:util";
import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import bcrypt from "bcryptjs";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { mkdir, writeFile, readFile, rm } from "node:fs/promises";
import path from "node:path";
import multer from "multer";
import sharp from "sharp";
import { z } from "zod";
import { db, transaction, dataDir } from "./db.ts";
import {
  assetSchema,
  admin,
  isAbbot,
  canRead,
  canWrite,
  roles,
  modules,
} from "../shared/model.ts";
import { finance } from "./finance.ts";
import { archive, files as fileRoutes } from "./archive.ts";
import { applyDefaults } from "./defaults.ts";
const app = express();
app.disable("x-powered-by");
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        imgSrc: ["'self'", "blob:", "data:"],
        scriptSrc: ["'self'"],
        connectSrc: ["'self'"],
        frameSrc: ["'self'", "blob:"],
      },
    },
  }),
);
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use("/api", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});
app.use("/api", (req, res, next) => {
  if (
    !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
    req.get("x-watassets") !== "1"
  )
    return res.status(403).json({ error: "Invalid request origin" });
  next();
});
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const loginLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
});
app.post("/api/login", loginLimit, async (req, res) => {
  const { email, password } = z
    .object({ email: z.string().email(), password: z.string().max(200) })
    .parse(req.body);
  const user = (
    await db.query("SELECT * FROM users WHERE email=$1", [email.toLowerCase()])
  ).rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash)))
    return res.status(401).json({ error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });
  const m = (
    await db.query(
      "SELECT * FROM temple_memberships WHERE user_id=$1 AND active=true ORDER BY temple_id",
      [user.id],
    )
  ).rows[0];
  if (!m) return res.status(403).json({ error: "บัญชีไม่มีสิทธิ์เข้าถึงวัด" });
  const token = randomBytes(32).toString("hex");
  await db.query(
    "INSERT INTO sessions(token_hash,user_id,temple_id,expires_at) VALUES($1,$2,$3,now()+interval '8 hours')",
    [hash(token), user.id, m.temple_id],
  );
  res
    .cookie("wat_session", token, {
      httpOnly: true,
      secure: process.env.COOKIE_SECURE === "true",
      sameSite: "strict",
      maxAge: 8 * 3600000,
      path: "/",
    })
    .json({ ok: true });
});
app.use("/api", async (req, res, next) => {
  const token = req.cookies.wat_session;
  if (!token) return res.status(401).json({ error: "กรุณาเข้าสู่ระบบ" });
  const user = (
    await db.query(
      "SELECT u.id,u.name,u.email,s.temple_id,m.role,m.modules,m.signer,t.name temple_name,t.profile temple_profile,s.expires_at FROM sessions s JOIN users u ON u.id=s.user_id JOIN temple_memberships m ON m.user_id=u.id AND m.temple_id=s.temple_id JOIN temples t ON t.id=s.temple_id WHERE s.token_hash=$1 AND s.expires_at>now() AND m.active=true",
      [hash(token)],
    )
  ).rows[0];
  if (!user)
    return res
      .status(401)
      .json({ error: "สิทธิ์หรือเซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่" });
  res.locals.user = user;
  next();
});
app.get("/api/me", (_req, res) =>
  res.json({
    ...res.locals.user,
    offline_until: new Date(Date.now() + 8 * 3600000).toISOString(),
  }),
);
// Admin sets the temple's name and general information.
app.put("/api/temple", async (req, res) => {
  const u = res.locals.user;
  if (!admin(u)) return res.sendStatus(403);
  const d = z
    .object({
      name: z.string().trim().min(1).max(200),
      address: z.string().trim().max(500).default(""),
      phone: z.string().trim().max(60).default(""),
      abbot_name: z.string().trim().max(200).default(""),
      treasurer_name: z.string().trim().max(200).default(""),
    })
    .parse(req.body);
  const { name, ...profile } = d;
  await db.query("UPDATE temples SET name=$2,profile=$3 WHERE id=$1", [
    u.temple_id,
    name,
    JSON.stringify(profile),
  ]);
  res.json({ temple_name: name, temple_profile: profile });
});
// Audit log: every create / edit / cancel / delete in the assets and finance systems.
// Only the abbot and admins may read it.
const auditSql = `
  SELECT * FROM (
    SELECT a.id::text id,a.created_at,a.user_id,u.name user_name,a.action,'assets' area,
      COALESCE(r.kind,'asset') kind,a.entity_id::text entity_id,
      COALESCE(a.after_data->>'name',a.before_data->>'name',a.before_data->>'kind','') subject,
      ''::text note,a.before_data,a.after_data
    FROM asset_audit_logs a JOIN users u ON u.id=a.user_id LEFT JOIN records r ON r.id=a.entity_id
    WHERE a.temple_id=$1
    UNION ALL
    SELECT h.id::text,h.created_at,h.user_id,u.name,h.action,'finance','fin_entry',h.entry_id::text,
      COALESCE(e.detail,h.after_data->>'detail',h.before_data->>'detail',''),h.note,h.before_data,h.after_data
    FROM fin_history h JOIN users u ON u.id=h.user_id LEFT JOIN fin_entries e ON e.id=h.entry_id
    WHERE h.temple_id=$1
  ) x`;
app.get("/api/audit", async (req, res) => {
  const u = res.locals.user;
  if (!isAbbot(u)) return res.sendStatus(403);
  const f = z
    .object({
      user: z.string().uuid().optional(),
      action: z.string().max(40).optional(),
      area: z.enum(["assets", "finance"]).optional(),
      q: z.string().max(100).optional(),
      before: z.string().max(40).optional(),
    })
    .parse(req.query);
  const limit = 50;
  const out = await transaction(u.temple_id, async (q) => {
    const rows = (
      await q.query(
        auditSql +
          ` WHERE ($2::uuid IS NULL OR user_id=$2) AND ($3::text IS NULL OR action=$3)
            AND ($4::text IS NULL OR area=$4)
            AND ($5::text IS NULL OR subject ILIKE '%'||$5||'%' OR note ILIKE '%'||$5||'%' OR user_name ILIKE '%'||$5||'%')
            AND ($6::timestamptz IS NULL OR created_at<$6)
          ORDER BY created_at DESC LIMIT ${limit + 1}`,
        [u.temple_id, f.user ?? null, f.action ?? null, f.area ?? null, f.q || null, f.before ?? null],
      )
    ).rows;
    const filters = f.before
      ? null
      : {
          users: (
            await q.query(
              "SELECT DISTINCT user_id id,user_name name FROM (" + auditSql + " WHERE true) y ORDER BY name",
              [u.temple_id],
            )
          ).rows,
          actions: (
            await q.query(
              "SELECT DISTINCT action FROM (" + auditSql + " WHERE true) y ORDER BY action",
              [u.temple_id],
            )
          ).rows.map((r: any) => r.action),
        };
    return { rows: rows.slice(0, limit), more: rows.length > limit, filters };
  });
  res.json(out);
});
app.post("/api/logout", async (req, res) => {
  await db.query("DELETE FROM sessions WHERE token_hash=$1", [
    hash(req.cookies.wat_session),
  ]);
  res.clearCookie("wat_session").json({ ok: true });
});
app.get("/api/snapshot", async (_req, res) => {
  const u = res.locals.user;
  if (!canRead(u, "assets"))
    return res.status(403).json({ error: "ไม่มีสิทธิ์ดูทะเบียนทรัพย์สิน" });
  // Assets left off the Office of Buddhism forms are seen only by the abbot and admins.
  const all = isAbbot(u);
  res.json(
    await transaction(u.temple_id, async (q) => {
      const hidden = new Set<string>(
        all
          ? []
          : (await q.query("SELECT id FROM records WHERE temple_id=$1 AND kind='asset' AND data->>'show_in_form'='false'", [u.temple_id])).rows.map((r: any) => r.id),
      );
      return {
        records: (
          await q.query(
            "SELECT * FROM records WHERE temple_id=$1 ORDER BY updated_at",
            [u.temple_id],
          )
        ).rows
          .filter((r: any) => !hidden.has(r.id))
          .map((r: any) => {
            if (r.kind === "asset" && !all) {
              const { show_in_form: _hidden, ...rest } = r.data;
              return { ...r, data: rest };
            }
            return r;
          }),
        images: (
          await q.query("SELECT * FROM asset_images WHERE temple_id=$1", [
            u.temple_id,
          ])
        ).rows.filter((r: any) => !hidden.has(r.asset_id)),
        documents: (
          await q.query("SELECT * FROM asset_documents WHERE temple_id=$1", [
            u.temple_id,
          ])
        ).rows.filter((r: any) => !hidden.has(r.asset_id)),
      };
    }),
  );
});
const opSchema = z.object({
  id: z.string().uuid(),
  entity_id: z.string().uuid(),
  kind: z.enum(["asset", "category", "location", "inventory"]),
  base_revision: z.number().int().nonnegative(),
  data: z.record(z.string(), z.any()),
  reason: z.string().max(1000).optional(),
});
const taxonomy = z.object({
  name: z.string().trim().min(1).max(200),
  parent_id: z.string().uuid().nullable(),
  active: z.boolean(),
  type: z.enum(["movable", "immovable"]).optional(),
  fields: z.array(z.string().max(80)).max(30).optional(),
});
app.post("/api/sync", async (req, res) => {
  const u = res.locals.user,
    op = opSchema.parse(req.body);
  if (!canWrite(u, "assets"))
    return res.status(403).json({ error: "ไม่มีสิทธิ์แก้ไขทะเบียน" });
  if (["category", "location"].includes(op.kind) && !admin(u))
    return res.status(403).json({ error: "เฉพาะผู้ดูแลวัด" });
  const result = await transaction(u.temple_id, async (q) => {
    const prev = (
      await q.query("SELECT * FROM sync_operations WHERE id=$1", [op.id])
    ).rows[0];
    if (prev) {
      if (
        prev.temple_id !== u.temple_id ||
        prev.user_id !== u.id ||
        !isDeepStrictEqual(prev.request, op)
      )
        throw Object.assign(
          new Error("Operation ID already used with different payload"),
          { status: 409 },
        );
      return { status: 200, body: prev.response };
    }
    const old = (
      await q.query(
        "SELECT * FROM records WHERE id=$1 AND temple_id=$2 FOR UPDATE",
        [op.entity_id, u.temple_id],
      )
    ).rows[0];
    if ((old?.revision || 0) !== op.base_revision)
      return {
        status: 409,
        body: { error: "ข้อมูลมีการแก้ไขจากผู้ใช้อื่น", current: old || null },
      };
    if (old && old.kind !== op.kind)
      throw new Error("Entity kind cannot change");
    let data: any = op.data;
    if (op.kind === "asset") {
      data = assetSchema.parse(data);
      // Only the abbot and admins see or change whether an asset is printed on the forms.
      if (!isAbbot(u)) {
        if (old && old.data.show_in_form === false)
          throw Object.assign(new Error("ไม่พบทรัพย์สิน"), { status: 404 });
        data.show_in_form = true;
      }
      if (data.status === "disposed") {
        if (!isAbbot(u))
          throw Object.assign(
            new Error("เฉพาะเจ้าอาวาสหรือผู้ดูแลระบบที่จำหน่ายออกได้"),
            { status: 403 },
          );
        if (!data.disposal_reason)
          throw new Error("กรุณาเลือกเหตุที่จำหน่ายออก");
      } else {
        data.disposal_reason = null;
        data.disposal_date = null;
      }
      for (const [field, kind] of [
        ["category_id", "category"],
        ["location_id", "location"],
      ]) {
        const ref = (
          await q.query(
            "SELECT data FROM records WHERE id=$1 AND temple_id=$2 AND kind=$3 AND deleted_at IS NULL",
            [data[field], u.temple_id, kind],
          )
        ).rows[0];
        if (!ref || ref.data.active === false)
          throw new Error("หมวดหมู่หรือสถานที่ไม่พร้อมใช้งาน");
        if (kind === "category" && ref.data.type !== data.type)
          throw new Error("ประเภททรัพย์สินไม่ตรงกับหมวดหมู่");
      }
      if (old && old.data.location_id !== data.location_id) {
        if (!op.reason?.trim()) throw new Error("กรุณาระบุเหตุผลการย้าย");
        await q.query(
          "INSERT INTO asset_transfers(id,temple_id,asset_id,from_location,to_location,reason,operator_id) VALUES($1,$2,$3,$4,$5,$6,$7)",
          [
            randomUUID(),
            u.temple_id,
            old.id,
            old.data.location_id,
            data.location_id,
            op.reason,
            u.id,
          ],
        );
      }
    } else if (op.kind === "inventory") {
      data = z
        .object({
          name: z.string().min(1).max(200),
          location_id: z.string().uuid().nullable(),
          status: z.enum(["open", "completed"]),
          items: z.record(
            z.string().uuid(),
            z.object({
              result: z.enum([
                "expected",
                "found",
                "missing",
                "damaged",
                "review",
              ]),
              note: z.string().max(1000),
            }),
          ),
        })
        .parse(data);
      if (
        data.status === "completed" &&
        Object.values(data.items).some(
          (item: any) => item.result === "expected",
        )
      )
        throw new Error("Inventory has unchecked items");
      for (const id of Object.keys(data.items)) {
        if (
          !(
            await q.query(
              "SELECT id FROM records WHERE id=$1 AND temple_id=$2 AND kind='asset'",
              [id, u.temple_id],
            )
          ).rows.length
        )
          throw new Error("Invalid inventory asset");
      }
    } else {
      data = taxonomy.parse(data);
      if (op.kind === "category" && !data.type)
        throw new Error("Category requires type");
      let parent = data.parent_id;
      const seen = new Set([op.entity_id]);
      while (parent) {
        if (seen.has(parent)) throw new Error("ลำดับชั้นวนซ้ำ");
        seen.add(parent);
        const row = (
          await q.query(
            "SELECT data FROM records WHERE id=$1 AND temple_id=$2 AND kind=$3 AND deleted_at IS NULL",
            [parent, u.temple_id, op.kind],
          )
        ).rows[0];
        if (!row) throw new Error("Invalid parent");
        parent = row.data.parent_id;
      }
    }
    const row = old
      ? (
          await q.query(
            "UPDATE records SET data=$1,revision=revision+1,updated_by=$2,updated_at=now() WHERE id=$3 AND temple_id=$4 RETURNING *",
            [JSON.stringify(data), u.id, op.entity_id, u.temple_id],
          )
        ).rows[0]
      : (
          await q.query(
            "INSERT INTO records(id,temple_id,kind,data,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$5) RETURNING *",
            [op.entity_id, u.temple_id, op.kind, JSON.stringify(data), u.id],
          )
        ).rows[0];
    await project(q, row);
    await q.query(
      "INSERT INTO asset_audit_logs(id,temple_id,entity_id,user_id,action,before_data,after_data) VALUES($1,$2,$3,$4,$5,$6,$7)",
      [
        randomUUID(),
        u.temple_id,
        row.id,
        u.id,
        old ? "update" : "create",
        old ? JSON.stringify(old.data) : null,
        JSON.stringify(data),
      ],
    );
    await q.query(
      "INSERT INTO sync_operations(id,temple_id,user_id,request,response) VALUES($1,$2,$3,$4,$5)",
      [op.id, u.temple_id, u.id, JSON.stringify(op), JSON.stringify(row)],
    );
    return { status: 200, body: row };
  });
  res.status(result.status).json(result.body);
});
// True when the asset is left off the official forms and the user may not see it.
const hiddenFrom = async (u: any, assetId: string) =>
  (
    await db.query(
      "SELECT 1 FROM records WHERE id=$1 AND temple_id=$2 AND kind='asset' AND data->>'show_in_form'='false'",
      [assetId, u.temple_id],
    )
  ).rows.length > 0;
app.get("/api/history/:id", async (req, res) => {
  z.string().uuid().parse(req.params.id);
  const u = res.locals.user;
  if (!isAbbot(u) && (await hiddenFrom(u, req.params.id)))
    return res.sendStatus(404);
  res.json(
    await transaction(u.temple_id, async (q) => ({
      audit: (
        await q.query(
          "SELECT a.*,u.name operator FROM asset_audit_logs a JOIN users u ON u.id=a.user_id WHERE a.temple_id=$1 AND a.entity_id=$2 ORDER BY a.created_at DESC",
          [u.temple_id, req.params.id],
        )
      ).rows,
      transfers: (
        await q.query(
          "SELECT * FROM asset_transfers WHERE temple_id=$1 AND asset_id=$2 ORDER BY created_at DESC",
          [u.temple_id, req.params.id],
        )
      ).rows,
    })),
  );
});
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
});
app.post("/api/images", upload.single("photo"), async (req, res) => {
  const u = res.locals.user;
  if (!canWrite(u, "assets")) return res.status(403).json({ error: "ไม่มีสิทธิ์" });
  const id = z.string().uuid().parse(req.body.id),
    asset = z.string().uuid().parse(req.body.asset_id),
    caption = z
      .string()
      .max(500)
      .parse(req.body.caption || "");
  if (!req.file) throw new Error("Missing image");
  const processed = await sharp(req.file.buffer, { limitInputPixels: 40000000 })
    .rotate()
    .resize({
      width: 2000,
      height: 2000,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 85 })
    .toBuffer();
  const thumb = await sharp(processed)
    .resize(180, 180, { fit: "cover" })
    .webp({ quality: 75 })
    .toBuffer();
  await transaction(u.temple_id, async (q) => {
    if (
      !(
        await q.query(
          "SELECT id FROM records WHERE id=$1 AND temple_id=$2 AND kind='asset'",
          [asset, u.temple_id],
        )
      ).rows.length
    )
      throw new Error("Asset unavailable");
    const existing = (
      await q.query("SELECT * FROM asset_images WHERE id=$1", [id])
    ).rows[0];
    if (existing) {
      if (existing.temple_id !== u.temple_id || existing.asset_id !== asset)
        throw new Error("Image ID unavailable");
      return;
    }
    const dir = path.join(dataDir, "objects", u.temple_id);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, id + ".webp"), processed);
    await writeFile(path.join(dir, id + "-thumb.webp"), thumb);
    await q.query(
      "INSERT INTO asset_images(id,temple_id,asset_id,caption,mime,bytes,created_by) VALUES($1,$2,$3,$4,$5,$6,$7)",
      [id, u.temple_id, asset, caption, "image/webp", processed.length, u.id],
    );
  });
  res.json({ id, ok: true });
});
app.get("/api/images/:id", async (req, res) => {
  const id = z.string().uuid().parse(req.params.id),
    u = res.locals.user;
  const found = await transaction(
    u.temple_id,
    async (q) =>
      (
        await q.query(
          "SELECT id FROM asset_images WHERE id=$1 AND temple_id=$2 AND ($3::boolean OR asset_id NOT IN (SELECT id FROM records WHERE temple_id=$2 AND kind='asset' AND data->>'show_in_form'='false'))",
          [id, u.temple_id, isAbbot(u)],
        )
      ).rows.length,
  );
  if (!found) return res.sendStatus(404);
  res
    .type("webp")
    .send(
      await readFile(
        path.join(
          dataDir,
          "objects",
          u.temple_id,
          id + (req.query.thumb === "1" ? "-thumb" : "") + ".webp",
        ),
      ),
    );
});
app.post("/api/documents", upload.single("document"), async (req, res) => {
  const u = res.locals.user;
  if (!canWrite(u, "assets")) return res.status(403).json({ error: "ไม่มีสิทธิ์" });
  const id = z.string().uuid().parse(req.body.id),
    asset = z.string().uuid().parse(req.body.asset_id),
    name = z.string().min(1).max(200).parse(req.body.name);
  if (!req.file || req.file.buffer.subarray(0, 5).toString() !== "%PDF-")
    throw new Error("รองรับเอกสาร PDF เท่านั้น");
  await transaction(u.temple_id, async (q) => {
    if (
      !(
        await q.query(
          "SELECT id FROM records WHERE id=$1 AND temple_id=$2 AND kind='asset'",
          [asset, u.temple_id],
        )
      ).rows.length
    )
      throw new Error("Asset unavailable");
    const existing = (
      await q.query("SELECT * FROM asset_documents WHERE id=$1", [id])
    ).rows[0];
    if (existing) {
      if (existing.temple_id !== u.temple_id || existing.asset_id !== asset)
        throw new Error("Document ID unavailable");
      return;
    }
    const dir = path.join(dataDir, "objects", u.temple_id);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, id + ".pdf"), req.file!.buffer);
    await q.query(
      "INSERT INTO asset_documents(id,temple_id,asset_id,name,bytes,created_by) VALUES($1,$2,$3,$4,$5,$6)",
      [id, u.temple_id, asset, name, req.file!.size, u.id],
    );
  });
  res.json({ id, ok: true });
});
app.get("/api/documents/:id", async (req, res) => {
  const id = z.string().uuid().parse(req.params.id),
    u = res.locals.user;
  const row = await transaction(
    u.temple_id,
    async (q) =>
      (
        await q.query(
          "SELECT * FROM asset_documents WHERE id=$1 AND temple_id=$2 AND ($3::boolean OR asset_id NOT IN (SELECT id FROM records WHERE temple_id=$2 AND kind='asset' AND data->>'show_in_form'='false'))",
          [id, u.temple_id, isAbbot(u)],
        )
      ).rows[0],
  );
  if (!row) return res.sendStatus(404);
  res.setHeader("Content-Disposition", 'attachment; filename="document.pdf"');
  res
    .type("application/pdf")
    .send(
      await readFile(path.join(dataDir, "objects", u.temple_id, id + ".pdf")),
    );
});
app.get("/api/members", async (_req, res) => {
  const u = res.locals.user;
  if (!admin(u)) return res.sendStatus(403);
  res.json(
    (
      await db.query(
        "SELECT u.id,u.name,u.email,m.role,m.modules,m.signer,m.active FROM users u JOIN temple_memberships m ON m.user_id=u.id WHERE m.temple_id=$1",
        [u.temple_id],
      )
    ).rows,
  );
});
app.post("/api/members", async (req, res) => {
  const u = res.locals.user;
  if (!admin(u)) return res.sendStatus(403);
  const d = z
    .object({
      email: z.string().email(),
      name: z.string().min(1),
      password: z.string().min(12).max(200),
      role: z.enum(roles).refine((r) => r !== "super_admin"),
      modules: z.array(z.enum(modules)).default([...modules]),
      signer: z.enum(["treasurer", "delegate"]).nullable().default(null),
    })
    .parse(req.body);
  const id = randomUUID();
  await transaction(u.temple_id, async (q) => {
    await q.query(
      "INSERT INTO users(id,email,name,password_hash) VALUES($1,$2,$3,$4)",
      [id, d.email.toLowerCase(), d.name, await bcrypt.hash(d.password, 12)],
    );
    await q.query(
      "INSERT INTO temple_memberships(temple_id,user_id,role,active,modules,signer) VALUES($1,$2,$3,true,$4,$5)",
      [u.temple_id, id, d.role, JSON.stringify(d.modules), d.signer],
    );
  });
  res.json({ id });
});
// Change the name, role, systems or signer of an existing member (and optionally reset the password).
app.put("/api/members/:id", async (req, res) => {
  const u = res.locals.user,
    id = z.string().uuid().parse(req.params.id);
  if (!admin(u)) return res.sendStatus(403);
  const d = z
    .object({
      name: z.string().trim().min(1).max(200),
      role: z.enum(roles).refine((r) => r !== "super_admin"),
      modules: z.array(z.enum(modules)).default([...modules]),
      signer: z.enum(["treasurer", "delegate"]).nullable().default(null),
      active: z.boolean().default(true),
      password: z.string().min(12).max(200).optional().or(z.literal("")),
    })
    .parse(req.body);
  if (id === u.id && (!d.active || !admin(d.role)))
    throw Object.assign(new Error("ไม่สามารถลดสิทธิ์หรือปิดบัญชีของตัวเองได้"), { status: 400 });
  await transaction(u.temple_id, async (q) => {
    const m = await q.query(
      "UPDATE temple_memberships SET role=$3,modules=$4,signer=$5,active=$6 WHERE temple_id=$1 AND user_id=$2 RETURNING role",
      [u.temple_id, id, d.role, JSON.stringify(d.modules), d.signer, d.active],
    );
    if (!m.rows.length) throw Object.assign(new Error("ไม่พบผู้ใช้"), { status: 404 });
    await q.query("UPDATE users SET name=$2 WHERE id=$1", [id, d.name]);
    if (d.password)
      await q.query("UPDATE users SET password_hash=$2 WHERE id=$1", [id, await bcrypt.hash(d.password, 12)]);
    // Role, systems or password changed: make them sign in again so the new rights apply.
    if (id !== u.id)
      await q.query("DELETE FROM sessions WHERE temple_id=$1 AND user_id=$2", [u.temple_id, id]);
  });
  res.json({ ok: true });
});
app.post("/api/members/:id/revoke", async (req, res) => {
  const u = res.locals.user,
    id = z.string().uuid().parse(req.params.id);
  if (!admin(u) || id === u.id) return res.sendStatus(403);
  await transaction(u.temple_id, async (q) => {
    await q.query(
      "UPDATE temple_memberships SET active=false WHERE temple_id=$1 AND user_id=$2",
      [u.temple_id, id],
    );
    await q.query("DELETE FROM sessions WHERE temple_id=$1 AND user_id=$2", [
      u.temple_id,
      id,
    ]);
  });
  res.json({ ok: true });
});
app.post("/api/defaults", async (_req, res) => {
  const u = res.locals.user;
  if (!admin(u)) return res.sendStatus(403);
  res.json({ added: await applyDefaults(u.temple_id, u.id) });
});
// Categories and locations can be removed only while nothing refers to them.
app.delete("/api/records/:id", async (req, res) => {
  const u = res.locals.user,
    id = z.string().uuid().parse(req.params.id);
  if (!admin(u)) return res.sendStatus(403);
  await transaction(u.temple_id, async (q) => {
    const r = (
      await q.query(
        "SELECT * FROM records WHERE id=$1 AND temple_id=$2 AND kind IN ('category','location','asset','inventory') AND deleted_at IS NULL FOR UPDATE",
        [id, u.temple_id],
      )
    ).rows[0];
    if (!r) throw Object.assign(new Error("ไม่พบรายการ"), { status: 404 });
    // Assets and inventory rounds are removed (soft) without any "in use" check;
    // their photos, documents and history stay on the server for the audit trail.
    if (r.kind === "asset" || r.kind === "inventory") {
      if (r.kind === "asset") {
        const open = Number(
          (
            await q.query(
              "SELECT count(*) n FROM records WHERE temple_id=$1 AND kind='inventory' AND deleted_at IS NULL AND data->>'status'='open' AND data->'items' ? $2",
              [u.temple_id, id],
            )
          ).rows[0].n,
        );
        if (open)
          throw Object.assign(
            new Error(`ลบไม่ได้ เพราะอยู่ในรอบตรวจนับที่ยังไม่ปิด ${open} รอบ`),
            { status: 409 },
          );
        await q.query("UPDATE assets SET deleted_at=now() WHERE id=$1 AND temple_id=$2", [id, u.temple_id]);
      } else {
        await q.query("DELETE FROM inventory_session_items WHERE session_id=$1 AND temple_id=$2", [id, u.temple_id]);
        await q.query("DELETE FROM inventory_sessions WHERE id=$1 AND temple_id=$2", [id, u.temple_id]);
      }
      await q.query(
        "UPDATE records SET deleted_at=now(),revision=revision+1,updated_by=$3,updated_at=now() WHERE id=$1 AND temple_id=$2",
        [id, u.temple_id, u.id],
      );
      await q.query(
        "INSERT INTO asset_audit_logs(id,temple_id,entity_id,user_id,action,before_data,after_data) VALUES($1,$2,$3,$4,'delete',$5,NULL)",
        [randomUUID(), u.temple_id, id, u.id, JSON.stringify(r.data)],
      );
      return;
    }
    const col = r.kind === "category" ? "category_id" : "location_id";
    const used = Number(
      (
        await q.query(
          `SELECT count(*) n FROM assets WHERE temple_id=$1 AND ${col}=$2`,
          [u.temple_id, id],
        )
      ).rows[0].n,
    );
    const kids = Number(
      (
        await q.query(
          "SELECT count(*) n FROM records WHERE temple_id=$1 AND kind=$2 AND deleted_at IS NULL AND data->>'parent_id'=$3",
          [u.temple_id, r.kind, id],
        )
      ).rows[0].n,
    );
    const moved =
      r.kind === "location"
        ? Number(
            (
              await q.query(
                "SELECT count(*) n FROM asset_transfers WHERE temple_id=$1 AND (from_location=$2 OR to_location=$2)",
                [u.temple_id, id],
              )
            ).rows[0].n,
          )
        : 0;
    if (used || kids || moved)
      throw Object.assign(
        new Error(
          used
            ? `ลบไม่ได้ เพราะมีทรัพย์สิน ${used} รายการใช้อยู่`
            : kids
              ? `ลบไม่ได้ เพราะมีรายการย่อย ${kids} รายการ`
              : "ลบไม่ได้ เพราะมีประวัติการย้ายทรัพย์สิน ให้ปิดใช้งานแทน",
        ),
        { status: 409 },
      );
    if (r.kind === "category") {
      await q.query(
        "DELETE FROM category_custom_fields WHERE category_id=$1 AND temple_id=$2",
        [id, u.temple_id],
      );
      await q.query("DELETE FROM asset_categories WHERE id=$1 AND temple_id=$2", [id, u.temple_id]);
    } else
      await q.query("DELETE FROM locations WHERE id=$1 AND temple_id=$2", [id, u.temple_id]);
    await q.query(
      "UPDATE records SET deleted_at=now(),revision=revision+1,updated_by=$3,updated_at=now() WHERE id=$1 AND temple_id=$2",
      [id, u.temple_id, u.id],
    );
    await q.query(
      "INSERT INTO asset_audit_logs(id,temple_id,entity_id,user_id,action,before_data,after_data) VALUES($1,$2,$3,$4,'delete',$5,NULL)",
      [randomUUID(), u.temple_id, id, u.id, JSON.stringify(r.data)],
    );
  });
  res.json({ ok: true });
});
// Admin removes one photo or PDF of an asset (rows and bytes).
for (const [route, table, ext] of [
  ["images", "asset_images", ["webp", "-thumb.webp"]],
  ["documents", "asset_documents", ["pdf"]],
] as const) {
  app.delete("/api/" + route + "/:id", async (req, res) => {
    const u = res.locals.user,
      id = z.string().uuid().parse(req.params.id);
    if (!admin(u)) return res.sendStatus(403);
    await transaction(u.temple_id, async (q) => {
      const r = await q.query(`DELETE FROM ${table} WHERE id=$1 AND temple_id=$2 RETURNING asset_id`, [id, u.temple_id]);
      if (!r.rows.length) throw Object.assign(new Error("ไม่พบไฟล์"), { status: 404 });
      await q.query(
        "INSERT INTO asset_audit_logs(id,temple_id,entity_id,user_id,action,before_data,after_data) VALUES($1,$2,$3,$4,'delete_file',$5,NULL)",
        [randomUUID(), u.temple_id, r.rows[0].asset_id, u.id, JSON.stringify({ kind: route, id })],
      );
    });
    for (const e of ext)
      await rm(path.join(dataDir, "objects", u.temple_id, id + (e.startsWith("-") ? e : "." + e)), { force: true });
    res.json({ ok: true });
  });
}
app.use("/api", finance, archive, fileRoutes);
app.use(express.static(path.resolve("dist")));
app.get("/{*path}", (_req, res) =>
  res.sendFile(path.resolve("dist/index.html")),
);
app.use((err: any, _req: any, res: any, _next: any) => {
  console.error(err.message);
  res.status(err.status || (err.code === "23505" ? 409 : 400)).json({
    error:
      err instanceof z.ZodError
        ? err.issues.map((i) => i.path.join(".") + ": " + i.message).join("; ")
        : err.code === "23505"
          ? "รหัสหรืออีเมลซ้ำ"
          : err.message || "ไม่สามารถดำเนินการได้",
  });
});
app.listen(Number(process.env.PORT || 3100), "127.0.0.1", () =>
  console.log("WatAssets: http://127.0.0.1:" + (process.env.PORT || 3100)),
);
