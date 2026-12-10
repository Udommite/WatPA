import { z } from "zod";
// Roles follow the temple's access plan:
//  super_admin / temple_admin : admin, everything including users and forms
//  abbot                      : read and write all three systems, checks finance
//  editor                     : read and write only the systems listed in modules
//  viewer                     : read all three systems, cannot write
//  guest                      : shared password, read only the systems in modules
export const roles = [
  "super_admin",
  "temple_admin",
  "abbot",
  "editor",
  "viewer",
  "guest",
] as const;
export const modules = ["assets", "finance", "documents"] as const;
export type Module = (typeof modules)[number];
export const roleLabels: Record<string, string> = {
  super_admin: "ผู้ดูแลระบบสูงสุด",
  temple_admin: "ผู้ดูแลระบบ (Admin)",
  abbot: "เจ้าอาวาส",
  editor: "ผู้บันทึกข้อมูล",
  viewer: "ดูข้อมูลได้ทั้งหมด (ไม่แก้ไข)",
  guest: "รหัสกลาง (ดูได้บางระบบ)",
};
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
type Who = { role: string; modules?: string[] | null };
const norm = (u: Who | string): Who => (typeof u === "string" ? { role: u } : u);
const allModules = (r: string) =>
  ["super_admin", "temple_admin", "abbot", "viewer"].includes(r);
export const canRead = (u: Who | string, m: Module) => {
  const w = norm(u);
  return allModules(w.role) || (w.modules ?? [...modules]).includes(m);
};
export const canWrite = (u: Who | string, m: Module) => {
  const w = norm(u);
  if (["super_admin", "temple_admin", "abbot"].includes(w.role)) return true;
  return w.role === "editor" && (w.modules ?? [...modules]).includes(m);
};
export const admin = (u: Who | string) =>
  ["super_admin", "temple_admin"].includes(norm(u).role);
export const isAbbot = (u: Who | string) =>
  ["super_admin", "temple_admin", "abbot"].includes(norm(u).role);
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
export const writable = (u: Who | string) => canWrite(u, "assets");
export function conflicts(base: any, local: any, remote: any) {
  return Object.keys(local).filter(
    (k) =>
      JSON.stringify(base[k]) !== JSON.stringify(local[k]) &&
      JSON.stringify(base[k]) !== JSON.stringify(remote[k]) &&
      JSON.stringify(local[k]) !== JSON.stringify(remote[k]),
  );
}
