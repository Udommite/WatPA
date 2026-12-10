import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { transaction } from "./db.ts";
import { canRead, canWrite, isAbbot, admin } from "../shared/model.ts";
import { storeFile } from "./files.ts";
export const finance = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
});
const fail = (status: number, message: string) =>
  Object.assign(new Error(message), { status });
const incomeCats = [
  "รับบริจาคกฐิน",
  "รับบริจาคผ้าป่า",
  "รับทำบุญ",
  "เงินยืม (เครดิต)",
];
const expenseCats = [
  "จ่ายค่าน้ำ ค่าไฟ",
  "จ่ายค่าวัสดุอุปกรณ์สำนักงาน",
  "จ่ายค่าพาหนะ เดินทาง",
  "จ่ายงานกฐิน",
  "จ่ายด้านบริหารจัดการ",
  "จ่ายค่าอาหาร",
  "จ่ายค่าอินเทอร์เน็ต",
  "เงินคืน (เดบิต)",
];
const accounts: [string, string, string][] = [
  ["cash", "เงินสด", ""],
  ["bank", "บัญชีค่าใช้จ่าย", ""],
  ["bank", "บัญชีทำบุญ", ""],
  ["bank", "บัญชีก่อสร้าง", ""],
];
// First visit of a temple: fill the lists the temple asked for.
async function ensureDefaults(q: any, temple: string) {
  const has = (
    await q.query("SELECT 1 FROM fin_categories WHERE temple_id=$1 LIMIT 1", [
      temple,
    ])
  ).rows.length;
  if (has) return;
  for (const n of incomeCats)
    await q.query(
      "INSERT INTO fin_categories(id,temple_id,direction,name) VALUES($1,$2,'in',$3)",
      [randomUUID(), temple, n],
    );
  for (const n of expenseCats)
    await q.query(
      "INSERT INTO fin_categories(id,temple_id,direction,name) VALUES($1,$2,'out',$3)",
      [randomUUID(), temple, n],
    );
  for (const [kind, name] of accounts)
    await q.query(
      "INSERT INTO fin_accounts(id,temple_id,kind,name) VALUES($1,$2,$3,$4)",
      [randomUUID(), temple, kind, name],
    );
}
const entryRows = `
  SELECT e.*,e.entry_date::text date_text,c.name category_name,a.name account_name,a.kind account_kind,
    cu.name created_by_name,vu.name verified_by_name,
    (SELECT count(*)::int FROM fin_signatures s WHERE s.entry_id=e.id) sig_count,
    COALESCE((SELECT json_agg(json_build_object('signer',s.signer,'name',su.name,'signed_at',s.signed_at) ORDER BY s.signed_at) FROM fin_signatures s JOIN users su ON su.id=s.user_id WHERE s.entry_id=e.id),'[]') signatures,
    COALESCE((SELECT json_agg(json_build_object('id',f.id,'name',f.name,'mime',f.mime) ORDER BY f.created_at) FROM stored_files f WHERE f.owner_kind='fin_entry' AND f.owner_id=e.id),'[]') files,
    (SELECT h.note FROM fin_history h WHERE h.entry_id=e.id AND h.action='edit' ORDER BY h.created_at DESC LIMIT 1) last_edit_note,
    (SELECT h.created_at FROM fin_history h WHERE h.entry_id=e.id AND h.action='edit' ORDER BY h.created_at DESC LIMIT 1) last_edit_at
  FROM fin_entries e JOIN fin_categories c ON c.id=e.category_id JOIN fin_accounts a ON a.id=e.account_id
  JOIN users cu ON cu.id=e.created_by LEFT JOIN users vu ON vu.id=e.verified_by
  WHERE e.temple_id=$1`;
