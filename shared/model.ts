import { z } from "zod";
// Rank (บทบาท) system: a member holds one rank, and the rank lists what its holders can do.
// Anything not listed in the rank is not allowed.
export const modules = ["assets", "finance", "documents"] as const;
export type Module = (typeof modules)[number];
export const permissionList = [
  "assets.read",
  "assets.write",
  "finance.read",
  "finance.write",
  "documents.read",
  "documents.write",
  "review",
  "treasurer_check",
  "admin",
] as const;
export type Permission = (typeof permissionList)[number];
// Plain-language description of each ability, grouped for the rank editor.
export const permissionGroups: { title: string; items: { key: Permission; label: string; hint: string }[] }[] = [
  {
    title: "ทรัพย์สินวัด",
    items: [
      { key: "assets.read", label: "ดูทะเบียนทรัพย์สิน", hint: "ดูรายการ ภาพ และพิมพ์แบบฟอร์ม" },
      { key: "assets.write", label: "เพิ่ม/แก้ไขทรัพย์สิน", hint: "ลงทะเบียน แก้ไข ย้ายสถานที่ ตรวจนับ" },
    ],
  },
  {
    title: "บัญชีรับ-จ่าย",
    items: [
      { key: "finance.read", label: "ดูบัญชีรับ-จ่าย", hint: "ดูรายการ ยอดคงเหลือ และรายงาน" },
      { key: "finance.write", label: "บันทึกรายการบัญชี", hint: "เพิ่มรายการ แก้ไขเฉพาะรายการที่ตนบันทึก แนบไฟล์" },
      { key: "treasurer_check", label: "ตรวจสอบขั้นแรก (ไวยาวัจกร)", hint: "ตรวจรายการก่อนเจ้าอาวาส แต่แก้ไขไม่ได้" },
    ],
  },
  {
    title: "เอกสารวัด",
    items: [
      { key: "documents.read", label: "ดูเอกสารวัด", hint: "ค้นหาและเปิดเอกสาร" },
      { key: "documents.write", label: "เพิ่ม/แก้ไขเอกสารวัด", hint: "อัปโหลดและแก้ไขข้อมูลเอกสาร" },
    ],
  },
  {
    title: "ผู้บริหารและผู้ดูแล",
    items: [
      { key: "review", label: "ตรวจสอบขั้นสุดท้าย", hint: "ตรวจ/แก้ไขรายการบัญชีทุกรายการ จำหน่ายทรัพย์สิน เห็นทรัพย์สินที่ซ่อนจากแบบฟอร์ม ดูประวัติการแก้ไข" },
      { key: "admin", label: "ผู้ดูแลระบบ", hint: "จัดการผู้ใช้ บทบาท ข้อมูลวัด ตั้งค่าบัญชี และลบข้อมูล" },
    ],
  },
];
export const moduleLabels: Record<string, string> = {
  assets: "ทรัพย์สินวัด",
  finance: "บัญชีรับ-จ่าย",
  documents: "เอกสารวัด",
};
export const signerLabels: Record<string, string> = {
  abbot: "เจ้าอาวาส",
  treasurer: "ไวยาวัจกร",
  delegate: "ผู้ที่เจ้าอาวาสมอบหมาย",
};
type Who = { perms?: string[] | null };
const has = (u: Who, p: Permission) => !!u?.perms?.includes(p);
export const canRead = (u: Who, m: Module) =>
  has(u, (m + ".read") as Permission) || has(u, (m + ".write") as Permission);
