// Amount in Thai words, e.g. 1250.50 -> "หนึ่งพันสองร้อยห้าสิบบาทห้าสิบสตางค์".
const digit = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
const place = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"];
function group(n: number): string {
  const s = String(n);
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const d = Number(s[i]),
      p = s.length - 1 - i;
    if (!d) continue;
    if (p === 1) out += d === 1 ? "สิบ" : d === 2 ? "ยี่สิบ" : digit[d] + "สิบ";
    else if (p === 0) out += d === 1 && s.length > 1 ? "เอ็ด" : digit[d];
    else out += digit[d] + place[p];
  }
  return out;
}
function int(n: number): string {
  if (n === 0) return "ศูนย์";
  const parts: string[] = [];
  while (n > 0) {
    parts.unshift(group(n % 1000000));
    n = Math.floor(n / 1000000);
  }
  return parts.filter((p, i) => p || i === parts.length - 1).join("ล้าน");
}
export function thaiBahtText(amount: number): string {
  const cents = Math.round(Math.abs(amount) * 100),
    baht = Math.floor(cents / 100),
    satang = cents % 100;
  return (
    int(baht) + "บาท" + (satang ? int(satang) + "สตางค์" : "ถ้วน")
  );
}
