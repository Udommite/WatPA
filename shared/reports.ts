import type { RecordRow } from "./model";
export type RegisterType =
  | "movable"
  | "fixed_movable"
  | "supplies"
  | "immovable";
// Three kinds share the movable-property form; land and buildings use the other form.
export const formOf = (t: RegisterType): "movable" | "immovable" =>
  t === "immovable" ? "immovable" : "movable";
export const registerNames: Record<RegisterType, string> = {
  movable: "สังหาริมทรัพย์ที่เคลื่อนที่ได้",
  fixed_movable: "สังหาริมทรัพย์ที่เคลื่อนที่ไม่ได้",
  supplies: "วัสดุ",
  immovable: "อสังหาริมทรัพย์",
};
const disposalReason: Record<string, string> = {
  unusable: "ไม่สามารถใช้งานได้",
  lost: "สูญหาย",
};
export const sourceHash =
  "07a324e0590c9955304dedd26f7816b6f0ca908e0313fec7f755b26e3c7d7ba8";
export const templates = {
  movable: {
    id: "nob-2567-movable-v1-draft",
    identifier: "ทส.ว-ศบว.๑-๒",
    title: "ทะเบียนสังหาริมทรัพย์ของวัด",
    sourcePage: 207,
    widths: [64, 92, 179, 86, 87, 91, 103, 89, 95, 113],
    headers: [
      "เลขที่\nหรือ\nรหัส",
      "วัน เดือน ปี",
      "รายการทรัพย์สิน",
      "ราคา\nต่อหน่วย\n(บาท)",
      "การได้มา",
      "ที่อยู่ของ\nทรัพย์สิน",
      "วัน เดือน ปี",
      "จำนวน\nที่จำหน่าย",
      "เหตุในการ\nจำหน่าย",
      "หมายเหตุ",
    ],
  },
  immovable: {
    id: "nob-2567-immovable-v1-draft",
    identifier: "ศบว. ๑",
    title: "ทะเบียนทรัพย์สินของวัด (ทส.ว.)",
    sourcePage: 204,
    widths: [67, 88, 123, 58, 108, 113, 88, 75, 120, 170],
    headers: [
      "เลขที่\nทรัพย์สิน\n(ทส.ว.)",
      "วัน เดือน ปี\nลงทะเบียน",
      "รายการทรัพย์สิน",
      "จำนวน\nหรือ\nเนื้อที่",
      "หนังสือสำคัญ\nแสดง\nกรรมสิทธิ์",
      "ทรัพย์สินรายนี้\nตั้งอยู่ ณ ตำบล\nอำเภอ จังหวัด",
      "วัน เดือน ปี",
      "จำนวน\nที่จำหน่าย",
      "เหตุในการ\nจำหน่าย",
      "หมายเหตุ",
    ],
  },
} as const;
export function beDate(value: string | undefined | null) {
  if (!value) return "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const [y, m, d] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  if (
    parsed.getUTCFullYear() !== y ||
    parsed.getUTCMonth() !== m - 1 ||
    parsed.getUTCDate() !== d
  )
    return "";
  return `${d}/${m}/${y + 543}`;
}
const method: Record<string, string> = {
  purchased: "ซื้อ",
  donated: "มีผู้บริจาค",
  transferred: "รับโอน",
  other: "อื่น ๆ",
};
export function registerRows(
  records: RecordRow[],
  type: RegisterType,
  locationName: (id: string) => string,
) {
  const form = formOf(type);
  return records
    // Items marked "ไม่แสดงในแบบฟอร์ม" stay in the system but are not printed.
    .filter(
      (r) =>
        r.kind === "asset" &&
        r.data.type === type &&
        r.data.show_in_form !== false,
    )
    .map((r) => {
      const d = r.data,
        o = d.official || {};
      const warnings: string[] = [];
      if (!o.registration_date || !beDate(o.registration_date))
        warnings.push("ไม่ได้ระบุวันที่ลงทะเบียนที่ถูกต้อง");
      if (!o.registration_number && form === "immovable")
        warnings.push("ไม่ได้ระบุเลขที่ทะเบียนทางการ");
      if (form === "immovable" && !o.property_location)
        warnings.push("ไม่ได้ระบุที่ตั้งทรัพย์สิน");
      if (
        form === "movable" &&
        d.acquisition_method === "purchased" &&
        d.value === null
      )
        warnings.push("ยังไม่ทราบราคาซื้อ");
      if (form === "immovable" && !o.title_document)
        warnings.push(
          "ไม่มีข้อมูลหนังสือสำคัญ โปรดตรวจว่ากรณีนี้ต้องระบุหรือไม่",
        );
      if (d.status === "disposed" && !d.disposal_date)
        warnings.push("จำหน่ายออกแล้วแต่ยังไม่ได้ระบุวันที่จำหน่าย");
      const description =
        o.description ||
        [
          d.name,
          d.description,
          form === "movable" ? `จำนวน ${d.quantity} ${d.unit}` : "",
        ]
          .filter(Boolean)
          .join("\n");
      const remarks = [
        o.remarks || d.notes,
        d.acquisition_method === "donated" && d.source
          ? `ผู้ถวาย: ${d.source}`
          : "",
        form === "immovable" &&
        d.acquisition_method === "purchased" &&
        d.value !== null
          ? `ราคา ${Number(d.value).toLocaleString("en-US")} บาท`
          : "",
      ]
        .filter(Boolean)
        .join("\n");
      // Manual p.210: purchase price per unit, "-" when donated or unknown.
      // A donated estimated value never silently becomes the purchase price.
      const money = (n: number) =>
        n.toLocaleString("en-US", {
          minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
          maximumFractionDigits: 2,
        });
      const price =
        d.acquisition_method === "purchased" && d.value !== null
          ? money(Number(d.value))
          : "-";
      const first =
        form === "movable"
          ? [
              o.registration_number || d.code,
              beDate(o.registration_date),
              description,
              price,
              method[d.acquisition_method] || "",
              locationName(d.location_id),
            ]
          : [
              o.registration_number || "",
              beDate(o.registration_date),
              description,
              o.area || `${d.quantity} ${d.unit}`,
              o.title_document || "",
              o.property_location || "",
            ];
      const disposal =
        d.status === "disposed"
          ? [
              beDate(d.disposal_date),
              `${d.quantity} ${d.unit}`,
              disposalReason[d.disposal_reason] || "",
            ]
          : ["", "", ""];
      return {
        id: r.id,
        code: d.code,
        warnings,
        cells: [...first, ...disposal, remarks],
      };
    });
}
