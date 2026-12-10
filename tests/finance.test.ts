import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { createTempDatabase } from "./pgtemp.ts";

let tempDb: Awaited<ReturnType<typeof createTempDatabase>>,
  dir: string, server: ChildProcess;
const base = "http://127.0.0.1:3198/api";
const cookies: Record<string, string> = {};
async function call(
  method: string,
  url: string,
  who: string,
  body?: any,
): Promise<{ status: number; data: any; cookie: string }> {
  const res = await fetch(base + url, {
    method,
    headers: {
      "x-watassets": "1",
      ...(body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      cookie: cookies[who] || "",
    },
    body:
      body === undefined
        ? undefined
        : body instanceof FormData
          ? body
          : JSON.stringify(body),
  });
  return {
    status: res.status,
    data: await res.json().catch(() => null),
    cookie: res.headers.get("set-cookie")?.split(";")[0] || "",
  };
}
const people: [string, string, string[], string | null][] = [
  ["admin", "temple_admin", ["assets", "finance", "documents"], null],
  ["abbot", "abbot", ["assets", "finance", "documents"], null],
  ["treasurer", "editor", ["finance"], "treasurer"],
  ["delegate", "editor", ["finance"], "delegate"],
  ["assetsonly", "editor", ["assets"], null],
  ["viewer", "viewer", ["assets", "finance", "documents"], null],
  ["guest", "guest", ["documents"], null],
];
before(
  async () => {
    dir = await mkdtemp(path.join(tmpdir(), "watassets-fin-"));
    process.env.DATA_DIR = dir;
    tempDb = await createTempDatabase();
    process.env.DATABASE_URL = tempDb.url;
    const { db, close } = await import("../server/db.ts");
    const password = await bcrypt.hash("integration-password", 4),
      temple = randomUUID();
    await db.query("INSERT INTO temples(id,name) VALUES($1,$2)", [temple, "วัดทดสอบ"]);
    for (const [name, role, mods, signer] of people) {
      const u = randomUUID();
      await db.query(
        "INSERT INTO users(id,email,name,password_hash) VALUES($1,$2,$3,$4)",
        [u, name + "@test.local", name, password],
      );
      await db.query(
        "INSERT INTO temple_memberships(temple_id,user_id,role,active,modules,signer) VALUES($1,$2,$3,true,$4,$5)",
        [temple, u, role, JSON.stringify(mods), signer],
      );
    }
    await close();
    server = spawn(process.execPath, ["--import", "tsx", "server/index.ts"], {
      cwd: process.cwd(),
      env: { ...process.env, DATA_DIR: dir, PORT: "3198", DATABASE_URL: tempDb.url },
      stdio: "pipe",
    });
    for (let n = 0; n < 150; n++) {
      try {
        if ((await fetch(base + "/me")).status === 401) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    for (const [name] of people)
      cookies[name] = (
        await call("POST", "/login", "", {
          email: name + "@test.local",
          password: "integration-password",
        })
      ).cookie;
  },
  { timeout: 40000 },
);
after(async () => {
  server?.kill();
  await new Promise((r) => setTimeout(r, 500));
  if (dir) await rm(dir, { recursive: true, force: true });
  await tempDb?.drop();
});
const entry = (d: any, acc: any, cat: any, extra: any = {}) => ({
  account_id: acc.id,
  category_id: cat.id,
  direction: "out",
  entry_date: "2026-03-10",
  detail: "ซื้อของ",
  amount: 100,
  receipt_kind: "receipt",
  receipt_no: "A1",
  ...extra,
});
async function setup() {
  const d = (await call("GET", "/fin/data", "abbot")).data;
  return {
    cash: d.accounts.find((a: any) => a.kind === "cash"),
    bank: d.accounts.find((a: any) => a.kind === "bank"),
    out: d.categories.find((c: any) => c.direction === "out"),
    inc: d.categories.find((c: any) => c.direction === "in"),
    d,
  };
}
test("default accounts and categories exist", async () => {
  const s = await setup();
  assert.ok(s.cash && s.bank && s.out && s.inc);
  assert.ok(s.d.categories.length >= 8);
});
test("module access: assets-only editor and viewer rules", async () => {
  assert.equal((await call("GET", "/fin/data", "assetsonly")).status, 403);
  assert.equal((await call("GET", "/snapshot", "guest")).status, 403);
  assert.equal((await call("GET", "/archive", "guest")).status, 200);
  const s = await setup();
  const body = entry(s.d, s.cash, s.out);
  assert.equal((await call("POST", "/fin/entries", "viewer", body)).status, 403);
  assert.equal((await call("GET", "/fin/data", "viewer")).status, 200);
});
test("voucher numbers run per Buddhist year", async () => {
  const s = await setup();
  const mk = () =>
    call("POST", "/fin/entries", "treasurer", entry(s.d, s.cash, s.out, { receipt_kind: "voucher", receipt_no: "" }));
  const a = await mk(),
    b = await mk();
  assert.equal(a.data.receipt_no, "69/0001");
  assert.equal(b.data.receipt_no, "69/0002");
});
test("bank withdrawals count only after 2 of 3 signatures", async () => {
  const s = await setup();
  const before = (await call("GET", "/fin/data", "abbot")).data.balances[s.bank.id] || 0;
  const r = await call("POST", "/fin/entries", "treasurer", entry(s.d, s.bank, s.out, { amount: 500, receipt_no: "B1" }));
  assert.equal(r.status, 200);
  const bal = async () => (await call("GET", "/fin/data", "abbot")).data.balances[s.bank.id] || 0;
  assert.equal(await bal(), before);
  assert.equal((await call("POST", `/fin/entries/${r.data.id}/sign`, "treasurer")).status, 200);
  assert.equal((await call("POST", `/fin/entries/${r.data.id}/sign`, "treasurer")).status, 409);
  assert.equal(await bal(), before);
  assert.equal((await call("POST", `/fin/entries/${r.data.id}/sign`, "abbot")).status, 200);
  assert.equal(await bal(), before - 500);
  assert.equal((await call("POST", `/fin/entries/${r.data.id}/sign`, "viewer")).status, 403);
});
test("only the abbot edits entries, with a note that others can see", async () => {
  const s = await setup();
  const r = await call("POST", "/fin/entries", "treasurer", entry(s.d, s.cash, s.out, { receipt_no: "C1" }));
  const edit = { ...entry(s.d, s.cash, s.out, { receipt_no: "C1", amount: 120 }) };
  assert.equal((await call("PUT", `/fin/entries/${r.data.id}`, "treasurer", { ...edit, note: "x" })).status, 403);
  assert.equal((await call("PUT", `/fin/entries/${r.data.id}`, "abbot", edit)).status, 400);
  assert.equal((await call("PUT", `/fin/entries/${r.data.id}`, "abbot", { ...edit, note: "แก้ยอดตามใบเสร็จ" })).status, 200);
  const e = (await call("GET", "/fin/data", "treasurer")).data.entries.find((x: any) => x.id === r.data.id);
  assert.equal(e.edited, true);
  assert.match(e.last_edit_note, /^แก้ยอดตามใบเสร็จ/);
  assert.equal((await call("POST", `/fin/entries/${r.data.id}/verify`, "treasurer", { status: "verified" })).status, 403);
  assert.equal((await call("POST", `/fin/entries/${r.data.id}/verify`, "abbot", { status: "verified", note: "ตรวจแล้ว" })).status, 200);
});
test("archive search by year and keyword", async () => {
  const send = async (year: string, title: string) => {
    const f = new FormData();
    f.append("year", year);
    f.append("title", title);
    f.append("file", new Blob([Buffer.from("%PDF-1.4\n%test\n")], { type: "application/pdf" }), "a.pdf");
    return call("POST", "/archive", "abbot", f);
  };
  assert.equal((await send("2568", "หนังสือสำคัญที่ดิน")).status, 200);
  assert.equal((await send("2569", "ใบอนุญาตก่อสร้าง")).status, 200);
  assert.equal((await call("GET", "/archive?year=2568", "viewer")).data.length, 1);
  assert.equal((await call("GET", "/archive?q=" + encodeURIComponent("ก่อสร้าง"), "guest")).data.length, 1);
  const f = new FormData();
  f.append("year", "2569");
  f.append("title", "x");
  f.append("file", new Blob(["x"]), "a.pdf");
  assert.equal((await call("POST", "/archive", "viewer", f)).status, 403);
});

test("locations can be deleted by admin only while unused", async () => {
  const mk = async (name: string, parent: string | null) => {
    const id = randomUUID();
    const r = await call("POST", "/sync", "admin", {
      id: randomUUID(),
      entity_id: id,
      kind: "location",
      data: { name, parent_id: parent, active: true },
      base_revision: 0,
    });
    assert.equal(r.status, 200);
    return id;
  };
  const parent = await mk("วิหารธรรม", null),
    child = await mk("ชั้นสอง", parent);
  assert.equal((await call("DELETE", "/records/" + child, "assetsonly")).status, 403);
  assert.equal((await call("DELETE", "/records/" + parent, "admin")).status, 409);
  assert.equal((await call("DELETE", "/records/" + child, "admin")).status, 200);
  assert.equal((await call("DELETE", "/records/" + parent, "admin")).status, 200);
  const snap = (await call("GET", "/snapshot", "admin")).data.records;
  assert.ok(snap.find((r: any) => r.id === parent).deleted_at);
  assert.equal((await call("DELETE", "/records/" + parent, "admin")).status, 404);
});

test("loans: repayment must point at a loan and cannot exceed what is owed", async () => {
  const s = await setup();
  const loanCat = s.d.categories.find((c: any) => c.kind === "loan"),
    repayCat = s.d.categories.find((c: any) => c.kind === "repay");
  assert.ok(loanCat && repayCat);
  const loan = await call("POST", "/fin/entries", "treasurer", entry(s.d, s.cash, loanCat, { direction: "in", amount: 1000, receipt_no: "L1", detail: "ยืมค่าซ่อม" }));
  assert.equal(loan.status, 200);
  const pay = (amount: number, loan_entry_id: string | null, no: string) =>
    call("POST", "/fin/entries", "treasurer", entry(s.d, s.cash, repayCat, { amount, loan_entry_id, receipt_no: no }));
  assert.equal((await pay(100, null, "R0")).status, 400);
  assert.equal((await pay(1500, loan.data.id, "R1")).status, 400);
  const ok = await pay(400, loan.data.id, "R2");
  assert.equal(ok.status, 200);
  assert.equal((await pay(700, loan.data.id, "R3")).status, 400);
  const l = (await call("GET", "/fin/data", "viewer")).data.loans.find((x: any) => x.id === loan.data.id);
  assert.equal(l.repaid, 400);
  assert.equal(l.outstanding, 600);
  // A loan with repayments cannot be deleted until the repayment is removed.
  assert.equal((await call("DELETE", "/fin/entries/" + loan.data.id, "admin")).status, 409);
  assert.equal((await call("DELETE", "/fin/entries/" + ok.data.id, "treasurer")).status, 403);
  assert.equal((await call("DELETE", "/fin/entries/" + ok.data.id, "admin")).status, 200);
  assert.equal((await call("DELETE", "/fin/entries/" + loan.data.id, "admin")).status, 200);
  const h = (await call("GET", "/fin/entries/" + loan.data.id + "/history", "admin")).data;
  assert.equal(h.at(-1).action, "delete");
});
test("report-sent marks are saved and only admin can undo", async () => {
  assert.equal((await call("POST", "/fin/reports-sent", "viewer", { period: "month:2026-03" })).status, 403);
  assert.equal((await call("POST", "/fin/reports-sent", "treasurer", { period: "month:2026-03" })).status, 200);
  assert.equal((await call("POST", "/fin/reports-sent", "treasurer", { period: "bad" })).status, 400);
  assert.ok((await call("GET", "/fin/data", "viewer")).data.reports_sent.includes("month:2026-03"));
  assert.equal((await call("DELETE", "/fin/reports-sent/month:2026-03", "treasurer")).status, 403);
  assert.equal((await call("DELETE", "/fin/reports-sent/month:2026-03", "admin")).status, 200);
});
test("admin deletes accounts and categories only when unused", async () => {
  const s = await setup();
  const acc = await call("POST", "/fin/accounts", "admin", { kind: "bank", name: "บัญชีลบ", opening_balance: 0 });
  const cat = await call("POST", "/fin/categories", "admin", { direction: "out", name: "หมวดลบ" });
  const used = await call("POST", "/fin/entries", "treasurer", entry(s.d, { id: acc.data.id }, { id: cat.data.id }, { receipt_no: "D1" }));
  assert.equal(used.status, 200);
  assert.equal((await call("DELETE", "/fin/accounts/" + acc.data.id, "admin")).status, 409);
  assert.equal((await call("DELETE", "/fin/categories/" + cat.data.id, "admin")).status, 409);
  assert.equal((await call("DELETE", "/fin/accounts/" + acc.data.id, "treasurer")).status, 403);
  assert.equal((await call("DELETE", "/fin/entries/" + used.data.id, "admin")).status, 200);
  assert.equal((await call("DELETE", "/fin/accounts/" + acc.data.id, "admin")).status, 200);
  assert.equal((await call("DELETE", "/fin/categories/" + cat.data.id, "admin")).status, 200);
  assert.equal((await call("DELETE", "/fin/categories/" + cat.data.id, "admin")).status, 200);
});
test("admin deletes attachments and archive documents", async () => {
  const s = await setup();
  const r = await call("POST", "/fin/entries", "treasurer", entry(s.d, s.cash, s.out, { receipt_no: "F1" }));
  const f = new FormData();
  f.append("file", new Blob([Buffer.from("%PDF-1.4\n%x\n")], { type: "application/pdf" }), "a.pdf");
  const up = await call("POST", `/fin/entries/${r.data.id}/files`, "treasurer", f);
  assert.equal((await call("DELETE", "/fin/files/" + up.data.id, "treasurer")).status, 403);
  assert.equal((await call("DELETE", "/fin/files/" + up.data.id, "admin")).status, 200);
  assert.equal((await call("GET", "/files/" + up.data.id, "admin")).status, 404);
  const g = new FormData();
  g.append("year", "2570");
  g.append("title", "ลบได้");
  g.append("file", new Blob([Buffer.from("%PDF-1.4\n%y\n")], { type: "application/pdf" }), "b.pdf");
  const doc = await call("POST", "/archive", "abbot", g);
  assert.equal((await call("DELETE", "/archive/" + doc.data.id, "treasurer")).status, 403);
  assert.equal((await call("DELETE", "/archive/" + doc.data.id, "admin")).status, 200);
  assert.equal((await call("GET", "/archive?year=2570", "admin")).data.length, 0);
});
test("admin edits an existing member's role, systems and signer", async () => {
  const members = (await call("GET", "/members", "admin")).data;
  const t = members.find((m: any) => m.email === "assetsonly@test.local");
  assert.equal((await call("GET", "/fin/data", "assetsonly")).status, 403);
  const body = { name: "แม่ชีนัท", role: "editor", modules: ["assets", "finance"], signer: "delegate", active: true };
  assert.equal((await call("PUT", "/members/" + t.id, "treasurer", body)).status, 403);
  assert.equal((await call("PUT", "/members/" + t.id, "admin", body)).status, 200);
  // Changing rights ends the member's sessions: they must sign in again.
  assert.equal((await call("GET", "/fin/data", "assetsonly")).status, 401);
  cookies.assetsonly = (await call("POST", "/login", "", { email: "assetsonly@test.local", password: "integration-password" })).cookie;
  assert.equal((await call("GET", "/fin/data", "assetsonly")).status, 200);
  const after = (await call("GET", "/members", "admin")).data.find((m: any) => m.id === t.id);
  assert.equal(after.name, "แม่ชีนัท");
  assert.equal(after.signer, "delegate");
  const me = members.find((m: any) => m.email === "admin@test.local");
  assert.equal((await call("PUT", "/members/" + me.id, "admin", { ...body, role: "viewer" })).status, 400);
  assert.equal((await call("PUT", "/members/" + me.id, "admin", { ...body, role: "temple_admin", active: false })).status, 400);
  // Switch the account off, then on again.
  assert.equal((await call("PUT", "/members/" + t.id, "admin", { ...body, active: false })).status, 200);
  assert.equal((await call("GET", "/fin/data", "assetsonly")).status, 401);
});
