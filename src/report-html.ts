import { templates, registerRows, formOf } from "../shared/reports";
import type { ReportInput } from "./report-engine";
import { thaiBahtText } from "./thai-baht";

// Office of Buddhism forms (คู่มือไวยาวัจกร, PDF p.218 and p.227) rendered as HTML and
// turned into PDF by the browser's print engine. Font follows the forms exactly:
// TH SarabunPSK 16 pt, bold only for the form title, regular everywhere else.
const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const nl = (s: string) => esc(s).replace(/\n/g, "<br>");
const dots = (n: number) => ".".repeat(n);
const shortName = (temple: string) => temple.replace(/^วัด\s*/, "").trim();
export const movableTitle = (temple: string) =>
  `ทะเบียนสังหาริมทรัพย์ของวัด ${shortName(temple) || dots(40)}`;

function page(title: string, body: string, css: string, fontBase: string) {
  return `<!doctype html><html lang="th"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
@font-face{font-family:"TH SarabunPSK";font-weight:400;src:url("${fontBase}THSarabunPSK-Regular.ttf") format("truetype")}
@font-face{font-family:"TH SarabunPSK";font-weight:700;src:url("${fontBase}THSarabunPSK-Bold.ttf") format("truetype")}
@page{size:A4 landscape;margin:10mm}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:#fff;color:#000}
body{font-family:"TH SarabunPSK",sans-serif;font-size:16pt;font-weight:400;line-height:1.05}
.title{font-size:16pt;font-weight:700;text-align:center;margin:0 0 4mm}
table{border-collapse:collapse;width:100%;table-layout:fixed}
${css}</style></head><body>${body}</body></html>`;
}

export function registerHtml(
  input: ReportInput,
  fontBase = "/fonts/",
): string {
  const t = templates[formOf(input.type)],
    rows = registerRows(input.records, input.type, input.locationName),
    official = formOf(input.type) === "movable",
    total = t.widths.reduce((a, b) => a + b, 0),
    th = (h: string, extra = "") =>
      `<th ${extra}>${nl(h)}</th>`,
    h = t.headers;
  const numbers = ["๑", "๒", "๓", "๔", "๕", "๖", "๗", "", "", "๘"]
    .map((n, i) =>
      i === 7 || i === 8
        ? ""
        : `<td class="num"${i === 6 ? ' colspan="3"' : ""}>${n}</td>`,
    )
    .join("");
  const head1 = h
    .map((x, i) =>
      i === 6
        ? th("รายการจำหน่ายทรัพย์สิน", 'colspan="3"')
        : i === 7 || i === 8
          ? ""
          : th(x, 'rowspan="2"'),
    )
    .join("");
  const head2 = h
    .slice(6, 9)
    .map((x) => th(x))
    .join("");
  const body = rows
    .map(
      (r) =>
        `<tr>${r.cells.map((c) => `<td>${nl(c)}</td>`).join("")}</tr>`,
    )
    .join("");
  const css = `
.num{border:0;text-align:center;padding:0 0 1mm}
th{border:1px solid #000;font-weight:400;text-align:center;padding:1mm 1mm;vertical-align:middle}
td{border-left:1px solid #000;border-right:1px solid #000;padding:2mm 1.5mm;vertical-align:top;overflow-wrap:anywhere}
tbody tr:last-child td{border-bottom:1px solid #000}
thead{display:table-header-group}
tr{break-inside:avoid}
.row{display:flex;justify-content:space-between;margin-bottom:4mm}
.wm{position:fixed;top:45%;left:0;right:0;text-align:center;font-size:90pt;color:#000;opacity:.07;transform:rotate(-20deg);z-index:-1}
.foot{position:fixed;bottom:0;left:0;right:0;text-align:center;font-size:10pt}`;
  const draft = official
    ? ""
    : `<div class="wm">ฉบับตรวจสอบ</div><div class="foot">ฉบับตรวจสอบ - ${esc(t.id)} - A4 แนวนอน (ขนาดกระดาษยังรอยืนยัน)</div>`;
  const heading = official
    ? `<h1 class="title">${esc(movableTitle(input.temple))}</h1>`
    : `<h1 class="title">${esc(t.title)}</h1><div class="row"><span>${esc(input.temple)}</span><span>${esc(t.identifier)}</span></div>`;
  return page(
    t.title,
    `${draft}${heading}<table><colgroup>${t.widths
      .map((w) => `<col style="width:${((w / total) * 100).toFixed(3)}%">`)
      .join("")}</colgroup><thead><tr>${numbers}</tr><tr>${head1}</tr><tr>${head2}</tr></thead><tbody>${body}</tbody></table>`,
    css,
    fontBase,
  );
}