const money = (v: any) => Math.round(Number(v) * 100) / 100;
// A withdrawal that still lacks two of the three signatures is listed but not counted.
export const counted = (e: any) => !e.needs_signatures || e.sig_count >= 2;
finance.get("/fin/data", async (_req, res) => {
  const u = res.locals.user;
  if (!canRead(u, "finance")) return res.sendStatus(403);
  const out = await transaction(u.temple_id, async (q) => {
    await ensureDefaults(q, u.temple_id);
    const accountsRows = (
      await q.query(
        "SELECT * FROM fin_accounts WHERE temple_id=$1 ORDER BY kind DESC,name",
        [u.temple_id],
      )
    ).rows;
    const entries = (
      await q.query(entryRows + " ORDER BY e.entry_date DESC,e.created_at DESC", [
        u.temple_id,
      ])
    ).rows;
    return {
      accounts: accountsRows,
      categories: (
        await q.query(
          "SELECT * FROM fin_categories WHERE temple_id=$1 ORDER BY direction DESC,name",
          [u.temple_id],
        )
      ).rows,
      entries: entries.map((e: any) => ({ ...e, entry_date: e.date_text })),
      statements: (
        await q.query(
          "SELECT s.id,s.account_id,s.month,s.closing_balance,s.created_at,f.id file_id,f.name file_name FROM fin_statements s JOIN stored_files f ON f.id=s.file_id WHERE s.temple_id=$1 ORDER BY s.month DESC",
          [u.temple_id],
        )
      ).rows,
    };
  });
  res.json({
    ...out,
    balances: Object.fromEntries(
      out.accounts.map((a: any) => [
        a.id,
        money(
          Number(a.opening_balance) +
            out.entries
              .filter((e: any) => e.account_id === a.id && counted(e))
              .reduce(
                (s: number, e: any) =>
                  s + (e.direction === "in" ? 1 : -1) * Number(e.amount),
                0,
              ),
        ),
      ]),
    ),
  });
});
// Accounts and category lists are the back-office forms: admin only.
const accountBody = z.object({
  id: z.string().uuid().optional(),
  kind: z.enum(["cash", "bank"]),
  name: z.string().trim().min(1).max(100),
  bank_name: z.string().max(100).default(""),
  account_no: z.string().max(40).default(""),
  opening_balance: z.number().default(0),
  active: z.boolean().default(true),
});
finance.post("/fin/accounts", async (req, res) => {
  const u = res.locals.user;
  if (!admin(u)) throw fail(403, "เฉพาะผู้ดูแลระบบ");
  const d = accountBody.parse(req.body),
    id = d.id || randomUUID();
  await transaction(u.temple_id, async (q) => {
    await q.query(
      "INSERT INTO fin_accounts(id,temple_id,kind,name,bank_name,account_no,opening_balance,active) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(id) DO UPDATE SET name=$4,bank_name=$5,account_no=$6,opening_balance=$7,active=$8 WHERE fin_accounts.temple_id=$2",
      [id, u.temple_id, d.kind, d.name, d.bank_name, d.account_no, d.opening_balance, d.active],
    );
  });
  res.json({ id });
});
const catBody = z.object({
  id: z.string().uuid().optional(),
  direction: z.enum(["in", "out"]),
  name: z.string().trim().min(1).max(100),
  active: z.boolean().default(true),
});
finance.post("/fin/categories", async (req, res) => {
  const u = res.locals.user;
  if (!admin(u)) throw fail(403, "เฉพาะผู้ดูแลระบบ");
  const d = catBody.parse(req.body),
    id = d.id || randomUUID();
  await transaction(u.temple_id, async (q) => {
    await q.query(
      "INSERT INTO fin_categories(id,temple_id,direction,name,active) VALUES($1,$2,$3,$4,$5) ON CONFLICT(id) DO UPDATE SET name=$4,active=$5 WHERE fin_categories.temple_id=$2",
      [id, u.temple_id, d.direction, d.name, d.active],
    );
  });
  res.json({ id });
});
const entryBody = z.object({
  account_id: z.string().uuid(),
  direction: z.enum(["in", "out"]),
  entry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  category_id: z.string().uuid(),
  detail: z.string().trim().min(1).max(1000),
  amount: z.number().positive().max(999999999999),
  receipt_kind: z.enum(["receipt", "invoice", "voucher"]),
  receipt_no: z.string().trim().max(60).default(""),
  needs_signatures: z.boolean().default(false),
});
async function check(q: any, temple: string, d: z.infer<typeof entryBody>) {
  const acc = (
    await q.query(
      "SELECT kind,active FROM fin_accounts WHERE id=$1 AND temple_id=$2",
      [d.account_id, temple],
    )
  ).rows[0];
  const cat = (
    await q.query(
      "SELECT direction,active FROM fin_categories WHERE id=$1 AND temple_id=$2",
      [d.category_id, temple],
    )
  ).rows[0];
  if (!acc?.active) throw new Error("บัญชีนี้ปิดใช้งานหรือไม่มีอยู่");
  if (!cat?.active || cat.direction !== d.direction)
    throw new Error("หมวดหมู่ไม่ตรงกับประเภทรายการ");
  if (d.receipt_kind !== "voucher" && !d.receipt_no)
    throw new Error("กรุณากรอกเลขที่เอกสาร");
  return acc.kind === "bank" && d.direction === "out"
    ? true
    : d.needs_signatures;
}
// Receipt-less purchases get a running voucher number, e.g. 69/0001 (year/sequence).
async function nextVoucher(q: any, temple: string, date: string) {
  const year = Number(date.slice(0, 4)) + 543;
  const row = (
    await q.query(
      "INSERT INTO fin_counters(temple_id,year,last) VALUES($1,$2,1) ON CONFLICT(temple_id,year) DO UPDATE SET last=fin_counters.last+1 RETURNING last",
      [temple, year],
    )
  ).rows[0];
  return String(year % 100) + "/" + String(row.last).padStart(4, "0");
}
const snap = (e: any) => ({
  account_id: e.account_id,
  direction: e.direction,
  entry_date: e.date_text,
  category_id: e.category_id,
  detail: e.detail,
  amount: money(e.amount),
  receipt_kind: e.receipt_kind,
  receipt_no: e.receipt_no,
});
const log = (q: any, u: any, id: string, action: string, note: string, b: any, a: any) =>
  q.query(
    "INSERT INTO fin_history(id,temple_id,entry_id,user_id,action,note,before_data,after_data) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
    [randomUUID(), u.temple_id, id, u.id, action, note, b && JSON.stringify(b), a && JSON.stringify(a)],
  );
