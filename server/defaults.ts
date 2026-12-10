import { randomUUID } from "node:crypto";
import { transaction } from "./db.ts";
import { project } from "./project.ts";
// Starting lists that follow the temple's requirements. Safe to run again:
// anything with the same name and type is skipped.
const categories: [string, string][] = [
  ["movable", "พระพุทธรูป"],
  ["movable", "ศาสนวัตถุ"],
  ["fixed_movable", "พระพุทธรูป"],
  ["fixed_movable", "ศาสนวัตถุ"],
  ["supplies", "วัสดุสำนักงาน"],
  ["supplies", "วัสดุก่อสร้าง"],
  ["immovable", "ที่ดิน"],
  ["immovable", "เสนาสนะ/อาคารถาวร"],
];
const locations = [
  "วิหารธรรม",
  "โรงธรรมเล็ก",
  "โรงทาน",
  "สำนักงาน",
  "หอระฆัง",
  "กุฏิพระแก้ว",
  "กุฏิยอดเขา",
  "ถ้ำบัวขาว",
  "องค์พระใหญ่",
];
export async function applyDefaults(temple: string, user: string) {
  return transaction(temple, async (q) => {
    let added = 0;
    const have = (
      await q.query("SELECT kind,data FROM records WHERE temple_id=$1 AND kind IN ('category','location')", [temple])
    ).rows;
    const add = async (kind: string, data: any) => {
      const row = (
        await q.query(
          "INSERT INTO records(id,temple_id,kind,data,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$5) RETURNING *",
          [randomUUID(), temple, kind, JSON.stringify(data), user],
        )
      ).rows[0];
      await project(q, row);
      added++;
    };
    for (const [type, name] of categories)
      if (!have.some((r) => r.kind === "category" && r.data.name === name && r.data.type === type))
        await add("category", { name, type, parent_id: null, active: true, fields: [] });
    for (const name of locations)
      if (!have.some((r) => r.kind === "location" && r.data.name === name))
        await add("location", { name, parent_id: null, active: true });
    return added;
  });
}