export type SummaryRow = {
  month: string;
  day?: string;
  label: string;
  amount: number;
};
export type YearSummary = {
  year: number; // พ.ศ.
  carry: number; // ยอดยกมา
  firstMonth?: string; // e.g. "ม.ค.-69"
  // A custom period (dates in ค.ศ. as YYYY-MM-DD). Without them the form covers the whole year.
  from?: string;
  to?: string;
  receipts: SummaryRow[];
  payments: SummaryRow[];
};
// Baht and satang columns: satang show "-" when zero, as in the manual's sample.
const thaiMonthsLong = ["มกราคม","กุมภาพันธ์","มีนาคม","เมษายน","พฤษภาคม","มิถุนายน","กรกฎาคม","สิงหาคม","กันยายน","ตุลาคม","พฤศจิกายน","ธันวาคม"];
// "13 ธันวาคม 2569" from an ISO (ค.ศ.) date.
export const thaiDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${thaiMonthsLong[m - 1]} ${y + 543}`;
};
const split = (n: number) => {
  const cents = Math.round(Math.abs(n) * 100);
  return [
    (n < 0 ? "-" : "") + Math.floor(cents / 100).toLocaleString("en-US"),
    cents % 100 ? String(cents % 100).padStart(2, "0") : "-",
  ];
};
// Form "สรุปบัญชีรายรับ - รายจ่าย (แบบที่ 1 สำหรับวัด)". Without a summary it is the
// blank form; with one, the rows are filled and spread over as many pages as needed.
export function incomeExpenseHtml(
  temple: string,
  fontBase = "/fonts/",
  summary?: YearSummary,
) {
  const name = shortName(temple) || dots(22);
  const PER = 12;
  const left: (SummaryRow | null)[] = summary
    ? [
        { month: summary.firstMonth || "", day: "1", label: "ยอดยกมา", amount: summary.carry },
        ...summary.receipts,
      ]
    : [{ month: "", label: "ยอดยกมา", amount: NaN }];
  const right: (SummaryRow | null)[] = summary ? [...summary.payments] : [];
  const pages = Math.max(1, Math.ceil(Math.max(left.length, right.length) / PER));
  const sumOf = (r: (SummaryRow | null)[], skipCarry: boolean) =>
    r.reduce(
      (s, x, i) => s + (x && !Number.isNaN(x.amount) && !(skipCarry && i === 0) ? x.amount : 0),
      0,
    );
  const receiptTotal = summary ? sumOf(left, true) : NaN,
    paymentTotal = summary ? sumOf(right, false) : NaN,
    grandLeft = summary ? summary.carry + receiptTotal : NaN,
    balance = summary ? grandLeft - paymentTotal : NaN;
  const cell = (n: number) => {
    if (Number.isNaN(n)) return "<td></td><td></td>";
    const [b, s] = split(n);
    return `<td class="r">${b}</td><td class="c">${s}</td>`;
  };
  const dataRow = (x: SummaryRow | null) =>
    x
      ? `<tr><td class="c">${esc(x.month)}</td><td class="c">${esc(x.day || "")}</td><td class="l">${esc(x.label)}</td>${cell(x.amount)}</tr>`
      : `<tr><td></td><td></td><td></td><td></td><td></td></tr>`;
  const total = (t: string, n: number) =>
    `<tr><td></td><td></td><td class="r">${t}</td>${cell(n)}</tr>`;
  const side = (
    kind: "in" | "out",
    rows: (SummaryRow | null)[],
    last: boolean,
    pageNo: number,
  ) => {
    const label = kind === "in" ? "รายการรับ" : "รายการจ่าย";
    const chunk = rows.slice(pageNo * PER, pageNo * PER + PER);
    while (chunk.length < PER) chunk.push(null);
    const foot = !last
      ? ""
      : kind === "in"
        ? total("รวมรายรับ", receiptTotal) + total("รวมทั้งสิ้น", grandLeft)
        : total("รวมรายจ่าย", paymentTotal) +
          total(
            `ยอดคงเหลือ ณ วันที่ ${summary ? (summary.to ? thaiDate(summary.to) : "31 ธันวาคม " + summary.year) : dots(24)}`,
            balance,
          ) +
          total("รวมทั้งสิ้น", paymentTotal + balance);
    return `<table class="g"><colgroup><col style="width:13%"><col style="width:9%"><col><col style="width:17%"><col style="width:9%"></colgroup>