export const canWrite = (u: Who, m: Module) => has(u, (m + ".write") as Permission);
export const admin = (u: Who) => has(u, "admin");
// Final reviewer: checks and edits any finance entry, sees hidden assets, reads the audit log.
export const isAbbot = (u: Who) => has(u, "review") || has(u, "admin");
export const isTreasurer = (u: Who) => has(u, "treasurer_check");
export const defaultRanks: { name: string; description: string; permissions: Permission[]; signer: "abbot" | "treasurer" | "delegate" | null }[] = [
  {
    name: "ผู้ดูแลระบบ",
    description: "ตั้งค่าระบบ จัดการผู้ใช้และบทบาท ลบข้อมูล",
    permissions: ["assets.read", "assets.write", "finance.read", "finance.write", "documents.read", "documents.write", "review", "treasurer_check", "admin"],
    signer: null,
  },
  {
    name: "เจ้าอาวาส",
    description: "ตรวจสอบขั้นสุดท้ายและแก้ไขรายการได้ ลงนามเป็น 1 ใน 3 คน",
    permissions: ["assets.read", "assets.write", "finance.read", "finance.write", "documents.read", "documents.write", "review"],
    signer: "abbot",
  },
  {
    name: "ไวยาวัจกร",
    description: "ตรวจสอบรายการขั้นแรกและลงนามได้ แก้ไขของผู้อื่นไม่ได้",
    permissions: ["assets.read", "assets.write", "finance.read", "finance.write", "documents.read", "documents.write", "treasurer_check"],
    signer: "treasurer",
  },
  {
    name: "ผู้บันทึกบัญชี",
    description: "บันทึกรายการรับ-จ่าย แก้ไขได้เฉพาะรายการของตนเอง",
    permissions: ["finance.read", "finance.write"],
    signer: null,
  },
  {
    name: "ผู้ดูแลทรัพย์สิน",
    description: "ลงทะเบียนและตรวจนับทรัพย์สิน",
    permissions: ["assets.read", "assets.write"],
    signer: null,
  },
  {
    name: "ผู้ชมทั้งหมด",
    description: "ดูข้อมูลได้ทุกระบบ แก้ไขไม่ได้",
    permissions: ["assets.read", "finance.read", "documents.read"],
    signer: null,
  },
];
export const sizes = ["small", "medium", "large", "xlarge"] as const;
export const assetTypes = [
  "movable",
  "fixed_movable",
  "supplies",
  "immovable",
] as const;
export const assetSchema = z.object({
  code: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(300),
  type: z.enum(assetTypes),
  category_id: z.string().uuid(),
  location_id: z.string().uuid(),
  quantity: z.number().positive().default(1),
  unit: z.string().min(1).max(40).default("ชิ้น"),
  value: z.number().nonnegative().nullable(),
  acquisition_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  acquisition_method: z.enum(["purchased", "donated", "transferred", "other"]),
  source: z.string().max(500).default(""),
  description: z.string().max(5000).default(""),
  custodian: z.string().max(200).default(""),
  size: z.enum(sizes).default("small"),
  condition: z
    .enum(["good", "damaged", "unusable", "missing"])
    .default("good"),
  status: z.preprocess(
    (v) => (v === "review" ? "repair" : v),
    z.enum(["active", "repair", "disposed"]),
  ),
  disposal_reason: z.enum(["unusable", "lost"]).nullable().default(null),
  disposal_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .default(null),
  show_in_form: z.boolean().default(true),
  notes: z.string().max(5000).default(""),
  official: z.record(z.string(), z.string()).default({}),
  metadata: z.record(z.string(), z.string()).default({}),
});
export type AssetData = z.infer<typeof assetSchema>;
export type RecordRow = {
  id: string;
  temple_id: string;
  kind: string;
  data: any;
  revision: number;
  deleted_at: string | null;
  updated_at: string;
  created_at: string;
  created_by: string;
  updated_by: string;
};
export type Operation = {
  id: string;
  entity_id: string;
  kind: string;
  base_revision: number;
  data: any;
  attempts?: number;
  next_attempt?: number;
  error?: string;
  conflict?: RecordRow;
};
// Kept for older callers: write access to the asset register.
export const writable = (u: Who) => canWrite(u, "assets");
export function conflicts(base: any, local: any, remote: any) {
  return Object.keys(local).filter(
    (k) =>
      JSON.stringify(base[k]) !== JSON.stringify(local[k]) &&
      JSON.stringify(base[k]) !== JSON.stringify(remote[k]) &&
      JSON.stringify(local[k]) !== JSON.stringify(remote[k]),
  );
}
