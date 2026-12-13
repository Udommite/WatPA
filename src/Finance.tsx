import Modal from "./Modal";
import { notify, promptDialog, confirmDialog } from "./dialog";
import { reminders } from "../shared/reminders";
import FileDrop from "./FileDrop";
import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  AlertTitle,
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  Checkbox,
  Chip,
  Divider,
  Drawer,
  FormControl,
  FormControlLabel,
  FormLabel,
  Grid,
  IconButton,
  LinearProgress,
  Link,
  List,
  ListItem,
  ListItemText,
  Paper,
  Radio,
  RadioGroup,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import CloseIcon from "@mui/icons-material/Close";
import EventIcon from "@mui/icons-material/Event";
import PrintIcon from "@mui/icons-material/Print";
import { admin, canWrite, isAbbot, isTreasurer, signerLabels } from "../shared/model";
import * as store from "./store";
import { useDraft } from "./draft";
import {
  incomeExpenseHtml,
  balanceReportHtml,
  voucherHtml,
  openPreview,
  type YearSummary,
} from "./report-html";
const thaiMonths = [
  "ม.ค.",
  "ก.พ.",
  "มี.ค.",
  "เม.ย.",
  "พ.ค.",
  "มิ.ย.",
  "ก.ค.",
  "ส.ค.",
  "ก.ย.",
  "ต.ค.",
  "พ.ย.",
  "ธ.ค.",
];
const baht = (n: number) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const be = (d: string) => {
  const [y, m, day] = d.split("-").map(Number);
  return `${day}/${m}/${y + 543}`;
};
const thaiLong = (d: string) => {
  const [y, m, day] = d.split("-").map(Number);
  return `${day} ${thaiMonths[m - 1]} ${y + 543}`;
};
const today = () => new Date().toLocaleDateString("sv-SE");
const kinds: Record<string, string> = {
  receipt: "ใบเสร็จรับเงิน",
  invoice: "ใบแจ้งหนี้",
  voucher: "ใบสำคัญรับเงิน (ไม่มีใบเสร็จ)",
};
const addDays = (iso: string, n: number) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const addMonths = (iso: string, n: number) => {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(d, last));
  return t.toISOString().slice(0, 10);
};
const counted = (e: any) => !e.needs_signatures || e.sig_count >= 2;
const sum = (list: any[]) => list.reduce((s, e) => s + Number(e.amount), 0);
const tabs = [
  "ภาพรวม",
  "รายการรับ-จ่าย",
  "เงินคงเหลือและ Statement",
  "พิมพ์รายงาน",
  "ตั้งค่าบัญชี",
] as const;
export default function Finance({ user }: { user: any }) {
  const [tab, setTab] = useState<(typeof tabs)[number]>("ภาพรวม"),
    [d, setD] = useState<any>(null),
    [error, setError] = useState(""),
    [note, setNote] = useState(""),
    [year, setYear] = useState(new Date().getFullYear() + 543),
    [month, setMonth] = useState(0),
    [account, setAccount] = useState(""),
    [dir, setDir] = useState(""),
    [edit, setEdit] = useState<any>(null),
    [open, setOpen] = useState<string>(""),
    [history, setHistory] = useState<any[]>([]),
    [busy, setBusy] = useState(false),
    [attachFor, setAttachFor] = useState<any>(null),
    [statementOpen, setStatementOpen] = useState(false),
    [newOpen, setNewOpen] = useState(false),
    [rangeFrom, setRangeFrom] = useState(() => today().slice(0, 8) + "01"),
    [rangeTo, setRangeTo] = useState(today);
  const mobile = useMediaQuery(useTheme().breakpoints.down("md"));
  const write = canWrite(user, "finance"),
    abbot = isAbbot(user),
    signer = user.signer;
  const load = async () => {
    try {
      setD(await store.api("/fin/data"));
      setError("");
    } catch (e: any) {
      setError(e.message);
    }
  };
  useEffect(() => {
    void load();
  }, []);
  // The side panel shows the history of the entry that is open.
  useEffect(() => {
    if (!open) return setHistory([]);
    store
      .api("/fin/entries/" + open + "/history")
      .then(setHistory)
      .catch((er: any) => setError(er.message));
  }, [open, d]);
  const act = async (fn: () => Promise<any>, okMessage = "") => {
    setBusy(true);
    try {
      await fn();
      await load();
      setNote(okMessage);
      setError("");
      return true;
    } catch (e: any) {
      setError(e.message);
      void notify(e.message, "error");
      return false;
    } finally {
      setBusy(false);
    }
  };
  // Admin-only removal; the server refuses (with a reason) anything others still depend on.
  const remove = async (path: string, title: string, text: string, done: string) => {
    if (!(await confirmDialog(title, { text, confirmText: "ลบ", danger: true }))) return;
    await act(() => store.api(path, { method: "DELETE" }), done);
  };
  const entries: any[] = d?.entries || [];
  const inYear = useMemo(
    () => entries.filter((e) => Number(e.entry_date.slice(0, 4)) + 543 === year),
    [entries, year],
  );
  const inPeriod = inYear.filter(
    (e) => !month || Number(e.entry_date.slice(5, 7)) === month,
  );
  const good = inPeriod.filter(counted);
  const incomeTotal = sum(good.filter((e) => e.direction === "in")),
    expenseTotal = sum(good.filter((e) => e.direction === "out"));
  const cash = (d?.accounts || [])
      .filter((a: any) => a.kind === "cash")
      .reduce((s: number, a: any) => s + (d.balances[a.id] || 0), 0),
    bank = (d?.accounts || [])
      .filter((a: any) => a.kind === "bank")
      .reduce((s: number, a: any) => s + (d.balances[a.id] || 0), 0);
  // Balance of one account at the end of a given month (year in BE, month 1-12).
  const balanceAt = (acc: any, y: number, m: number) => {
    const limit = `${y - 543}-${String(m).padStart(2, "0")}-31`;
    return (
      Number(acc.opening_balance) +
      entries
        .filter(
          (e) => e.account_id === acc.id && e.entry_date <= limit && counted(e),
        )
        .reduce(
          (s, e) => s + (e.direction === "in" ? 1 : -1) * Number(e.amount),
          0,
        )
    );
  };
  if (!d)
    return error ? (
      <Alert severity="error" role="alert">
        {error}
      </Alert>
    ) : (
      <Typography>กำลังโหลดข้อมูลบัญชี...</Typography>
    );
  const accounts: any[] = d.accounts,
    cats: any[] = d.categories;
  const year_list = Array.from(
    new Set([
      new Date().getFullYear() + 543,
      ...entries.map((e) => Number(e.entry_date.slice(0, 4)) + 543),
    ]),
  ).sort((a, b) => b - a);
  const periodPicker = (
    <Stack direction={{ xs: "column", sm: "row" }} sx={{ gap: 2 }}>
      <TextField
        select
        size="small"
        label="ปี พ.ศ."
        value={year}
        onChange={(e) => setYear(Number(e.target.value))}
        slotProps={nativeSel}
        sx={{ minWidth: 140 }}
      >
        {year_list.map((y) => (
          <option key={y}>{y}</option>
        ))}
      </TextField>
      <TextField
        select
        size="small"
        label="เดือน"
        value={month}
        onChange={(e) => setMonth(Number(e.target.value))}
        slotProps={nativeSel}
        sx={{ minWidth: 140 }}
      >
        <option value={0}>ทั้งปี</option>
        {thaiMonths.map((m, i) => (
          <option key={m} value={i + 1}>
            {m}
          </option>
        ))}
      </TextField>
    </Stack>
  );
  const byCategory = (direction: string) => {
    const map = new Map<string, number>();
    for (const e of good.filter((x) => x.direction === direction))
      map.set(e.category_name, (map.get(e.category_name) || 0) + Number(e.amount));
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  };
  const monthly = thaiMonths.map((m, i) => {
    const list = inYear.filter(
      (e) => counted(e) && Number(e.entry_date.slice(5, 7)) === i + 1,
    );
    return [
      m,
      sum(list.filter((e) => e.direction === "in")),
      sum(list.filter((e) => e.direction === "out")),
    ] as const;
  });
  const maxMonth = Math.max(1, ...monthly.flatMap(([, a, b]) => [a, b]));
  const visible = entries.filter(
    (e) =>
      Number(e.entry_date.slice(0, 4)) + 543 === year &&
      (!month || Number(e.entry_date.slice(5, 7)) === month) &&
      (!account ||
        (account === "cash"
          ? e.account_kind === "cash"
          : account === "bank"
            ? e.account_kind === "bank"
            : e.account_id === account)) &&
      (!dir || e.direction === dir),
  );
  const pendingCheck = entries.filter((e) => e.status === "pending").length,
    pendingSign = entries.filter((e) => e.needs_signatures && e.sig_count < 2)
      .length;
  const rangeOk = !!rangeFrom && !!rangeTo && rangeFrom <= rangeTo;
  const yearSummary = (): YearSummary => {
    const from = rangeFrom,
      to = rangeTo;
    const carry =
      accounts.reduce((s, a) => s + Number(a.opening_balance), 0) +
      entries
        .filter((e) => e.entry_date < from && counted(e))
        .reduce((s, e) => s + (e.direction === "in" ? 1 : -1) * Number(e.amount), 0);
    const inRange = entries.filter((e) => counted(e) && e.entry_date >= from && e.entry_date <= to);
    const [fy, fm] = from.split("-").map(Number),
      [ty, tm] = to.split("-").map(Number);
    const rows = (direction: string) => {
      const out: { month: string; day: string; label: string; amount: number }[] = [];
      for (let y = fy, m = fm; y < ty || (y === ty && m <= tm); m === 12 ? ((m = 1), y++) : m++) {
        const map = new Map<string, number>();
        for (const e of inRange.filter(
          (x) =>
            x.direction === direction &&
            Number(x.entry_date.slice(0, 4)) === y &&
            Number(x.entry_date.slice(5, 7)) === m,
        ))
          map.set(e.category_name, (map.get(e.category_name) || 0) + Number(e.amount));
        for (const [label, amount] of map)
          out.push({
            month: `${thaiMonths[m - 1]}-${String((y + 543) % 100).padStart(2, "0")}`,
            day: String(new Date(y, m, 0).getDate()),
            label,
            amount,
          });
      }
      return out;
    };
    return {
      year: ty + 543,
      from,
      to,
      carry,
      firstMonth: `${thaiMonths[fm - 1]}-${String((fy + 543) % 100).padStart(2, "0")}`,
      receipts: rows("in"),
      payments: rows("out"),
    };
  };
  const balanceTo = (acc: any, to: string) =>
    Number(acc.opening_balance) +
    entries
      .filter((e) => e.account_id === acc.id && e.entry_date <= to && counted(e))
      .reduce((s, e) => s + (e.direction === "in" ? 1 : -1) * Number(e.amount), 0);
  const shortcuts: [string, string][] = [
    ["สัปดาห์", addDays(today(), -6)],
    ["เดือน", addDays(addMonths(today(), -1), 1)],
    ["3 เดือน", addDays(addMonths(today(), -3), 1)],
    ["ปี", addDays(addMonths(today(), -12), 1)],
  ];
  const setRange = (f: string, t: string) => {
    setRangeFrom(f);
    setRangeTo(t);
  };
  const base = location.origin + "/fonts/";
  // Everything that can be done to one entry; shown in the side panel.
  const entryActions = (e: any) => (
    <>
      {e.needs_signatures &&
        signer &&
        !e.signatures.some((s: any) => s.signer === signer) && (
          <Button
            variant="outlined"
            disabled={busy}
            onClick={() =>
              void act(
                () =>
                  store.api("/fin/entries/" + e.id + "/sign", {
                    method: "POST",
                  }),
                "ลงนามแล้ว",
              )
            }
          >
            ลงนาม
          </Button>
        )}
      {write && (
        <Button
          variant="outlined"
          onClick={() => {
            setOpen("");
            setAttachFor(e);
          }}
        >
          แนบไฟล์
        </Button>
      )}
      {abbot && (
        <Button
          variant="outlined"
          disabled={busy}
          onClick={async () => {
            const n = await promptDialog(
              e.status === "verified"
                ? "เหตุผลที่ยกเลิกการตรวจ (ถ้ามี)"
                : "หมายเหตุการตรวจ (ไม่ใส่ก็ได้) หลังตรวจเอกสารตัวจริงแล้ว",
            );
            if (n === null) return;
            void act(
              () =>
                store.api("/fin/entries/" + e.id + "/verify", {
                  method: "POST",
                  body: JSON.stringify({
                    status: e.status === "verified" ? "pending" : "verified",
                    note: n,
                  }),
                }),
              e.status === "verified" ? "ยกเลิกการตรวจแล้ว" : "บันทึกว่าตรวจแล้ว",
            );
          }}
        >
          {e.status === "verified" ? "ยกเลิกการตรวจ" : "ตรวจแล้ว"}
        </Button>
      )}
      {(abbot || (write && e.created_by === user.id)) && (
        <Button
          variant="outlined"
          onClick={() => {
            setOpen("");
            setNewOpen(false);
            setTab("รายการรับ-จ่าย");
            setEdit(e);
          }}
        >
          แก้ไข
        </Button>
      )}
      {isTreasurer(user) && (
        <Button
          variant="outlined"
          disabled={busy}
          onClick={() =>
            void act(
              () =>
                store.api("/fin/entries/" + e.id + "/treasurer-check", {
                  method: "POST",
                  body: JSON.stringify({ checked: !e.treasurer_by }),
                }),
              e.treasurer_by ? "ยกเลิกการตรวจของไวยาวัจกรแล้ว" : "ไวยาวัจกรตรวจแล้ว",
            )
          }
        >
          {e.treasurer_by ? "ยกเลิกตรวจ (ไวยาวัจกร)" : "ไวยาวัจกรตรวจแล้ว"}
        </Button>
      )}
      {e.receipt_kind === "voucher" && (
        <Button
          variant="outlined"
          onClick={() =>
            openPreview(
              voucherHtml(
                user.temple_name,
                base,
                {
                  no: e.receipt_no,
                  date: e.entry_date,
                  detail: e.detail,
                  amount: Number(e.amount),
                  category: e.category_name,
                  direction: e.direction,
                },
                user.temple_profile || {},
              ),
              "ใบสำคัญ " + e.receipt_no,
            )
          }
        >
          พิมพ์ใบสำคัญ
        </Button>
      )}
      {admin(user) && (
        <Button
          variant="outlined"
          color="error"
          disabled={busy}
          onClick={() =>
            void remove(
              "/fin/entries/" + e.id,
              "ลบรายการนี้?",
              `${e.detail} จำนวน ${baht(Number(e.amount))} บาท พร้อมไฟล์แนบและลายเซ็น (ประวัติการลบยังเก็บไว้)`,
              "ลบรายการแล้ว",
            )
          }
        >
          ลบ
        </Button>
      )}
    </>
  );
  const panelEntry = entries.find((x) => x.id === open);
  const firstEntry = entries.length
    ? entries.reduce((m: string, e: any) => (e.entry_date < m ? e.entry_date : m), entries[0].entry_date)
    : null;
  const due = reminders(new Date(), new Set<string>(d.reports_sent || []), firstEntry);
  const openLoanList = (d.loans || []).filter((l: any) => l.outstanding > 0);
  const statusChips = (e: any) => (
    <Stack direction="row" sx={{ gap: 0.5, flexWrap: "wrap" }}>
      <Chip
        size="small"
        color={e.status === "verified" ? "success" : "warning"}
        label={e.status === "verified" ? "เจ้าอาวาสตรวจแล้ว" : "รอเจ้าอาวาสตรวจ"}
      />
      <Chip
        size="small"
        variant="outlined"
        color={e.treasurer_by ? "success" : "default"}
        label={
          e.treasurer_by
            ? "ไวยาวัจกรตรวจแล้ว (" + e.treasurer_name + ")"
            : "ไวยาวัจกรยังไม่ตรวจ"
        }
      />
      {e.needs_signatures && (
        <Chip
          size="small"
          variant="outlined"
          color={e.sig_count >= 2 ? "success" : "warning"}
          label={`ลงนาม ${e.sig_count}/2 คน`}
        />
      )}
    </Stack>
  );
  const entryNotes = (e: any) => (
    <>
      {e.edited && (
        <Typography variant="caption" color="warning.main" sx={{ display: "block" }}>
          เจ้าอาวาสแก้ไขเมื่อ {e.last_edit_at && be(String(e.last_edit_at).slice(0, 10))}:{" "}
          {e.last_edit_note}
        </Typography>
      )}
      {e.verify_note && (
        <Typography variant="caption" color="warning.main" sx={{ display: "block" }}>
          หมายเหตุจากเจ้าอาวาส: {e.verify_note}
        </Typography>
      )}
      {e.files.map((f: any) => (
        <Typography variant="caption" key={f.id} sx={{ display: "block" }}>
          <Link href={"/api/files/" + f.id} target="_blank" rel="noreferrer">
            ไฟล์แนบ: {f.name}
          </Link>
        </Typography>
      ))}
    </>
  );
  const sectionTitle = (text: string) => (
    <Typography variant="h6" component="h3" gutterBottom>
      {text}
    </Typography>
  );
  const levelSeverity = { overdue: "error", soon: "warning", upcoming: "info" } as const;
  return (
    <Stack spacing={2}>
      <Tabs
        value={tab}
        onChange={(_, v) => setTab(v)}
        variant="scrollable"
        scrollButtons="auto"
        allowScrollButtonsMobile
        sx={{ borderBottom: 1, borderColor: "divider" }}
      >
        {tabs
          .filter((t) => t !== "ตั้งค่าบัญชี" || admin(user))
          .map((t) => (
            <Tab key={t} value={t} label={t} />
          ))}
      </Tabs>
      {error && (
        <Alert severity="error" role="alert">
          {error}
        </Alert>
      )}
      {note && (
        <Alert severity="success" role="status">
          {note}
        </Alert>
      )}
      {tab === "ภาพรวม" && (
        <>
          {due.length > 0 && (
            <Paper variant="outlined" sx={{ p: 2 }} component="section" aria-label="กำหนดส่งรายงาน">
              {sectionTitle("กำหนดส่งรายงาน")}
              <Stack spacing={1}>
                {due.map((r) => {
                  const [k, v] = r.key.split(":");
                  const label =
                    k === "month"
                      ? `รายงานเงินคงเหลือสิ้นเดือน ${thaiMonths[Number(v.slice(5)) - 1]} ${Number(v.slice(0, 4)) + 543}`
                      : `สรุปบัญชีรายรับ-รายจ่ายประจำปี ${Number(v) + 543}`;
                  return (
                    <Alert
                      key={r.key}
                      severity={levelSeverity[r.level]}
                      icon={<EventIcon />}
                      action={
                        <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", justifyContent: "flex-end" }}>
                          <Button
                            size="small"
                            variant="outlined"
                            color="inherit"
                            onClick={() => {
                              if (k === "year") setRange(`${v}-01-01`, `${v}-12-31`);
                              else {
                                const last = new Date(Number(v.slice(0, 4)), Number(v.slice(5)), 0).getDate();
                                setRange(`${v}-01`, `${v}-${String(last).padStart(2, "0")}`);
                              }
                              setTab("พิมพ์รายงาน");
                            }}
                          >
                            เปิดรายงาน
                          </Button>
                          {write && (
                            <Button
                              size="small"
                              variant="outlined"
                              color="inherit"
                              disabled={busy}
                              onClick={() =>
                                void act(
                                  () =>
                                    store.api("/fin/reports-sent", {
                                      method: "POST",
                                      body: JSON.stringify({ period: r.key }),
                                    }),
                                  "บันทึกว่าส่งแล้ว",
                                )
                              }
                            >
                              ส่งแล้ว
                            </Button>
                          )}
                        </Stack>
                      }
                      sx={{ alignItems: "center", flexWrap: "wrap", "& .MuiAlert-action": { ml: "auto" } }}
                    >
                      <AlertTitle sx={{ mb: 0 }}>{label}</AlertTitle>
                      กำหนดส่ง {be(r.due)} {" - "}
                      {r.daysLeft < 0
                        ? `เลยกำหนด ${-r.daysLeft} วัน`
                        : r.daysLeft === 0
                          ? "ครบกำหนดวันนี้"
                          : `อีก ${r.daysLeft} วัน`}
                    </Alert>
                  );
                })}
              </Stack>
            </Paper>
          )}
          {openLoanList.length > 0 && (
            <Paper variant="outlined" sx={{ p: 2 }} component="section">
              {sectionTitle("เงินยืมที่ยังไม่ได้คืน")}
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>วันที่ยืม</TableCell>
                      <TableCell>รายละเอียด</TableCell>
                      <TableCell align="right">ยอดยืม</TableCell>
                      <TableCell align="right">คืนแล้ว</TableCell>
                      <TableCell align="right">ค้างคืน</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {openLoanList.map((l: any) => (
                      <TableRow key={l.id}>
                        <TableCell sx={{ whiteSpace: "nowrap" }}>{be(l.entry_date)}</TableCell>
                        <TableCell>{l.detail}</TableCell>
                        <TableCell align="right">{baht(l.amount)}</TableCell>
                        <TableCell align="right">{baht(l.repaid)}</TableCell>
                        <TableCell align="right">{baht(l.outstanding)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Paper>
          )}
          {periodPicker}
          <Grid container spacing={2}>
            {[
              ["เงินสดคงเหลือทั้งหมด", baht(cash)],
              ["เงินในบัญชีธนาคารทั้งหมด", baht(bank)],
              [`รวมรับ (${month ? thaiMonths[month - 1] : "ทั้งปี"})`, baht(incomeTotal)],
              [`รวมจ่าย (${month ? thaiMonths[month - 1] : "ทั้งปี"})`, baht(expenseTotal)],
              ["รายการรอเจ้าอาวาสตรวจ", String(pendingCheck)],
              ["ถอนเงินที่ยังลงนามไม่ครบ 2 คน", String(pendingSign)],
            ].map(([label, value]) => (
              <Grid key={label} size={{ xs: 6, md: 4 }}>
                <Card variant="outlined" sx={{ height: "100%" }}>
                  <CardContent>
                    <Typography variant="body2" color="text.secondary">
                      {label}
                    </Typography>
                    <Typography variant="h5" component="strong" sx={{ display: "block", mt: 0.5, wordBreak: "break-word" }}>
                      {value}
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
          <Grid container spacing={2}>
            {(["in", "out"] as const).map((dd) => (
              <Grid key={dd} size={{ xs: 12, md: 6 }}>
                <Paper variant="outlined" sx={{ p: 2, height: "100%" }} component="section">
                  {sectionTitle(dd === "in" ? "รายรับแยกตามหมวดหมู่" : "รายจ่ายแยกตามหมวดหมู่")}
                  <Stack spacing={1.5}>
                    {byCategory(dd).map(([name, v]) => (
                      <Box key={name}>
                        <Stack direction="row" sx={{ gap: 1, justifyContent: "space-between" }}>
                          <Typography variant="body2">{name}</Typography>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {baht(v)}
                          </Typography>
                        </Stack>
                        <LinearProgress
                          variant="determinate"
                          color={dd === "in" ? "success" : "error"}
                          value={(v / Math.max(1, dd === "in" ? incomeTotal : expenseTotal)) * 100}
                          sx={{ height: 8, borderRadius: 4 }}
                        />
                      </Box>
                    ))}
                  </Stack>
                  {!byCategory(dd).length && <Typography>ยังไม่มีรายการ</Typography>}
                </Paper>
              </Grid>
            ))}
          </Grid>
          <Paper variant="outlined" sx={{ p: 2 }} component="section">
            {sectionTitle(`สรุปรายเดือน พ.ศ. ${year}`)}
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>เดือน</TableCell>
                    <TableCell align="right">รับ</TableCell>
                    <TableCell align="right">จ่าย</TableCell>
                    <TableCell align="right">คงเหลือสุทธิ</TableCell>
                    <TableCell sx={{ minWidth: 120 }}>แผนภูมิ</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {monthly.map(([m, a, b]) => (
                    <TableRow key={m}>
                      <TableCell>{m}</TableCell>
                      <TableCell align="right">{baht(a)}</TableCell>
                      <TableCell align="right">{baht(b)}</TableCell>
                      <TableCell align="right">{baht(a - b)}</TableCell>
                      <TableCell>
                        <LinearProgress
                          variant="determinate"
                          color="success"
                          value={(a / maxMonth) * 100}
                          sx={{ height: 6, borderRadius: 3, mb: 0.5 }}
                        />
                        <LinearProgress
                          variant="determinate"
                          color="error"
                          value={(b / maxMonth) * 100}
                          sx={{ height: 6, borderRadius: 3 }}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        </>
      )}
      {tab === "รายการรับ-จ่าย" && (
        edit ? (
          <EditDialog
            entry={edit}
            dateEditable={abbot}
            loans={d.loans}
            accounts={accounts}
            cats={cats}
            onClose={() => setEdit(null)}
            onSave={(body: any) =>
              act(async () => {
                await store.api("/fin/entries/" + edit.id, {
                  method: "PUT",
                  body: JSON.stringify(body),
                });
                setEdit(null);
              }, "แก้ไขรายการแล้ว ผู้บันทึกจะเห็นหมายเหตุที่เขียนไว้")
            }
          />
        ) : newOpen ? (
            <EntryFields
              title="บันทึกรายการใหม่"
              onClose={() => setNewOpen(false)}
              draftKey={"entry:" + user.id}
              loans={d.loans}
              accounts={accounts}
              cats={cats}
              withFile
              busy={busy}
              submitLabel="บันทึกรายการ"
              onSubmit={async (body: any, file: File | null) => {
                const ok = await act(async () => {
                  const r = await store.api("/fin/entries", {
                    method: "POST",
                    body: JSON.stringify(body),
                  });
                  if (file) {
                    const f = new FormData();
                    f.append("file", file);
                    await store.api("/fin/entries/" + r.id + "/files", {
                      method: "POST",
                      body: f,
                    });
                  }
                  setNote(
                    "บันทึกแล้ว เลขที่เอกสาร " +
                      r.receipt_no +
                      " (แก้ไขเองไม่ได้ ต้องให้เจ้าอาวาสแก้ไข)",
                  );
                });
                if (ok) setNewOpen(false);
                return ok;
              }}
            />
        ) : (
        <>
          {write && (
            <Stack direction="row" sx={{ justifyContent: "flex-end" }}>
              <Button variant="contained" startIcon={<AddIcon />} onClick={() => setNewOpen(true)}>
                บันทึกรายการใหม่
              </Button>
            </Stack>
          )}
          <Paper variant="outlined" sx={{ p: 2 }} component="section">
            {sectionTitle("รายการทั้งหมด")}
            <Stack spacing={2}>
              {periodPicker}
              <Stack direction={{ xs: "column", sm: "row" }} sx={{ gap: 2 }}>
                <TextField
                  select
                  size="small"
                  label="บัญชี"
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                  slotProps={{ ...nativeSel, htmlInput: { "aria-label": "บัญชี" }, inputLabel: { shrink: true } }}
                  sx={{ minWidth: 180 }}
                >
                  <option value="">ทุกบัญชี</option>
                  <option value="cash">เงินสดทั้งหมด</option>
                  <option value="bank">ธนาคารทั้งหมด</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </TextField>
                <TextField
                  select
                  size="small"
                  label="ประเภท"
                  value={dir}
                  onChange={(e) => setDir(e.target.value)}
                  slotProps={{ ...nativeSel, htmlInput: { "aria-label": "ประเภท" }, inputLabel: { shrink: true } }}
                  sx={{ minWidth: 180 }}
                >
                  <option value="">รับและจ่าย</option>
                  <option value="in">เฉพาะรายรับ</option>
                  <option value="out">เฉพาะรายจ่าย</option>
                </TextField>
              </Stack>
              {mobile ? (
                <Stack spacing={1.5}>
                  {visible.map((e) => (
                    <Card
                      key={e.id}
                      variant="outlined"
                      sx={e.edited ? { borderColor: "warning.main" } : undefined}
                    >
                      <CardContent>
                        <Stack direction="row" sx={{ gap: 1, justifyContent: "space-between" }}>
                          <Typography variant="body2" color="text.secondary">
                            {be(e.entry_date)} - {e.receipt_no}
                          </Typography>
                          <Typography
                           
                            color={e.direction === "in" ? "success.main" : "error.main"}
                            sx={{ fontWeight: 700, whiteSpace: "nowrap" }}
                          >
                            {e.direction === "in" ? "+" : "-"}
                            {baht(Number(e.amount))}
                          </Typography>
                        </Stack>
                        <Typography sx={{ wordBreak: "break-word", my: 0.5 }}>{e.detail}</Typography>
                        <Typography variant="body2" color="text.secondary" gutterBottom>
                          {e.category_name} / {e.account_name}
                        </Typography>
                        {entryNotes(e)}
                        <Box sx={{ mt: 1 }}>{statusChips(e)}</Box>
                      </CardContent>
                      <CardActions>
                        <Button size="small" variant="outlined" onClick={() => setOpen(e.id)}>
                          จัดการ
                        </Button>
                      </CardActions>
                    </Card>
                  ))}
                  {!visible.length && (
                    <Typography color="text.secondary" align="center">
                      ไม่มีรายการในช่วงที่เลือก
                    </Typography>
                  )}
                </Stack>
              ) : (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>วันที่</TableCell>
                        <TableCell>เลขที่เอกสาร</TableCell>
                        <TableCell>รายละเอียด</TableCell>
                        <TableCell>หมวดหมู่</TableCell>
                        <TableCell>บัญชี</TableCell>
                        <TableCell align="right">รับ</TableCell>
                        <TableCell align="right">จ่าย</TableCell>
                        <TableCell>สถานะ</TableCell>
                        <TableCell />
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {visible.map((e) => (
                        <TableRow
                          key={e.id}
                          hover
                          sx={e.edited ? { bgcolor: "warning.light", "& td": { bgcolor: "inherit" } } : undefined}
                        >
                          <TableCell sx={{ whiteSpace: "nowrap" }}>{be(e.entry_date)}</TableCell>
                          <TableCell>{e.receipt_no}</TableCell>
                          <TableCell sx={{ maxWidth: 320, wordBreak: "break-word" }}>
                            {e.detail}
                            {entryNotes(e)}
                          </TableCell>
                          <TableCell>{e.category_name}</TableCell>
                          <TableCell>{e.account_name}</TableCell>
                          <TableCell align="right">
                            {e.direction === "in" ? baht(Number(e.amount)) : ""}
                          </TableCell>
                          <TableCell align="right">
                            {e.direction === "out" ? baht(Number(e.amount)) : ""}
                          </TableCell>
                          <TableCell>{statusChips(e)}</TableCell>
                          <TableCell align="right">
                            <Button size="small" variant="outlined" onClick={() => setOpen(e.id)}>
                              จัดการ
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  {!visible.length && (
                    <Typography color="text.secondary" align="center" sx={{ py: 3 }}>
                      ไม่มีรายการในช่วงที่เลือก
                    </Typography>
                  )}
                </TableContainer>
              )}
            </Stack>
          </Paper>
        </>
        )
      )}
      {tab === "เงินคงเหลือและ Statement" && (statementOpen ? (
        <StatementForm accounts={accounts} busy={busy} act={act} userId={user.id} onClose={() => setStatementOpen(false)} />
      ) : (
        <>
          <Paper variant="outlined" sx={{ p: 2 }} component="section">
            {sectionTitle("เงินคงเหลือตอนนี้")}
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>บัญชี</TableCell>
                    <TableCell>ประเภท</TableCell>
                    <TableCell>เลขที่บัญชี</TableCell>
                    <TableCell align="right">คงเหลือ (บาท)</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {accounts.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell>{a.name}</TableCell>
                      <TableCell>{a.kind === "cash" ? "เงินสด" : "ธนาคาร " + a.bank_name}</TableCell>
                      <TableCell>{a.account_no}</TableCell>
                      <TableCell align="right">{baht(d.balances[a.id] || 0)}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow>
                    <TableCell colSpan={3} sx={{ fontWeight: 700 }}>
                      รวมเงินสด
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>
                      {baht(cash)}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell colSpan={3} sx={{ fontWeight: 700 }}>
                      รวมเงินในธนาคาร
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>
                      {baht(bank)}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
          <Paper variant="outlined" sx={{ p: 2 }} component="section">
            <Stack
              direction="row" sx={{ gap: 1, mb: 1, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
              <Typography variant="h6" component="h3">
                Statement ธนาคารรายเดือน
              </Typography>
              {write && (
                <Button variant="contained" startIcon={<AddIcon />} onClick={() => setStatementOpen(true)}>
                  เพิ่ม Statement
                </Button>
              )}
            </Stack>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>เดือน</TableCell>
                    <TableCell>บัญชี</TableCell>
                    <TableCell align="right">ยอดตาม Statement</TableCell>
                    <TableCell align="right">ยอดในระบบ</TableCell>
                    <TableCell>ผลเทียบ</TableCell>
                    <TableCell>ไฟล์</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {d.statements.map((s: any) => {
                    const acc = accounts.find((a) => a.id === s.account_id);
                    const [y, m] = s.month.split("-").map(Number);
                    const mine = acc ? balanceAt(acc, y + 543, m) : 0;
                    const same =
                      s.closing_balance !== null &&
                      Math.abs(Number(s.closing_balance) - mine) < 0.005;
                    return (
                      <TableRow key={s.id}>
                        <TableCell>
                          {thaiMonths[m - 1]} {y + 543}
                        </TableCell>
                        <TableCell>{acc?.name}</TableCell>
                        <TableCell align="right">
                          {s.closing_balance === null ? "-" : baht(Number(s.closing_balance))}
                        </TableCell>
                        <TableCell align="right">{baht(mine)}</TableCell>
                        <TableCell>
                          {s.closing_balance === null ? (
                            <Chip size="small" label="ไม่ได้ใส่ยอด" />
                          ) : same ? (
                            <Chip size="small" color="success" label="ตรงกัน" />
                          ) : (
                            <Chip size="small" color="error" label="ไม่ตรงกัน ต้องตรวจสอบ" />
                          )}
                        </TableCell>
                        <TableCell>
                          <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", alignItems: "center" }}>
                            <Link href={"/api/files/" + s.file_id} target="_blank" rel="noreferrer">
                              {s.file_name}
                            </Link>
                            {admin(user) && (
                              <Button
                                size="small"
                                variant="outlined"
                                color="error"
                                onClick={() =>
                                  void remove("/fin/statements/" + s.id, "ลบ Statement นี้?", s.file_name, "ลบ Statement แล้ว")
                                }
                              >
                                ลบ
                              </Button>
                            )}
                          </Stack>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              {!d.statements.length && (
                <Typography color="text.secondary" align="center" sx={{ py: 3 }}>
                  ยังไม่มี Statement
                </Typography>
              )}
            </TableContainer>
          </Paper>
        </>
      ))}
      {tab === "พิมพ์รายงาน" && (
        <Paper variant="outlined" sx={{ p: 2 }} component="section">
          {sectionTitle("พิมพ์รายงานส่งสำนักงานพระพุทธศาสนา")}
          <Stack spacing={2}>
            <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
              {shortcuts.map(([label, f]) => (
                <Chip
                  key={label}
                  label={label}
                  clickable
                  color={rangeFrom === f && rangeTo === today() ? "primary" : "default"}
                  variant={rangeFrom === f && rangeTo === today() ? "filled" : "outlined"}
                  onClick={() => setRange(f, today())}
                />
              ))}
            </Stack>
            <Stack direction={{ xs: "column", sm: "row" }} sx={{ gap: 2 }}>
              <TextField
                size="small"
                type="date"
                label="ตั้งแต่วันที่"
                value={rangeFrom}
                onChange={(e) => setRangeFrom(e.target.value)}
                error={!rangeOk}
                slotProps={{ inputLabel: { shrink: true } }}
              />
              <TextField
                size="small"
                type="date"
                label="ถึงวันที่"
                value={rangeTo}
                onChange={(e) => setRangeTo(e.target.value)}
                error={!rangeOk}
                helperText={!rangeOk ? "วันที่เริ่มต้นต้องไม่เกินวันที่สิ้นสุด" : undefined}
                slotProps={{ inputLabel: { shrink: true } }}
              />
            </Stack>
            <Stack direction={{ xs: "column", md: "row" }} sx={{ gap: 1.5 }}>
              <Button
                variant="contained"
                disabled={!rangeOk}
                startIcon={<PrintIcon />}
                onClick={() =>
                  openPreview(
                    incomeExpenseHtml(user.temple_name, base, yearSummary()),
                    "สรุปบัญชีรายรับ - รายจ่าย",
                  )
                }
              >
                ดูตัวอย่างและบันทึก PDF: สรุปรายรับ-รายจ่าย
              </Button>
              <Button
                variant="outlined"
                disabled={!rangeOk}
                startIcon={<PrintIcon />}
                onClick={() =>
                  openPreview(
                    balanceReportHtml(
                      user.temple_name,
                      base,
                      Number(rangeTo.slice(0, 4)) + 543,
                      Number(rangeTo.slice(5, 7)),
                      accounts.map((a) => ({
                        name: a.name,
                        kind: a.kind,
                        account_no: a.account_no,
                        balance: balanceTo(a, rangeTo),
                      })),
                      rangeTo,
                    ),
                  )
                }
              >
                ดูตัวอย่างและบันทึก PDF: เงินคงเหลือ ณ วันที่ {rangeTo ? thaiLong(rangeTo) : ""}
              </Button>
            </Stack>
          </Stack>
        </Paper>
      )}
      {tab === "ตั้งค่าบัญชี" && admin(user) && (
        <Setup d={d} act={act} busy={busy} remove={remove} />
      )}
      {attachFor && (
        <Modal narrow title={"แนบไฟล์หลักฐาน: " + attachFor.detail} onClose={() => setAttachFor(null)}>
          <FileDrop
            instant
            accept="application/pdf,image/jpeg,image/png,image/webp"
            label="ลากไฟล์หลักฐานมาวางที่นี่"
            onFiles={(l) => {
              const f = new FormData();
              f.append("file", l[0]);
              const id = attachFor.id;
              setAttachFor(null);
              void act(
                () =>
                  store.api("/fin/entries/" + id + "/files", {
                    method: "POST",
                    body: f,
                  }),
                "แนบไฟล์แล้ว",
              );
            }}
          />
          <Stack direction="row" sx={{ justifyContent: "flex-end" }}>
            <Button variant="outlined" onClick={() => setAttachFor(null)}>
              ยกเลิก
            </Button>
          </Stack>
        </Modal>
      )}
      <Drawer
        anchor="right"
        open={!!panelEntry}
        onClose={() => setOpen("")}
        slotProps={{ paper: { sx: { width: { xs: "100%", sm: 420 }, p: 2 } } }}
      >
        {panelEntry && (
          <Stack spacing={2}>
            <Stack direction="row" sx={{ gap: 1, alignItems: "flex-start", justifyContent: "space-between" }}>
              <Typography variant="h6" component="h2" sx={{ wordBreak: "break-word" }}>
                {panelEntry.detail}
              </Typography>
              <IconButton aria-label="ปิด" onClick={() => setOpen("")}>
                <CloseIcon />
              </IconButton>
            </Stack>
            <Box>
              <Typography>
                {be(panelEntry.entry_date)} - เลขที่ {panelEntry.receipt_no} -{" "}
                {panelEntry.direction === "in" ? "รับ" : "จ่าย"} {baht(Number(panelEntry.amount))} บาท
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {panelEntry.treasurer_by
                  ? "ไวยาวัจกรตรวจแล้ว (" + panelEntry.treasurer_name + ")"
                  : "ไวยาวัจกรยังไม่ตรวจ"}
                {" - "}
                {panelEntry.status === "verified" ? "เจ้าอาวาสตรวจแล้ว" : "รอเจ้าอาวาสตรวจ"}
                {panelEntry.needs_signatures && " - ลงนาม " + panelEntry.sig_count + "/2 คน"}
              </Typography>
            </Box>
            <Divider />
            <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 600 }}>
              การดำเนินการ
            </Typography>
            <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
              {entryActions(panelEntry)}
            </Stack>
            {panelEntry.files.length > 0 && (
              <>
                <Divider />
                <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 600 }}>
                  ไฟล์แนบ
                </Typography>
                <List disablePadding>
                  {panelEntry.files.map((f: any) => (
                    <ListItem
                      key={f.id}
                      disableGutters
                      divider
                      sx={{ flexWrap: "wrap", gap: 1, justifyContent: "space-between" }}
                    >
                      <Link
                        href={"/api/files/" + f.id}
                        target="_blank"
                        rel="noreferrer"
                        sx={{ wordBreak: "break-word", flex: "1 1 160px" }}
                      >
                        {f.name}
                      </Link>
                      {admin(user) && (
                        <Button
                          size="small"
                          variant="outlined"
                          color="error"
                          onClick={() =>
                            void remove("/fin/files/" + f.id, "ลบไฟล์แนบนี้?", f.name, "ลบไฟล์แล้ว")
                          }
                        >
                          ลบไฟล์
                        </Button>
                      )}
                    </ListItem>
                  ))}
                </List>
              </>
            )}
            <Divider />
            <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 600 }}>
              ประวัติ
            </Typography>
            <List disablePadding>
              {history.map((h) => (
                <ListItem key={h.id} disableGutters divider>
                  <ListItemText
                    primary={
                      <>
                        {({
                          create: "บันทึกรายการ",
                          edit: "แก้ไขรายการ",
                          verify: "ตรวจแล้ว",
                          unverify: "ยกเลิกการตรวจ",
                          sign: "ลงนาม",
                          attach: "แนบไฟล์",
                          detach: "ลบไฟล์แนบ",
                          treasurer_check: "ไวยาวัจกรตรวจแล้ว",
                          treasurer_uncheck: "ยกเลิกการตรวจของไวยาวัจกร",
                          delete: "ลบรายการ",
                        } as Record<string, string>)[h.action as string] || h.action}{" "}
                        {h.note}
                        {h.before_data && h.after_data && (
                          <>
                            {" "}
                            (จำนวนเงินเดิม {baht(Number(h.before_data.amount))} เป็น{" "}
                            {baht(Number(h.after_data.amount))})
                          </>
                        )}
                      </>
                    }
                    secondary={be(String(h.created_at).slice(0, 10)) + " " + h.name}
                  />
                </ListItem>
              ))}
            </List>
          </Stack>
        )}
      </Drawer>
    </Stack>
  );
}
const nativeSel = { select: { native: true }, inputLabel: { shrink: true } } as const;
function EntryFields({
  init,
  loans = [],
  accounts,
  cats,
  withNote,
  withFile,
  dateEditable = false,
  busy,
  submitLabel,
  onSubmit,
  title,
  onClose,
  draftKey = null,
}: any) {
  const dr = useDraft<any>(
    draftKey,
    init || {
      direction: "out",
      entry_date: today(),
      account_id: "",
      category_id: "",
      detail: "",
      amount: "",
      receipt_kind: "receipt",
      receipt_no: "",
      needs_signatures: false,
      loan_entry_id: null,
    },
  );
  const e = dr.value,
    setE = dr.setValue;
  const [note, setNote] = useState(""),
    [file, setFile] = useState<File | null>(null);
  const set = (k: string, v: any) => setE({ ...e, [k]: v });
  const acc = accounts.find((a: any) => a.id === e.account_id);
  const forced = acc?.kind === "bank" && e.direction === "out";
  const cat = cats.find((c: any) => c.id === e.category_id);
  const repay = cat?.kind === "repay";
  const openLoans = loans.filter(
    (l: any) => l.outstanding > 0 || l.id === e.loan_entry_id,
  );
  return (
    <InPage title={title} onBack={() => void dr.leave(onClose)}>
    {dr.restored && (
      <Alert
        severity="info"
        sx={{ mb: 2 }}
        action={
          <Button color="inherit" size="small" onClick={dr.discardRestored}>
            ทิ้งแบบร่าง
          </Button>
        }
      >
        กำลังใช้แบบร่างที่บันทึกไว้
      </Alert>
    )}
    <form style={{ display: "grid", gap: 16 }}
      onSubmit={(ev) => {
        ev.preventDefault();
        void Promise.resolve(
          onSubmit(
            {
              ...e,
              amount: Number(e.amount),
              needs_signatures: forced || e.needs_signatures,
              loan_entry_id: repay ? e.loan_entry_id : null,
              ...(withNote ? { note } : {}),
            },
            file,
          ),
        ).then((ok) => ok && dr.done());
      }}
    >
      <FormControl component="fieldset">
        <FormLabel component="legend">ประเภทรายการ</FormLabel>
        <RadioGroup
          row
          name="direction"
          value={e.direction}
          onChange={(x) => setE({ ...e, direction: x.target.value, category_id: "" })}
        >
          {["in", "out"].map((v) => (
            <FormControlLabel
              key={v}
              value={v}
              control={<Radio />}
              label={v === "in" ? "รายรับ" : "รายจ่าย"}
            />
          ))}
        </RadioGroup>
      </FormControl>
      <TextField
        label="วันที่"
        type="date"
        required
        disabled={!dateEditable}
        value={e.entry_date}
        onChange={(x) => set("entry_date", x.target.value)}
        slotProps={{ inputLabel: { shrink: true } }}
      />
      <TextField
        select
        label="บัญชี"
        required
        value={e.account_id}
        onChange={(x) => set("account_id", x.target.value)}
        slotProps={nativeSel}
      >
        <option value="">เลือกบัญชี</option>
        {accounts
          .filter((a: any) => a.active)
          .map((a: any) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
      </TextField>
      <TextField
        select
        label="หมวดหมู่"
        required
        value={e.category_id}
        onChange={(x) => set("category_id", x.target.value)}
        slotProps={nativeSel}
      >
        <option value="">เลือกหมวดหมู่</option>
        {cats
          .filter((c: any) => c.direction === e.direction && c.active)
          .map((c: any) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
      </TextField>
      {repay && (
        <TextField
          select
          label="ชำระคืนเงินยืมรายการ"
          required
          value={e.loan_entry_id || ""}
          onChange={(x) => set("loan_entry_id", x.target.value || null)}
          slotProps={nativeSel}
        >
          <option value="">เลือกรายการเงินยืม</option>
          {openLoans.map((l: any) => (
            <option key={l.id} value={l.id}>
              {be(l.entry_date)} {l.detail} (ค้าง {baht(l.outstanding)})
            </option>
          ))}
        </TextField>
      )}
      <TextField
        label="รายละเอียด"
        required
        value={e.detail}
        onChange={(x) => set("detail", x.target.value)}
        slotProps={{ htmlInput: { maxLength: 1000 } }}
      />
      <TextField
        label="จำนวนเงิน (บาท)"
        type="number"
        required
        value={e.amount}
        onChange={(x) => set("amount", x.target.value)}
        slotProps={{ htmlInput: { min: "0.01", step: "0.01" } }}
      />
      <TextField
        select
        label="เอกสาร"
        value={e.receipt_kind}
        onChange={(x) => set("receipt_kind", x.target.value)}
        slotProps={nativeSel}
      >
        {Object.entries(kinds).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </TextField>
      {e.receipt_kind !== "voucher" && (
        <TextField
          label="เลขที่เอกสาร"
          required
          value={e.receipt_no}
          onChange={(x) => set("receipt_no", x.target.value)}
        />
      )}
      {forced ? (
        <FormControlLabel control={<Checkbox checked disabled />} label="ต้องลงนาม 2 ใน 3 คน" />
      ) : (
        <FormControlLabel
          control={
            <Checkbox
              checked={e.needs_signatures}
              onChange={(x) => set("needs_signatures", x.target.checked)}
            />
          }
          label="รายการนี้ต้องมีลายเซ็น 2 ใน 3 คน"
        />
      )}
      {withFile && (
        <FileDrop
          label="ลากไฟล์หลักฐานมาวางที่นี่ (ใบเสร็จ ใบสำคัญรับเงิน ใบแจ้งหนี้)"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          onFiles={(l) => setFile(l[0] || null)}
        />
      )}
      {withNote && (
        <TextField
          label="หมายเหตุการแก้ไข (แก้แล้วต้องตรวจสอบใหม่ทั้งหมด)"
          required
          value={note}
          onChange={(x) => setNote(x.target.value)}
        />
      )}
      <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
        <Button type="button" variant="outlined" onClick={() => void dr.leave(onClose)}>
          ยกเลิก
        </Button>
        <Button type="submit" variant="contained" disabled={busy}>
          {submitLabel}
        </Button>
      </Stack>
    </form>
    </InPage>
  );
}
function StatementForm({ accounts, busy, act, userId, onClose }: any) {
  const dr = useDraft<any>("statement:" + userId, {
    account_id: accounts.find((a: any) => a.kind === "bank")?.id ?? "",
    month: "",
    closing_balance: "",
  });
  const v = dr.value;
  const set = (k: string, x: string) => dr.setValue({ ...v, [k]: x });
  return (
    <InPage title="เพิ่ม Statement ธนาคาร" onBack={() => void dr.leave(onClose)}>
      {dr.restored && (
        <Alert
          severity="info"
          sx={{ mb: 2 }}
          action={
            <Button color="inherit" size="small" onClick={dr.discardRestored}>
              ทิ้งแบบร่าง
            </Button>
          }
        >
          กำลังใช้แบบร่างที่บันทึกไว้
        </Alert>
      )}
      <form style={{ display: "grid", gap: 16 }}
        onSubmit={(ev) => {
          ev.preventDefault();
          const form = ev.currentTarget;
          void act(async () => {
            await store.api("/fin/statements", {
              method: "POST",
              body: new FormData(form),
            });
          }, "บันทึก Statement แล้ว").then((ok: boolean) => {
            if (ok) {
              dr.done();
              onClose();
            }
          });
        }}
      >
        <TextField
          select
          label="บัญชีธนาคาร"
          name="account_id"
          required
          value={v.account_id}
          onChange={(x) => set("account_id", x.target.value)}
          slotProps={nativeSel}
        >
          {accounts
            .filter((a: any) => a.kind === "bank")
            .map((a: any) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
        </TextField>
        <TextField
          label="เดือน"
          name="month"
          type="month"
          required
          value={v.month}
          onChange={(x) => set("month", x.target.value)}
          slotProps={{ inputLabel: { shrink: true } }}
        />
        <TextField
          label="ยอดคงเหลือสิ้นเดือนตาม Statement"
          name="closing_balance"
          type="number"
          value={v.closing_balance}
          onChange={(x) => set("closing_balance", x.target.value)}
          slotProps={{ htmlInput: { step: "0.01" } }}
        />
        <FileDrop
          name="file"
          required
          label="ลากไฟล์ Statement มาวางที่นี่"
          accept="application/pdf,image/jpeg,image/png,image/webp"
        />
        <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
          <Button type="button" variant="outlined" onClick={() => void dr.leave(onClose)}>
            ยกเลิก
          </Button>
          <Button type="submit" variant="contained" disabled={busy}>
            บันทึก Statement
          </Button>
        </Stack>
      </form>
    </InPage>
  );
}
function InPage({ title, onBack, children }: any) {
  return (
    <Paper variant="outlined" sx={{ p: 2 }} component="section">
      <Stack direction="row" sx={{ gap: 1, mb: 2, alignItems: "center" }}>
        <IconButton aria-label="ย้อนกลับ" onClick={onBack}>
          <ArrowBackIcon />
        </IconButton>
        <Typography variant="h6" component="h2">
          {title}
        </Typography>
      </Stack>
      {children}
    </Paper>
  );
}
function EditDialog({ entry, loans, accounts, cats, dateEditable, onClose, onSave }: any) {
  return (
    <>
      <EntryFields
        title="แก้ไขรายการ"
        onClose={onClose}
        init={{
          direction: entry.direction,
          entry_date: entry.entry_date,
          account_id: entry.account_id,
          category_id: entry.category_id,
          detail: entry.detail,
          amount: String(Number(entry.amount)),
          receipt_kind: entry.receipt_kind,
          receipt_no: entry.receipt_no,
          needs_signatures: entry.needs_signatures,
          loan_entry_id: entry.loan_entry_id || null,
        }}
        loans={loans}
        accounts={accounts}
        cats={cats}
        withNote
        dateEditable={dateEditable}
        submitLabel="บันทึกการแก้ไข"
        onSubmit={(body: any) => onSave(body)}
      />
    </>
  );
}
function Setup({ d, act, busy, remove }: any) {
  const [acct, setAcct] = useState<any>(null), // account row, "new", or null
    [catOpen, setCatOpen] = useState(false);
  const saveAccount = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    const isNew = acct === "new";
    void act(
      () =>
        store.api("/fin/accounts", {
          method: "POST",
          body: JSON.stringify({
            ...(isNew ? {} : { id: acct.id }),
            kind: isNew ? "bank" : acct.kind,
            name: f.get("name"),
            bank_name: f.get("bank_name") || "",
            account_no: f.get("account_no") || "",
            opening_balance: Number(f.get("opening_balance") || 0),
            ...(isNew ? {} : { active: f.get("active") === "on" }),
          }),
        }),
      isNew ? "เพิ่มบัญชีแล้ว" : "บันทึกแล้ว",
    ).then((ok: boolean) => ok && setAcct(null));
  };
  return (
    <Stack spacing={2}>
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack
          direction="row" sx={{ gap: 1, mb: 1, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
          <Typography variant="h6" component="h3">
            บัญชีเงินสดและบัญชีธนาคาร
          </Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAcct("new")}>
            เพิ่มบัญชีธนาคาร
          </Button>
        </Stack>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>ชื่อบัญชี</TableCell>
                <TableCell>ธนาคาร</TableCell>
                <TableCell>เลขที่บัญชี</TableCell>
                <TableCell align="right">ยอดยกมา</TableCell>
                <TableCell>สถานะ</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {d.accounts.map((a: any) => (
                <TableRow key={a.id}>
                  <TableCell>{a.name}</TableCell>
                  <TableCell>{a.bank_name || (a.kind === "cash" ? "เงินสด" : "")}</TableCell>
                  <TableCell>{a.account_no}</TableCell>
                  <TableCell align="right">{baht(Number(a.opening_balance))}</TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      color={a.active ? "success" : "default"}
                      label={a.active ? "ใช้งาน" : "ปิดใช้งาน"}
                    />
                  </TableCell>
                  <TableCell align="right">
                    <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
                      <Button size="small" variant="outlined" onClick={() => setAcct(a)}>
                        แก้ไข
                      </Button>
                      {a.kind === "bank" && (
                        <Button
                          size="small"
                          variant="outlined"
                          color="error"
                          disabled={busy}
                          onClick={() =>
                            void remove("/fin/accounts/" + a.id, "ลบบัญชีนี้?", a.name, "ลบบัญชีแล้ว")
                          }
                        >
                          ลบ
                        </Button>
                      )}
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
      {acct && (
        <Modal
          narrow
          title={acct === "new" ? "เพิ่มบัญชีธนาคาร" : "แก้ไขบัญชี: " + acct.name}
          onClose={() => setAcct(null)}
        >
          <form onSubmit={saveAccount}>
            <TextField
              label="ชื่อบัญชี"
              name="name"
              defaultValue={acct === "new" ? "" : acct.name}
              placeholder="เช่น บัญชีทำบุญ"
              required
              autoFocus
            />
            <TextField
              label="ธนาคาร"
              name="bank_name"
              defaultValue={acct === "new" ? "" : acct.bank_name}
            />
            <TextField
              label="เลขที่บัญชี"
              name="account_no"
              defaultValue={acct === "new" ? "" : acct.account_no}
            />
            <TextField
              label="ยอดยกมา (บาท)"
              name="opening_balance"
              type="number"
              defaultValue={acct === "new" ? "" : Number(acct.opening_balance)}
              placeholder="0"
              slotProps={{ htmlInput: { step: "0.01" }, inputLabel: { shrink: true } }}
            />
            {acct !== "new" && (
              <FormControlLabel
                control={<Checkbox name="active" defaultChecked={acct.active} />}
                label="ใช้งาน"
              />
            )}
            <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
              <Button type="button" variant="outlined" onClick={() => setAcct(null)}>
                ยกเลิก
              </Button>
              <Button type="submit" variant="contained" disabled={busy}>
                บันทึก
              </Button>
            </Stack>
          </form>
        </Modal>
      )}
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack
          direction="row" sx={{ gap: 1, mb: 1, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
          <Typography variant="h6" component="h3">
            หมวดหมู่รายรับและรายจ่าย
          </Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCatOpen(true)}>
            เพิ่มหมวดหมู่
          </Button>
        </Stack>
        <List disablePadding>
          {d.categories.map((c: any) => (
            <ListItem
              key={c.id}
              divider
              disableGutters
              sx={{ flexWrap: "wrap", gap: 1, justifyContent: "space-between" }}
            >
              <ListItemText
                sx={{ flex: "1 1 160px" }}
                primary={c.name}
                secondary={c.direction === "in" ? "รายรับ" : "รายจ่าย"}
              />
              <Stack direction="row" spacing={1}>
                <Button
                  size="small"
                  variant="outlined"
                  disabled={busy}
                  onClick={() =>
                    void act(
                      () =>
                        store.api("/fin/categories", {
                          method: "POST",
                          body: JSON.stringify({
                            id: c.id,
                            direction: c.direction,
                            name: c.name,
                            active: !c.active,
                          }),
                        }),
                      "บันทึกแล้ว",
                    )
                  }
                >
                  {c.active ? "ปิดใช้งาน" : "เปิดใช้งาน"}
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  color="error"
                  disabled={busy}
                  onClick={() =>
                    void remove("/fin/categories/" + c.id, "ลบหมวดหมู่นี้?", c.name, "ลบหมวดหมู่แล้ว")
                  }
                >
                  ลบ
                </Button>
              </Stack>
            </ListItem>
          ))}
        </List>
      </Paper>
      {catOpen && (
        <Modal narrow title="เพิ่มหมวดหมู่" onClose={() => setCatOpen(false)}>
          <form
            onSubmit={(ev) => {
              ev.preventDefault();
              const f = new FormData(ev.currentTarget);
              void act(
                () =>
                  store.api("/fin/categories", {
                    method: "POST",
                    body: JSON.stringify({
                      direction: f.get("direction"),
                      name: f.get("name"),
                    }),
                  }),
                "เพิ่มหมวดหมู่แล้ว",
              ).then((ok: boolean) => ok && setCatOpen(false));
            }}
          >
            <TextField select label="ประเภท" name="direction" defaultValue="in" slotProps={nativeSel}>
              <option value="in">รายรับ</option>
              <option value="out">รายจ่าย</option>
            </TextField>
            <TextField label="ชื่อหมวดหมู่" name="name" required autoFocus />
            <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
              <Button type="button" variant="outlined" onClick={() => setCatOpen(false)}>
                ยกเลิก
              </Button>
              <Button type="submit" variant="contained" disabled={busy}>
                เพิ่มหมวดหมู่
              </Button>
            </Stack>
          </form>
        </Modal>
      )}
    </Stack>
  );
}