finance.post("/fin/entries", async (req, res) => {
  const u = res.locals.user;
  if (!canWrite(u, "finance"))
    throw fail(403, "ไม่มีสิทธิ์บันทึกบัญชี");
  const d = entryBody.parse(req.body),
    id = randomUUID();
  const created = await transaction(u.temple_id, async (q) => {
    const needs = await check(q, u.temple_id, d);
    const no =
      d.receipt_kind === "voucher"
        ? await nextVoucher(q, u.temple_id, d.entry_date)
        : d.receipt_no;
    await q.query(
      "INSERT INTO fin_entries(id,temple_id,account_id,direction,entry_date,category_id,detail,amount,receipt_kind,receipt_no,needs_signatures,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12)",
      [id, u.temple_id, d.account_id, d.direction, d.entry_date, d.category_id, d.detail, d.amount, d.receipt_kind, no, needs, u.id],
    );
    await log(q, u, id, "create", "", null, { ...d, receipt_no: no });
    return { id, receipt_no: no };
  });
  res.json(created);
});
// Only the abbot (or admin) may change an entry, and must say why.
finance.put("/fin/entries/:id", async (req, res) => {
  const u = res.locals.user,
    id = z.string().uuid().parse(req.params.id);
  if (!isAbbot(u)) throw fail(403, "เฉพาะเจ้าอาวาสเท่านั้นที่แก้ไขรายการได้");
  const body = entryBody.extend({ note: z.string().trim().min(1, "กรุณาเขียนหมายเหตุการแก้ไข").max(1000) }).parse(req.body);
  const { note, ...d } = body;
  await transaction(u.temple_id, async (q) => {
    const old = (
      await q.query("SELECT *,entry_date::text date_text FROM fin_entries WHERE id=$1 AND temple_id=$2 FOR UPDATE", [id, u.temple_id])
    ).rows[0];
    if (!old) throw fail(404, "ไม่พบรายการ");
    const needs = await check(q, u.temple_id, d);
    const no =
      d.receipt_kind === "voucher" && old.receipt_kind === "voucher"
        ? old.receipt_no
        : d.receipt_kind === "voucher"
          ? await nextVoucher(q, u.temple_id, d.entry_date)
          : d.receipt_no;
    const moneyChanged =
      money(old.amount) !== d.amount ||
      old.account_id !== d.account_id ||
      old.direction !== d.direction;
    if (moneyChanged)
      await q.query("DELETE FROM fin_signatures WHERE entry_id=$1 AND temple_id=$2", [id, u.temple_id]);
    await q.query(
      "UPDATE fin_entries SET account_id=$3,direction=$4,entry_date=$5,category_id=$6,detail=$7,amount=$8,receipt_kind=$9,receipt_no=$10,needs_signatures=$11,edited=true,updated_by=$12,updated_at=now() WHERE id=$1 AND temple_id=$2",
      [id, u.temple_id, d.account_id, d.direction, d.entry_date, d.category_id, d.detail, d.amount, d.receipt_kind, no, needs, u.id],
    );
    await log(q, u, id, "edit", note + (moneyChanged ? " (ล้างลายเซ็นเดิมเพราะเปลี่ยนจำนวนเงินหรือบัญชี)" : ""), snap(old), { ...d, receipt_no: no });
  });
  res.json({ ok: true });
});
finance.post("/fin/entries/:id/verify", async (req, res) => {
  const u = res.locals.user,
    id = z.string().uuid().parse(req.params.id);
  if (!isAbbot(u)) throw fail(403, "เฉพาะเจ้าอาวาสเท่านั้นที่ตรวจสอบรายการได้");
  const d = z.object({ status: z.enum(["verified", "pending"]), note: z.string().max(1000).default("") }).parse(req.body);
  await transaction(u.temple_id, async (q) => {
    const r = await q.query(
      "UPDATE fin_entries SET status=$3,verified_by=$4,verified_at=now(),verify_note=$5 WHERE id=$1 AND temple_id=$2 RETURNING id",
      [id, u.temple_id, d.status, d.status === "verified" ? u.id : null, d.note],
    );
    if (!r.rows.length) throw fail(404, "ไม่พบรายการ");
    await log(q, u, id, d.status === "verified" ? "verify" : "unverify", d.note, null, null);
  });
  res.json({ ok: true });
});
finance.post("/fin/entries/:id/sign", async (req, res) => {
  const u = res.locals.user,
    id = z.string().uuid().parse(req.params.id);
  const signer = u.role === "abbot" ? "abbot" : u.signer;
  if (!signer) throw fail(403, "บัญชีนี้ไม่ได้รับสิทธิ์ลงนามการเงิน");
  await transaction(u.temple_id, async (q) => {
    const e = (
      await q.query("SELECT needs_signatures FROM fin_entries WHERE id=$1 AND temple_id=$2", [id, u.temple_id])
    ).rows[0];
    if (!e?.needs_signatures) throw fail(400, "รายการนี้ไม่ต้องลงนาม");
    const dup = await q.query(
      "SELECT 1 FROM fin_signatures WHERE entry_id=$1 AND (signer=$2 OR user_id=$3)",
      [id, signer, u.id],
    );
    if (dup.rows.length) throw fail(409, "ลงนามไว้แล้ว");
    await q.query(
      "INSERT INTO fin_signatures(temple_id,entry_id,user_id,signer) VALUES($1,$2,$3,$4)",
      [u.temple_id, id, u.id, signer],
    );
    await log(q, u, id, "sign", signer, null, null);
  });
  res.json({ ok: true });
});
finance.get("/fin/entries/:id/history", async (req, res) => {
  const u = res.locals.user,
    id = z.string().uuid().parse(req.params.id);
  if (!canRead(u, "finance")) return res.sendStatus(403);
  res.json(
    await transaction(u.temple_id, async (q) =>
      (
        await q.query(
          "SELECT h.id,h.action,h.note,h.before_data,h.after_data,h.created_at,u.name FROM fin_history h JOIN users u ON u.id=h.user_id WHERE h.temple_id=$1 AND h.entry_id=$2 ORDER BY h.created_at",
          [u.temple_id, id],
        )
      ).rows,
    ),
  );
});
finance.post("/fin/entries/:id/files", upload.single("file"), async (req, res) => {
  const u = res.locals.user,
    id = z.string().uuid().parse(req.params.id);
  if (!canWrite(u, "finance")) throw fail(403, "ไม่มีสิทธิ์");
  if (!req.file) throw new Error("กรุณาเลือกไฟล์");
  const f = await transaction(u.temple_id, async (q) => {
    if (!(await q.query("SELECT 1 FROM fin_entries WHERE id=$1 AND temple_id=$2", [id, u.temple_id])).rows.length)
      throw fail(404, "ไม่พบรายการ");
    const stored = await storeFile(q, u, "fin_entry", id, req.file!);
    await log(q, u, id, "attach", stored.name, null, null);
    return stored;
  });
  res.json(f);
});
finance.post("/fin/statements", upload.single("file"), async (req, res) => {
  const u = res.locals.user;
  if (!canWrite(u, "finance")) throw fail(403, "ไม่มีสิทธิ์");
  const d = z
    .object({
      account_id: z.string().uuid(),
      month: z.string().regex(/^\d{4}-\d{2}$/),
      closing_balance: z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().nullable()),
    })
    .parse(req.body);
  if (!req.file) throw new Error("กรุณาเลือกไฟล์ Statement");
  await transaction(u.temple_id, async (q) => {
    const acc = (await q.query("SELECT kind FROM fin_accounts WHERE id=$1 AND temple_id=$2", [d.account_id, u.temple_id])).rows[0];
    if (acc?.kind !== "bank") throw new Error("เลือกบัญชีธนาคาร");
    const stored = await storeFile(q, u, "fin_statement", d.account_id, req.file!);
    await q.query(
      "INSERT INTO fin_statements(id,temple_id,account_id,month,file_id,closing_balance,created_by) VALUES($1,$2,$3,$4,$5,$6,$7)",
      [randomUUID(), u.temple_id, d.account_id, d.month, stored.id, d.closing_balance, u.id],
    );
  });
  res.json({ ok: true });
});