<thead><tr><th colspan="2">พ.ศ. ${summary ? summary.year : dots(8)}</th><th rowspan="2">${label}</th><th colspan="2">รวมเงิน</th></tr>
<tr><th>เดือน</th><th>วันที่</th><th>บาท</th><th>ส.ต.</th></tr></thead><tbody>${chunk.map(dataRow).join("")}${foot}</tbody></table>`;
  };
  const sign = (label: string, role: string) =>
    `<div class="sg"><div>${label}</div><div class="ln">ลงชื่อ${dots(40)}</div><div>${role}</div></div>`;
  const css = `
.r0{text-align:right;margin:0}
.c{text-align:center}
p.c{margin:0}
.wrap{display:flex;gap:6mm;align-items:flex-start;margin-top:2mm}
.wrap>table{flex:1}
.g th,.g td{border:1px solid #000;text-align:center;padding:.4mm 1mm;height:7mm;font-weight:400}
.g td.l{text-align:left}.g td.r{text-align:right}
.sig{display:flex;gap:6mm;margin-top:4mm;break-inside:avoid}
.sg{flex:1;text-align:center}
.sg .ln{margin-top:5mm}
.sheet{break-after:page}.sheet:last-child{break-after:auto}`;
  const body = Array.from({ length: pages }, (_, p) => {
    const last = p === pages - 1;
    return `<section class="sheet"><p class="r0">(แบบที่ 1 สำหรับวัด)</p>
<h1 class="title" style="margin:0">สรุปบัญชีรายรับ - รายจ่าย</h1>
<p class="c">${summary && summary.from && summary.to ? "ตั้งแต่วันที่ " + thaiDate(summary.from) + " ถึงวันที่ " + thaiDate(summary.to) : "ประจำปี " + (summary ? summary.year + " (วันที่ 1 มกราคม - 31 ธันวาคม " + summary.year + ")" : dots(10) + " (วันที่ " + dots(14) + " - " + dots(14) + ")")}</p>
<p class="c">วัด ${esc(name)} ตำบล${dots(18)} อำเภอ${dots(18)} จังหวัด${dots(18)}</p>
<div class="wrap">${side("in", left, last, p)}${side("out", right, last, p)}</div>
${last ? `<div class="sig">${sign("ตรวจถูกต้องแล้ว", "เจ้าอาวาส")}${sign("ผู้จัดทำบัญชี", "ไวยาวัจกร")}</div>` : ""}</section>`;
  }).join("");
  return page("สรุปบัญชีรายรับ - รายจ่าย", body, css, fontBase);
}
// Month-end balance report (รายงานเงินคงเหลือประจำเดือน).
export function balanceReportHtml(
  temple: string,
  fontBase: string,
  year: number,
  month: number,
  accounts: { name: string; kind: string; account_no: string; balance: number }[],
  asOf?: string, // ISO date (ค.ศ.); when given it replaces the month-end date
) {
  const months = ["มกราคม","กุมภาพันธ์","มีนาคม","เมษายน","พฤษภาคม","มิถุนายน","กรกฎาคม","สิงหาคม","กันยายน","ตุลาคม","พฤศจิกายน","ธันวาคม"];
  const last = new Date(year - 543, month, 0).getDate();
  const fmt = (n: number) => split(n).join(".");
  const tot = (kind: string) =>
    accounts.filter((a) => a.kind === kind).reduce((s, a) => s + a.balance, 0);
  const rows = accounts
    .map(
      (a) =>
        `<tr><td class="l">${esc(a.name)}</td><td>${a.kind === "cash" ? "เงินสด" : "ธนาคาร"}</td><td>${esc(a.account_no)}</td><td class="r">${fmt(a.balance)}</td></tr>`,
    )
    .join("");
  const css = `
.c{text-align:center;margin:0}
.g th,.g td{border:1px solid #000;padding:1mm 2mm;text-align:center;font-weight:400}
.g td.l{text-align:left}.g td.r{text-align:right}
.sig{display:flex;gap:6mm;margin-top:10mm;break-inside:avoid}
.sg{flex:1;text-align:center}.sg .ln{margin-top:8mm}`;
  return page(
    "รายงานเงินคงเหลือประจำเดือน",
    `<h1 class="title">รายงานเงินคงเหลือประจำเดือน</h1>
<p class="c">วัด ${esc(shortName(temple))}</p>
<p class="c">ณ วันที่ ${asOf ? thaiDate(asOf) : `${last} ${months[month - 1]} พ.ศ. ${year}`}</p>
<table class="g" style="margin-top:6mm"><colgroup><col><col style="width:16%"><col style="width:22%"><col style="width:22%"></colgroup>
<thead><tr><th>บัญชี</th><th>ประเภท</th><th>เลขที่บัญชี</th><th>คงเหลือ (บาท)</th></tr></thead>
<tbody>${rows}
<tr><td class="r" colspan="3">รวมเงินสด</td><td class="r">${fmt(tot("cash"))}</td></tr>
<tr><td class="r" colspan="3">รวมเงินในธนาคาร</td><td class="r">${fmt(tot("bank"))}</td></tr>
<tr><td class="r" colspan="3">รวมทั้งสิ้น</td><td class="r">${fmt(tot("cash") + tot("bank"))}</td></tr></tbody></table>
<div class="sig"><div class="sg"><div>ผู้จัดทำบัญชี</div><div class="ln">ลงชื่อ${dots(40)}</div><div>ไวยาวัจกร</div></div><div class="sg"><div>ตรวจถูกต้องแล้ว</div><div class="ln">ลงชื่อ${dots(40)}</div><div>เจ้าอาวาส</div></div></div>`,
    css,
    fontBase,
  );
}

// Payment voucher (ใบสำคัญรับเงิน), laid out like the temple's paper form. The date is the
// day the entry was recorded and is printed in every date spot, so it stays the same however
// late the signatures come. The payee's own details are left blank for handwriting.
export function voucherHtml(
  temple: string,
  fontBase: string,
  v: { no: string; date: string; detail: string; amount: number; category: string; direction: string },
  profile: { address?: string; phone?: string; treasurer_name?: string } = {},
) {
  const [y, m, d] = v.date.split("-").map(Number);
  const months = ["มกราคม","กุมภาพันธ์","มีนาคม","เมษายน","พฤษภาคม","มิถุนายน","กรกฎาคม","สิงหาคม","กันยายน","ตุลาคม","พฤศจิกายน","ธันวาคม"];
  const when = `${d} ${months[m - 1]} ${y + 543}`;
  const [baht, satang] = split(v.amount);
  const rows = Array.from({ length: 10 }, (_, i) =>
    i === 0
      ? `<tr><td>1</td><td class="l">${esc(v.detail)}</td><td>${baht}</td><td>${satang}</td></tr>`
      : `<tr><td>&nbsp;</td><td></td><td></td><td></td></tr>`,
  ).join("");
  const css = `@page{size:A4 portrait;margin:15mm}
.r0{text-align:right;margin:0 0 3mm}.ln{display:inline-block;border-bottom:1px dotted #000;min-width:50mm}
.g{margin-top:4mm}.g th,.g td{border:1px solid #000;padding:1.2mm 2mm;text-align:center;font-weight:400}
.g td.l{text-align:left}.g tr:not(:first-child) td{border-top:1px dotted #000}
.sg{margin:8mm 0 0 auto;width:90mm;text-align:center}.sg div{margin-top:1.5mm}p{margin:3mm 0}`;
  return page(
    "ใบสำคัญรับเงิน " + v.no,
    `<h1 class="title" style="margin-bottom:8mm">ใบสำคัญรับเงิน</h1>
<p class="r0">เลขที่ ${esc(v.no)}</p>
<p class="r0">วันที่ ${when}</p>
<p>ข้าพเจ้า <span class="ln" style="min-width:75mm">&nbsp;</span> เลขประจำตัวประชาชน <span class="ln" style="min-width:50mm">&nbsp;</span></p>
<p>อยู่บ้านเลขที่ <span class="ln" style="min-width:140mm">&nbsp;</span></p>
<p>เบอร์โทร. <span class="ln">&nbsp;</span></p>
<p>ได้รับเงินจาก วัด${esc(shortName(temple))}${profile.address ? " " + esc(profile.address) : ""}${profile.phone ? " โทร. " + esc(profile.phone) : ""} ดังรายการต่อไปนี้</p>
<table class="g"><colgroup><col style="width:14%"><col><col style="width:16%"><col style="width:10%"></colgroup>
<thead><tr><th rowspan="2">ลำดับที่</th><th rowspan="2">รายการ</th><th colspan="2">จำนวนเงิน</th></tr><tr><th>บาท</th><th>ส.ต.</th></tr></thead>
<tbody>${rows}</tbody></table>
<p>รวมเป็นเงินทั้งสิ้น ${baht}${satang === "-" ? "" : "." + satang} บาท</p>
<p style="text-align:center">( ${esc(thaiBahtText(v.amount))} )</p>
<div class="sg"><div>ผู้รับเงิน ${dots(40)}</div><div>( ${dots(38)} )</div><div>วันที่ ${when}</div></div>
<div class="sg" style="margin-top:12mm"><div>ผู้จ่ายเงิน ${dots(40)}</div><div>( ${profile.treasurer_name ? esc(profile.treasurer_name) : dots(38)} )</div><div>วันที่ ${when}</div></div>`,
    css,
    fontBase,
  );
}

// Every export opens in a NEW tab as a preview. The tab has a bar with the
// print / save-as-PDF button; the bar is hidden when printing.
const bar = (title: string) => `<style>
@media screen{
body{background:#e5e7eb;padding:76px 0 32px}
.pv-sheet{background:#fff;margin:0 auto;padding:10mm;width:min(100%,297mm);box-shadow:0 1px 6px rgba(0,0,0,.25)}
.pv-bar{position:fixed;top:0;left:0;right:0;z-index:9;display:flex;gap:12px;align-items:center;justify-content:space-between;padding:10px 16px;background:#8a6208;color:#fff;font:600 16px "Noto Sans Thai",system-ui,sans-serif}
.pv-bar button{font:600 15px "Noto Sans Thai",system-ui,sans-serif;border:0;border-radius:8px;padding:8px 16px;cursor:pointer;background:#fff;color:#5c4106}
}
@media print{.pv-bar{display:none}}
</style><div class="pv-bar"><span>${esc(title)}</span><span><button onclick="window.print()">พิมพ์ / บันทึกเป็น PDF</button> <button onclick="window.close()">ปิด</button></span></div>`;
export function withPreviewBar(html: string, title: string) {
  return html
    .replace(/<body>/, `<body>${bar(title)}<div class="pv-sheet">`)
    .replace(/<\/body>/, "</div></body>");
}
function newTab() {
  const w = window.open("about:blank", "_blank");
  if (!w) throw new Error("เบราว์เซอร์บล็อกหน้าต่างใหม่ กรุณาอนุญาตป๊อปอัปของเว็บนี้");
  w.document.write(
    '<p style="font:18px system-ui;padding:24px">กำลังเตรียมเอกสาร...</p>',
  );
  return w;
}
// Must be called straight from a click so the browser allows the new tab.
export function openPreview(html: string | Promise<string>, title = "ตัวอย่างเอกสาร") {
  const w = newTab();
  Promise.resolve(html)
    .then((h) => {
      w.document.open();
      w.document.write(withPreviewBar(h, title));
      w.document.close();
    })
    .catch((e) => {
      w.close();
      throw e;
    });
}
// For documents that are already a PDF file: the browser's own viewer is the preview.
export function openBlobPreview(blob: Blob | Promise<Blob>) {
  const w = newTab();
  Promise.resolve(blob)
    .then((b) => {
      w.location.href = URL.createObjectURL(b);
    })
    .catch(() => w.close());
}
