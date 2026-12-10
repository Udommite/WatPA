import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { transaction } from "./db.ts";
import { canRead, canWrite, isAbbot } from "../shared/model.ts";
import { storeFile, readStored, removeStored } from "./files.ts";
export const archive = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
});
const meta = z.object({
  year: z.coerce.number().int().min(2400).max(2700),
  title: z.string().trim().min(1).max(300),
  note: z.string().max(2000).default(""),
});
// Search by year (พ.ศ.) and/or words in the title.
archive.get("/archive", async (req, res) => {
  const u = res.locals.user;
  if (!canRead(u, "documents")) return res.sendStatus(403);
  const year = req.query.year ? Number(req.query.year) : null,
    q = String(req.query.q || "").trim();
  const rows = await transaction(
    u.temple_id,
    async (db) =>
      (
        await db.query(
          `SELECT a.id,a.year,a.title,a.note,a.created_at,a.updated_at,f.id file_id,f.name file_name,f.mime,f.bytes,c.name created_by_name
           FROM archive_docs a JOIN stored_files f ON f.id=a.file_id JOIN users c ON c.id=a.created_by
           WHERE a.temple_id=$1 AND ($2::int IS NULL OR a.year=$2) AND ($3='' OR a.title ILIKE '%'||$3||'%' OR a.note ILIKE '%'||$3||'%')
           ORDER BY a.year DESC,a.created_at DESC LIMIT 500`,
          [u.temple_id, year, q.replace(/[%_\\]/g, "")],
        )
      ).rows,
  );
  res.json(rows);
});
archive.post("/archive", upload.single("file"), async (req, res) => {
  const u = res.locals.user;
  if (!canWrite(u, "documents"))
    return res.status(403).json({ error: "ไม่มีสิทธิ์เพิ่มเอกสาร" });
  const d = meta.parse(req.body);
  if (!req.file) throw new Error("กรุณาเลือกไฟล์เอกสาร");
  const id = randomUUID();
  await transaction(u.temple_id, async (q) => {
    const f = await storeFile(q, u, "archive", id, req.file!);
    await q.query(
      "INSERT INTO archive_docs(id,temple_id,year,title,note,file_id,created_by) VALUES($1,$2,$3,$4,$5,$6,$7)",
      [id, u.temple_id, d.year, d.title, d.note, f.id, u.id],
    );
  });
  res.json({ id });
});
// Fix a wrong year or title. Only people who can write documents.
archive.put("/archive/:id", async (req, res) => {
  const u = res.locals.user;
  if (!canWrite(u, "documents")) return res.sendStatus(403);
  const id = z.string().uuid().parse(req.params.id),
    d = meta.parse(req.body);
  await transaction(u.temple_id, async (q) => {
    await q.query(
      "UPDATE archive_docs SET year=$1,title=$2,note=$3,updated_at=now() WHERE id=$4 AND temple_id=$5",
      [d.year, d.title, d.note, id, u.temple_id],
    );
  });
  res.json({ ok: true });
});
archive.delete("/archive/:id", async (req, res) => {
  const u = res.locals.user;
  if (!isAbbot(u))
    return res.status(403).json({ error: "เฉพาะเจ้าอาวาสหรือผู้ดูแลระบบ" });
  const id = z.string().uuid().parse(req.params.id);
  let file = "";
  await transaction(u.temple_id, async (q) => {
    const r = await q.query(
      "DELETE FROM archive_docs WHERE id=$1 AND temple_id=$2 RETURNING file_id",
      [id, u.temple_id],
    );
    file = r.rows[0]?.file_id || "";
    if (file)
      await q.query("DELETE FROM stored_files WHERE id=$1 AND temple_id=$2", [
        file,
        u.temple_id,
      ]);
  });
  if (file) await removeStored(u.temple_id, file);
  res.json({ ok: true });
});
export const files = Router();
files.get("/files/:id", async (req, res) => {
  const u = res.locals.user,
    id = z.string().uuid().parse(req.params.id);
  const f = await transaction(u.temple_id, (q) => readStored(q, u, id));
  if (!f) return res.sendStatus(404);
  res.setHeader("Content-Type", f.row.mime);
  res.setHeader(
    "Content-Disposition",
    "inline; filename*=UTF-8''" + encodeURIComponent(f.row.name),
  );
  res.send(f.bytes);
});
