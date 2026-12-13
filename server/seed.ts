import { db, close, transaction } from "./db.ts";
import { ensureRanks } from "./ranks.ts";
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { applyDefaults } from "./defaults.ts";
const password = process.env.SEED_ADMIN_PASSWORD;
if (!password || password.length < 12)
  throw new Error("Set SEED_ADMIN_PASSWORD to at least 12 characters in .env");
const email = process.env.SEED_ADMIN_EMAIL || "admin@wat.local";
if (
  (await db.query("SELECT id FROM users WHERE email=$1", [email])).rows.length
) {
  console.log("Already seeded; no changes");
  await close();
  process.exit(0);
}
const t = randomUUID(),
  u = randomUUID();
await db.query("INSERT INTO temples(id,name) VALUES($1,$2)", [
  t,
  "วัดตัวอย่าง - ข้อมูลสาธิต",
]);
await db.query(
  "INSERT INTO users(id,email,password_hash,name) VALUES($1,$2,$3,$4)",
  [u, email, await bcrypt.hash(password, 12), "ผู้ดูแลวัด"],
);
const rankIds = await transaction(t, (q) => ensureRanks(q, t));
await db.query(
  "INSERT INTO temple_memberships(temple_id,user_id,role,active,rank_id) VALUES($1,$2,'temple_admin',true,$3)",
  [t, u, rankIds["ผู้ดูแลระบบ"]],
);
async function add(kind: string, data: any) {
  const id = randomUUID();
  await db.query(
    "INSERT INTO records(id,temple_id,kind,data,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$5)",
    [id, t, kind, JSON.stringify(data), u],
  );
  return id;
}
// Categories and storage locations come only from the temple's requirements
// (server/defaults.ts); the demonstration assets below use those lists.
await applyDefaults(t, u);
const named = async (kind: string, name: string, type?: string) =>
  (
    await db.query(
      "SELECT id FROM records WHERE temple_id=$1 AND kind=$2 AND data->>'name'=$3 AND ($4::text IS NULL OR data->>'type'=$4)",
      [t, kind, name, type ?? null],
    )
  ).rows[0].id as string;
type Demo = [
  string, // name
  string, // asset type
  string, // category name
  string, // location name
  string, // size
  string, // unit
  number, // quantity
  "donated" | "purchased",
  number | null, // value
  string, // status
];
const demo: Demo[] = [
  ["พระพุทธรูปปางมารวิชัย", "movable", "พระพุทธรูป", "วิหารธรรม", "large", "องค์", 1, "donated", null, "active"],
  ["โต๊ะหมู่บูชา", "movable", "ศาสนวัตถุ", "โรงธรรมเล็ก", "medium", "ชุด", 1, "donated", null, "repair"],
  ["พระพุทธรูปองค์ใหญ่", "fixed_movable", "พระพุทธรูป", "องค์พระใหญ่", "xlarge", "องค์", 1, "donated", null, "active"],
  ["ปูนซีเมนต์", "supplies", "วัสดุก่อสร้าง", "โรงทาน", "small", "ถุง", 20, "purchased", 3000, "active"],
  ["กระดาษ A4", "supplies", "วัสดุสำนักงาน", "สำนักงาน", "small", "รีม", 10, "purchased", 1200, "active"],
  ["อาคารวิหารธรรม", "immovable", "เสนาสนะ/อาคารถาวร", "วิหารธรรม", "xlarge", "หลัง", 1, "donated", null, "active"],
  ["ที่ดินวัด", "immovable", "ที่ดิน", "สำนักงาน", "xlarge", "แปลง", 1, "donated", null, "active"],
];
for (const [i, d] of demo.entries()) {
  const [name, type, cat, loc, size, unit, quantity, method, value, status] = d;
  await add("asset", {
    code: `DEMO-${String(i + 1).padStart(4, "0")}`,
    name,
    type,
    category_id: await named("category", cat, type),
    location_id: await named("location", loc),
    quantity,
    unit,
    value,
    acquisition_date: "2024-06-12",
    acquisition_method: method,
    source: method === "donated" ? "ข้อมูลสาธิต" : "",
    description: "ตัวอย่างสำหรับทดลองระบบ ไม่ใช่ทะเบียนจริง",
    custodian: "ไวยาวัจกร",
    size,
    condition: "good",
    status,
    disposal_reason: null,
    disposal_date: null,
    show_in_form: true,
    notes: "",
    official: {},
    metadata: {},
  });
}
console.log("Seeded demonstration temple and administrator:", email);
await close();
