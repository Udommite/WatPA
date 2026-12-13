import FileDrop from "./FileDrop";
import { useEffect, useMemo, useState } from "react";
import ExcelJS from "exceljs";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  FormControlLabel,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import Papa from "papaparse";
import type { RecordRow } from "../shared/model";
import {
  templates,
  registerRows,
  formOf,
  registerNames,
  type RegisterType,
} from "../shared/reports";
import { importFields, planImport, type Mapping } from "../shared/imports";
import {
  pdfBlob,
  xlsxBuffer,
  downloadBlob,
  photoCatalog,
  incomeExpenseXlsx,
} from "./report-engine";
import {
  registerHtml,
  incomeExpenseHtml,
  openPreview,
  openBlobPreview,
} from "./report-html";
import { importAssets } from "./store";
export default function Reports({
  records,
  temple,
  locationName,
  canEdit,
  onChange,
  photos,
}: {
  records: RecordRow[];
  temple: string;
  locationName: (id: string) => string;
  canEdit: boolean;
  onChange: () => Promise<void>;
  photos: any[];
}) {
  const [type, setType] = useState<RegisterType>("movable"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [accepted, setAccepted] = useState(false);
  const input = { type, temple, records, locationName },
    mapped = registerRows(records, type, locationName),
    template = templates[formOf(type)];
  const warnings = mapped.flatMap((r) =>
    r.warnings.map((w) => r.code + ": " + w),
  );
  useEffect(() => {
    setAccepted(false);
  }, [type, records]);
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const narrow = useMediaQuery(useTheme().breakpoints.down("md"));
  const sx = { p: { xs: 2, sm: 3 } };
  return (
    <Stack spacing={2}>
      <Paper variant="outlined" sx={sx}>
        <Stack spacing={2}>
          <Typography variant="h6" component="h3">
            ทะเบียนทรัพย์สิน
          </Typography>
          <TextField
            select
            label="ประเภททรัพย์สิน"
            value={type}
            onChange={(e) => setType(e.target.value as RegisterType)}
            slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
            fullWidth
          >
            {(Object.keys(registerNames) as RegisterType[]).map((t) => (
              <option key={t} value={t}>
                {registerNames[t]} (
                {formOf(t) === "immovable" ? "ศบว.1" : "ทส.ว-ศบว.1-2"})
              </option>
            ))}
          </TextField>
          {warnings.length > 0 && (
            <Alert severity="warning">
              <Typography variant="subtitle2">
                ข้อควรตรวจสอบ {warnings.length} ข้อ
              </Typography>
              <Box component="ul" sx={{ m: 0, pl: 3, maxHeight: 240, overflow: "auto" }}>
                {warnings.slice(0, 100).map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </Box>
              {warnings.length > 100 && (
                <Typography variant="body2">และอีก {warnings.length - 100} ข้อ</Typography>
              )}
            </Alert>
          )}
          {narrow ? (
            <Stack spacing={1.5}>
              {mapped.slice(0, 100).map((r) => (
                <Card key={r.id} variant="outlined">
                  <CardContent>
                    {r.cells.map((c, i) => (
                      <Box key={i} sx={{ display: "flex", gap: 1, py: 0.25 }}>
                        <Typography variant="caption" color="text.secondary" sx={{ flex: "0 0 40%" }}>
                          {template.headers[i]}
                        </Typography>
                        <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                          {c || "-"}
                        </Typography>
                      </Box>
                    ))}
                  </CardContent>
                </Card>
              ))}
            </Stack>
          ) : (
            <TableContainer sx={{ maxHeight: 520 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    {template.headers.map((h, i) => (
                      <TableCell key={i}>{h}</TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {mapped.slice(0, 100).map((r) => (
                    <TableRow key={r.id} hover>
                      {r.cells.map((c, i) => (
                        <TableCell
                          key={i}
                          sx={{ whiteSpace: "pre-wrap", minWidth: 80, maxWidth: 220 }}
                        >
                          {c || "-"}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
          <FormControlLabel
            control={
              <Checkbox
                checked={accepted}
                onChange={(e) => setAccepted(e.target.checked)}
              />
            }
            label="ตรวจข้อมูลแล้ว"
          />
          <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: "wrap", justifyContent: "flex-end" }}>
            <Button
              variant="outlined"
              disabled={busy || !accepted || !mapped.length}
              onClick={() =>
                void run(async () =>
                  openPreview(
                    registerHtml(input, location.origin + "/fonts/"),
                    template.title,
                  ),
                )
              }
            >
              ดูตัวอย่างและบันทึก PDF
            </Button>
            <Button
              variant="contained"
              disabled={busy || !accepted || !mapped.length}
              onClick={() =>
                void run(async () => {
                  const buffer = await xlsxBuffer(input);
                  downloadBlob(
                    new Blob([new Uint8Array(buffer as ArrayBuffer)], {
                      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    }),
                    template.id + ".xlsx",
                  );
                })
              }
            >
              ดาวน์โหลด Excel
            </Button>
          </Stack>
          {busy && (
            <Typography role="status" color="text.secondary">
              กำลังเตรียมไฟล์...
            </Typography>
          )}
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </Paper>
      <Paper variant="outlined" sx={sx}>
        <Stack spacing={2}>
          <Typography variant="h6" component="h3">
            สรุปบัญชีรายรับ - รายจ่าย (แบบที่ 1 สำหรับวัด)
          </Typography>
          <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: "wrap", justifyContent: "flex-end" }}>
            <Button
              variant="outlined"
              disabled={busy}
              onClick={() =>
                void run(async () =>
                  openPreview(
                    incomeExpenseHtml(temple, location.origin + "/fonts/"),
                    "สรุปบัญชีรายรับ - รายจ่าย (แบบเปล่า)",
                  ),
                )
              }
            >
              ดูตัวอย่างและบันทึก PDF
            </Button>
            <Button
              variant="outlined"
              disabled={busy}
              onClick={() =>
                void run(async () =>
                  downloadBlob(
                    new Blob(
                      [
                        new Uint8Array(
                          (await incomeExpenseXlsx(temple)) as ArrayBuffer,
                        ),
                      ],
                      {
                        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                      },
                    ),
                    "income-expense-summary.xlsx",
                  ),
                )
              }
            >
              ดาวน์โหลด Excel
            </Button>
          </Stack>
        </Stack>
      </Paper>
      <Paper variant="outlined" sx={sx}>
        <Stack spacing={2} sx={{ alignItems: "flex-start" }}>
          <Typography variant="h6" component="h3">
            บัญชีภาพทรัพย์สิน
          </Typography>
          <Button
            variant="outlined"
            disabled={busy}
            onClick={() =>
              void run(async () =>
                openBlobPreview(photoCatalog(input, photos)),
              )
            }
          >
            ดูตัวอย่างและบันทึกบัญชีภาพ PDF
          </Button>
        </Stack>
      </Paper>
      {canEdit && (
        <Importer
          records={records}
          locationName={locationName}
          onChange={onChange}
        />
      )}
    </Stack>
  );
}
// Bound the ZIP's declared expansion before handing XML to ExcelJS.
export function checkXlsxSize(buffer: ArrayBuffer) {
  const v = new DataView(buffer);
  let total = 0,
    count = 0;
  for (let i = Math.max(0, v.byteLength - 65557); i + 22 <= v.byteLength; i++) {
    if (v.getUint32(i, true) !== 0x06054b50) continue;
    const entries = v.getUint16(i + 10, true),
      start = v.getUint32(i + 16, true);
    if (entries > 2000 || entries === 65535)
      throw new Error("ไฟล์ Excel มีส่วนประกอบมากเกินไป");
    let pos = start;
    for (let n = 0; n < entries; n++) {
      if (pos + 46 > v.byteLength || v.getUint32(pos, true) !== 0x02014b50)
        throw new Error("โครงสร้าง Excel ไม่ถูกต้อง");
      total += v.getUint32(pos + 24, true);
      count++;
      if (total > 30 * 1024 * 1024)
        throw new Error("ข้อมูล Excel หลังขยายเกิน 30 MB");
      pos +=
        46 +
        v.getUint16(pos + 28, true) +
        v.getUint16(pos + 30, true) +
        v.getUint16(pos + 32, true);
    }
    if (count) return;
  }
  throw new Error("ไม่พบโครงสร้าง XLSX ที่รองรับ");
}
function Importer({
  records,
  locationName,
  onChange,
}: {
  records: RecordRow[];
  locationName: (id: string) => string;
  onChange: () => Promise<void>;
}) {
  const [source, setSource] = useState<Record<string, string>[]>([]),
    [mapping, setMapping] = useState<Mapping>({}),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [result, setResult] = useState("");
  const headers = Object.keys(source[0] || {});
  const plan = useMemo(
    () => planImport(source, mapping, records, locationName),
    [source, mapping, records],
  );
  const invalid = plan.filter((r) => r.errors.length).length;
  async function load(file: File) {
    setError("");
    setResult("");
    setSource([]);
    setBusy(true);
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error("ไฟล์ต้องไม่เกิน 5 MB");
      let matrix: string[][] = [];
      if (/\.csv$/i.test(file.name)) {
        const parsed = Papa.parse<string[]>(await file.text(), {
          skipEmptyLines: "greedy",
        });
        if (parsed.errors.length)
          throw new Error("CSV ไม่ถูกต้อง: " + parsed.errors[0].message);
        matrix = parsed.data;
      } else if (/\.xlsx$/i.test(file.name)) {
        const buffer = await file.arrayBuffer();
        checkXlsxSize(buffer);
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(buffer);
        if (wb.worksheets.length !== 1)
          throw new Error(
            "กรุณาใช้ไฟล์ที่มีหนึ่งชีต เพื่อระบุข้อมูลที่จะนำเข้าอย่างชัดเจน",
          );
        const sheet = wb.worksheets[0];
        if (sheet.rowCount > 1001 || sheet.columnCount > 100)
          throw new Error("รองรับสูงสุด 1,000 แถวข้อมูล และ 100 คอลัมน์");
        sheet.eachRow({ includeEmpty: true }, (row) => {
          const cells: string[] = [];
          for (let i = 1; i <= sheet.columnCount; i++) {
            const value = row.getCell(i).value;
            cells.push(
              value instanceof Date
                ? value.toISOString().slice(0, 10)
                : value &&
                    typeof value === "object" &&
                    ("formula" in value || "sharedFormula" in value)
                  ? "#FORMULA!"
                  : value && typeof value === "object" && "richText" in value
                    ? value.richText.map((x) => x.text).join("")
                    : String(value ?? ""),
            );
          }
          matrix.push(cells);
        });
      } else throw new Error("รองรับเฉพาะ .csv และ .xlsx");
      const cols = (matrix.shift() || []).map((x) =>
        x.trim().replace(/^\uFEFF/, ""),
      );
      if (
        !cols.length ||
        cols.some((x) => !x) ||
        new Set(cols).size !== cols.length
      )
        throw new Error("หัวคอลัมน์ต้องไม่ว่างและไม่ซ้ำ");
      matrix = matrix.filter((r) => r.some((v) => v.trim()));
      if (!matrix.length || matrix.length > 1000)
        throw new Error("ต้องมีข้อมูล 1-1,000 แถว");
      if (matrix.some((r) => r.length > cols.length))
        throw new Error("จำนวนคอลัมน์บางแถวเกินหัวตาราง");
      setSource(
        matrix.map((r) =>
          Object.fromEntries(cols.map((c, i) => [c, r[i] || ""])),
        ),
      );
      setMapping(
        Object.fromEntries(
          importFields.map(([key, label]) => [
            key,
            cols.find((c) => c === key || c === label) || "",
          ]),
        ),
      );
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Stack spacing={2}>
        <Typography variant="h6" component="h3">
          นำเข้าทรัพย์สินจาก Excel / CSV
        </Typography>
        <FileDrop
          instant
          accept=".xlsx,.csv"
          label="ลากไฟล์ Excel (.xlsx) หรือ CSV มาวางที่นี่"
          onFiles={(l) => {
            if (!busy && l[0]) void load(l[0]);
          }}
        />
        {source.length > 0 && (
          <>
            <Box
              sx={{
                display: "grid",
                gap: 2,
                gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", lg: "repeat(3, 1fr)" },
              }}
            >
              {importFields.map(([key, label]) => (
                <TextField
                  key={key}
                  select
                  size="small"
                  label={label}
                  value={mapping[key] || ""}
                  onChange={(e) =>
                    setMapping({ ...mapping, [key]: e.target.value })
                  }
                  slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
                >
                  <option value="">ไม่ระบุ / ใช้ค่าเริ่มต้น</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </TextField>
              ))}
            </Box>
            <Typography>
              {source.length} รายการ ผิดพลาด {invalid} รายการ
            </Typography>
            <TableContainer sx={{ maxHeight: 420 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell>แถว</TableCell>
                    <TableCell>รหัส</TableCell>
                    <TableCell>ชื่อ</TableCell>
                    <TableCell>ผลตรวจ</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {plan.slice(0, 30).map((r) => (
                    <TableRow key={r.line}>
                      <TableCell>{r.line}</TableCell>
                      <TableCell sx={{ wordBreak: "break-word" }}>{r.data?.code || r.raw[mapping.code]}</TableCell>
                      <TableCell sx={{ wordBreak: "break-word" }}>{r.data?.name || r.raw[mapping.name]}</TableCell>
                      <TableCell sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                        {r.errors.join("; ") || "พร้อมนำเข้า"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
            <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: "wrap", justifyContent: "flex-end" }}>
              <Button variant="outlined" disabled={busy} onClick={() => setSource([])}>
                ยกเลิก
              </Button>
              <Button
                variant="contained"
                disabled={busy || invalid > 0}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  try {
                    await importAssets(plan.map((r) => r.data));
                    setResult(
                      `บันทึก ${plan.length} รายการในเครื่องแล้ว รอซิงก์ทีละรายการกับส่วนกลาง`,
                    );
                    setSource([]);
                    await onChange();
                  } catch (e: any) {
                    setError(e.message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                ยืนยันนำเข้า {plan.length} รายการ
              </Button>
            </Stack>
          </>
        )}
        {busy && <Typography color="text.secondary">กำลังประมวลผล...</Typography>}
        {error && <Alert severity="error">{error}</Alert>}
        {result && <Alert severity="success">{result}</Alert>}
      </Stack>
    </Paper>
  );
}
