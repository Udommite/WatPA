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
// name, rank name
const people: [string, string][] = [
  ["admin", "ผู้ดูแลระบบ"],
  ["abbot", "เจ้าอาวาส"],
  ["treasurer", "ไวยาวัจกร"],
  ["delegate", "ผู้ได้รับมอบหมายบัญชี"],
  ["assetsonly", "ผู้ดูแลทรัพย์สิน"],
  ["viewer", "ผู้ชมทั้งหมด"],
  ["guest", "รหัสกลางเอกสาร"],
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
    const { ensureRanks } = await import("../server/ranks.ts");
    const { transaction } = await import("../server/db.ts");
    const ranks = await transaction(temple, async (q) => {
      const r = await ensureRanks(q, temple);
      // test-only ranks
      const mk = async (name: string, perms: string[], signer: string | null) => {
        const id = randomUUID();
        await q.query(
          "INSERT INTO ranks(id,temple_id,name,permissions,signer) VALUES($1,$2,$3,$4,$5)",
          [id, temple, name, JSON.stringify(perms), signer],
        );
        r[name] = id;
      };
      await mk("ผู้ได้รับมอบหมายบัญชี", ["finance.read", "finance.write"], "delegate");
      await mk("รหัสกลางเอกสาร", ["documents.read"], null);
      return r;
    });
    for (const [name, rank] of people) {
      const u = randomUUID();
      await db.query(
        "INSERT INTO users(id,email,name,password_hash) VALUES($1,$2,$3,$4)",
        [u, name + "@test.local", name, password],
      );
      await db.query(
        "INSERT INTO temple_memberships(temple_id,user_id,role,active,rank_id) VALUES($1,$2,'editor',true,$3)",
        [temple, u, ranks[rank]],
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
  const yy = String((new Date().getFullYear() + 543) % 100);
  assert.equal(a.data.receipt_no, yy + "/0001");
  assert.equal(b.data.receipt_no, yy + "/0002");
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
test("edits: abbot any entry, recorder only their own; every edit restarts checking", async () => {
  const s = await setup();
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" });
  // the recorder cannot choose the date: the server stamps today
  const r = await call("POST", "/fin/entries", "treasurer", entry(s.d, s.cash, s.out, { receipt_no: "C1", entry_date: "2020-01-01" }));
  const get = async (id: string) => (await call("GET", "/fin/data", "abbot")).data.entries.find((x: any) => x.id === id);
  assert.equal((await get(r.data.id)).entry_date, today);
  const edit = entry(s.d, s.cash, s.out, { receipt_no: "C1", amount: 120, entry_date: "2020-02-02" });
  // someone else's entry: refused for another recorder, viewer, and without a note
  assert.equal((await call("PUT", `/fin/entries/${r.data.id}`, "delegate", { ...edit, note: "x" })).status, 403);
  assert.equal((await call("PUT", `/fin/entries/${r.data.id}`, "viewer", { ...edit, note: "x" })).status, 403);
  assert.equal((await call("PUT", `/fin/entries/${r.data.id}`, "abbot", edit)).status, 400);
  // checked by the treasurer and abbot first
  assert.equal((await call("POST", `/fin/entries/${r.data.id}/treasurer-check`, "delegate", { checked: true })).status, 403);
  assert.equal((await call("POST", `/fin/entries/${r.data.id}/treasurer-check`, "treasurer", { checked: true })).status, 200);
  assert.equal((await call("POST", `/fin/entries/${r.data.id}/verify`, "treasurer", { status: "verified" })).status, 403);
  assert.equal((await call("POST", `/fin/entries/${r.data.id}/verify`, "abbot", { status: "verified", note: "ตรวจแล้ว" })).status, 200);
  assert.equal((await get(r.data.id)).status, "verified");
  // the recorder fixes their own entry: allowed, date stays, both checks are cleared
  assert.equal((await call("PUT", `/fin/entries/${r.data.id}`, "treasurer", { ...edit, note: "พิมพ์ยอดผิด" })).status, 200);
  let e = await get(r.data.id);
  assert.equal(e.entry_date, today);
  assert.equal(Number(e.amount), 120);
  assert.equal(e.status, "pending");
  assert.equal(e.treasurer_by, null);
  assert.equal(e.verified_by, null);
  assert.match(e.last_edit_note, /^พิมพ์ยอดผิด/);
  // the abbot may edit anything, including the date, and that also clears checks
  assert.equal((await call("POST", `/fin/entries/${r.data.id}/verify`, "abbot", { status: "verified" })).status, 200);
  assert.equal((await call("PUT", `/fin/entries/${r.data.id}`, "abbot", { ...edit, note: "แก้วันที่", entry_date: "2026-01-02" })).status, 200);
  e = await get(r.data.id);
  assert.equal(e.entry_date, "2026-01-02");
  assert.equal(e.status, "pending");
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
test("admin changes a member's rank; the rank decides what they can do", async () => {
  const members = (await call("GET", "/members", "admin")).data;
  const ranks = (await call("GET", "/ranks", "admin")).data;
  const rank = (n: string) => ranks.find((r: any) => r.name === n).id;
  const t = members.find((m: any) => m.email === "assetsonly@test.local");
  assert.equal((await call("GET", "/ranks", "treasurer")).status, 403);
  assert.equal((await call("GET", "/fin/data", "assetsonly")).status, 403);
  const body = { name: "แม่ชีนัท", rank_id: rank("ผู้บันทึกบัญชี"), active: true };
  assert.equal((await call("PUT", "/members/" + t.id, "treasurer", body)).status, 403);
  assert.equal((await call("PUT", "/members/" + t.id, "admin", { ...body, rank_id: randomUUID() })).status, 400);
  assert.equal((await call("PUT", "/members/" + t.id, "admin", body)).status, 200);
  // Changing the rank ends the member's sessions: they must sign in again.
  assert.equal((await call("GET", "/fin/data", "assetsonly")).status, 401);
  cookies.assetsonly = (await call("POST", "/login", "", { email: "assetsonly@test.local", password: "integration-password" })).cookie;
  assert.equal((await call("GET", "/fin/data", "assetsonly")).status, 200);
  assert.equal((await call("GET", "/snapshot", "assetsonly")).status, 403);
  const after = (await call("GET", "/members", "admin")).data.find((m: any) => m.id === t.id);
  assert.equal(after.name, "แม่ชีนัท");
  assert.equal(after.rank_name, "ผู้บันทึกบัญชี");
  // The last administrator cannot be demoted or switched off, and nobody can demote themselves.
  const me = members.find((m: any) => m.email === "admin@test.local");
  assert.equal((await call("PUT", "/members/" + me.id, "admin", { ...body, rank_id: rank("ผู้ชมทั้งหมด") })).status, 400);
  assert.equal((await call("PUT", "/members/" + me.id, "admin", { ...body, rank_id: rank("ผู้ดูแลระบบ"), active: false })).status, 400);
  // Switch the account off.
  assert.equal((await call("PUT", "/members/" + t.id, "admin", { ...body, active: false })).status, 200);
  assert.equal((await call("POST", "/login", "", { email: "assetsonly@test.local", password: "integration-password" })).status, 403);
});
test("ranks: admin creates, edits and deletes ranks; admin ability cannot disappear", async () => {
  const mk = await call("POST", "/ranks", "admin", { name: "ผู้ช่วยบัญชี", description: "ทดสอบ", permissions: ["finance.read"], signer: null });
  assert.equal(mk.status, 200);
  assert.equal((await call("POST", "/ranks", "admin", { name: "ผู้ช่วยบัญชี" })).status, 409);
  assert.equal((await call("POST", "/ranks", "treasurer", { name: "x" })).status, 403);
  assert.equal((await call("POST", "/ranks", "admin", { name: "y", permissions: ["fly"] })).status, 400);
  assert.equal((await call("PUT", "/ranks/" + mk.data.id, "admin", { name: "ผู้ช่วยบัญชี", permissions: ["finance.read", "finance.write"], signer: "delegate" })).status, 200);
  const ranks = (await call("GET", "/ranks", "admin")).data;
  assert.deepEqual(ranks.find((r: any) => r.id === mk.data.id).permissions, ["finance.read", "finance.write"]);
  // a rank with members cannot be deleted
  const adminRank = ranks.find((r: any) => r.name === "ผู้ดูแลระบบ");
  assert.equal((await call("DELETE", "/ranks/" + adminRank.id, "admin")).status, 409);
  // taking the admin ability away from the only admin rank is refused
  assert.equal((await call("PUT", "/ranks/" + adminRank.id, "admin", { name: adminRank.name, permissions: ["finance.read"], signer: null })).status, 400);
  assert.equal((await call("DELETE", "/ranks/" + mk.data.id, "admin")).status, 200);
});
test("assets left off the official forms are hidden from everyone but abbot and admin", async () => {
  const send = (who: string, kind: string, id: string, data: any, base = 0) =>
    call("POST", "/sync", who, { id: randomUUID(), entity_id: id, kind, data, base_revision: base });
  const cat = randomUUID(), loc = randomUUID(), shown = randomUUID(), secret = randomUUID();
  assert.equal((await send("admin", "category", cat, { name: "ศาสนวัตถุลับ", type: "movable", parent_id: null, active: true })).status, 200);
  assert.equal((await send("admin", "location", loc, { name: "ห้องเก็บ", parent_id: null, active: true })).status, 200);
  const asset = (code: string, show: boolean) => ({
    code, name: code, type: "movable", category_id: cat, location_id: loc, quantity: 1, unit: "องค์",
    value: null, acquisition_date: null, acquisition_method: "donated", condition: "good", status: "active", show_in_form: show,
  });
  assert.equal((await send("admin", "asset", shown, asset("SHOWN-1", true))).status, 200);
  assert.equal((await send("admin", "asset", secret, asset("HIDDEN-1", false))).status, 200);
  const ids = async (who: string) =>
    (await call("GET", "/snapshot", who)).data.records.filter((r: any) => r.kind === "asset").map((r: any) => r.id);
  for (const who of ["admin", "abbot"]) assert.deepEqual((await ids(who)).sort(), [shown, secret].sort());
  // an earlier test switched this editor off; turn the account back on and sign in again
  const em = (await call("GET", "/members", "admin")).data.find((m: any) => m.email === "assetsonly@test.local");
  const rk = (await call("GET", "/ranks", "admin")).data.find((r: any) => r.name === "ผู้ดูแลทรัพย์สิน").id;
  await call("PUT", "/members/" + em.id, "admin", { name: "ผู้บันทึก", rank_id: rk, active: true });
  cookies.assetsonly = (await call("POST", "/login", "", { email: "assetsonly@test.local", password: "integration-password" })).cookie;
  assert.deepEqual(await ids("assetsonly"), [shown]);
  assert.deepEqual(await ids("viewer"), [shown]);
  assert.equal((await call("GET", "/history/" + secret, "assetsonly")).status, 404);
  assert.equal((await call("GET", "/history/" + secret, "abbot")).status, 200);
  // an editor can neither edit the hidden asset nor hide a shown one
  assert.equal((await send("assetsonly", "asset", secret, { ...asset("HIDDEN-1", true), name: "x" }, 1)).status, 404);
  const r = await send("assetsonly", "asset", shown, { ...asset("SHOWN-1", false), name: "ชื่อใหม่" }, 1);
  assert.equal(r.status, 200);
  assert.equal(r.data.data.show_in_form, true);
});

test("admin sets the temple name and general information", async () => {
  const body = { name: "วัดทดสอบใหม่", address: "1 ม.2 ต.ทดสอบ", phone: "0 1234 5678", abbot_name: "พระครูทดสอบ", treasurer_name: "นายไวยา" };
  assert.equal((await call("PUT", "/temple", "abbot", body)).status, 403);
  assert.equal((await call("PUT", "/temple", "admin", { ...body, name: " " })).status, 400);
  const r = await call("PUT", "/temple", "admin", body);
  assert.equal(r.status, 200);
  const me = (await call("GET", "/me", "viewer")).data;
  assert.equal(me.temple_name, "วัดทดสอบใหม่");
  assert.equal(me.temple_profile.address, "1 ม.2 ต.ทดสอบ");
});

test("audit log: abbot/admin only, searchable and filterable by user and action", async () => {
  assert.equal((await call("GET", "/audit", "treasurer")).status, 403);
  assert.equal((await call("GET", "/audit", "viewer")).status, 403);
  const all = (await call("GET", "/audit", "abbot")).data;
  assert.ok(all.rows.length > 5);
  assert.ok(all.filters.users.length >= 2 && all.filters.actions.includes("delete"));
  const dels = (await call("GET", "/audit?action=delete", "admin")).data.rows;
  assert.ok(dels.length >= 1 && dels.every((r: any) => r.action === "delete"));
  const uid = all.filters.users.find((u: any) => u.name === "treasurer").id;
  const mine = (await call("GET", "/audit?user=" + uid, "abbot")).data.rows;
  assert.ok(mine.length >= 1 && mine.every((r: any) => r.user_name === "treasurer"));
  const found = (await call("GET", "/audit?q=" + encodeURIComponent("ยืมค่าซ่อม"), "abbot")).data.rows;
  assert.ok(found.length >= 1 && found.every((r: any) => /ยืมค่าซ่อม/.test(r.subject)));
  assert.equal((await call("GET", "/audit?area=assets", "abbot")).data.rows.every((r: any) => r.area === "assets"), true);
  // paging: older than the last shown row
  const page = (await call("GET", "/audit?before=" + encodeURIComponent(all.rows[2].created_at), "abbot")).data;
  assert.ok(page.rows.every((r: any) => r.created_at < all.rows[2].created_at) && page.filters === null);
});

test("sign-in page text and announcement are set by the admin", async () => {
  assert.equal((await call("GET", "/public", "")).data.welcome, "ยินดีต้อนรับ");
  const body = { name: "วัดทดสอบใหม่", welcome: "สาธุ ยินดีต้อนรับ", announcement: "งานกฐินวันเสาร์นี้" };
  assert.equal((await call("PUT", "/temple", "abbot", body)).status, 403);
  assert.equal((await call("PUT", "/temple", "admin", body)).status, 200);
  assert.equal((await call("GET", "/public", "")).data.welcome, "สาธุ ยินดีต้อนรับ");
  assert.equal((await call("GET", "/me", "viewer")).data.temple_profile.announcement, "งานกฐินวันเสาร์นี้");
});
