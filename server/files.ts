import { randomUUID } from "node:crypto";
import { mkdir, writeFile, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { dataDir } from "./db.ts";
import { canRead, type Module } from "../shared/model.ts";
type Q = { query: (s: string, p?: any[]) => Promise<{ rows: any[] }> };
export type FileOwner = "fin_entry" | "fin_statement" | "archive";
const ownerModule: Record<FileOwner, Module> = {
  fin_entry: "finance",
  fin_statement: "finance",
  archive: "documents",
};
// Accept scans and photos only; the type comes from the file bytes, not the name.
export function sniff(buf: Buffer): string | null {
  if (buf.subarray(0, 5).toString() === "%PDF-") return "application/pdf";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)
    return "image/jpeg";
  if (buf.subarray(0, 4).toString("hex") === "89504e47") return "image/png";
  if (
    buf.subarray(0, 4).toString() === "RIFF" &&
    buf.subarray(8, 12).toString() === "WEBP"
  )
    return "image/webp";
  return null;
}
export async function storeFile(
  q: Q,
  u: any,
  owner: FileOwner,
  ownerId: string | null,
  file: { buffer: Buffer; originalname: string },
) {
  const mime = sniff(file.buffer);
  if (!mime) throw new Error("รองรับเฉพาะไฟล์ PDF, JPG, PNG และ WebP");
  const id = randomUUID();
  const dir = path.join(dataDir, "objects", u.temple_id);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, id + ".bin"), file.buffer);
  const name =
    Buffer.from(file.originalname, "latin1").toString("utf8").slice(0, 200) ||
    "ไฟล์แนบ";
  await q.query(
    "INSERT INTO stored_files(id,temple_id,owner_kind,owner_id,name,mime,bytes,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
    [id, u.temple_id, owner, ownerId, name, mime, file.buffer.length, u.id],
  );
  return { id, name, mime, bytes: file.buffer.length };
}
export async function readStored(q: Q, u: any, id: string) {
  const row = (
    await q.query("SELECT * FROM stored_files WHERE id=$1 AND temple_id=$2", [
      id,
      u.temple_id,
    ])
  ).rows[0];
  if (!row || !canRead(u, ownerModule[row.owner_kind as FileOwner])) return null;
  return {
    row,
    bytes: await readFile(
      path.join(dataDir, "objects", u.temple_id, id + ".bin"),
    ),
  };
}
// Remove the bytes of a deleted file (rows are deleted by the caller).
export async function removeStored(temple: string, id: string) {
  await rm(path.join(dataDir, "objects", temple, id + ".bin"), { force: true });
}
