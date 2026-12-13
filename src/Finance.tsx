import Modal from "./Modal";
import { notify, promptDialog, confirmDialog } from "./dialog";
import { reminders } from "../shared/reminders";
import FileDrop from "./FileDrop";
import React, { useEffect, useMemo, useState } from "react";
import { admin, canWrite, isAbbot, signerLabels } from "../shared/model";
import * as store from "./store";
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
const today = () => new Date().toLocaleDateString("sv-SE");
const kinds: Record<string, string> = {
  receipt: "ใบเสร็จรับเงิน",
  invoice: "ใบแจ้งหนี้",
  voucher: "ใบสำคัญรับเงิน (ไม่มีใบเสร็จ)",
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
    [statementOpen, setStatementOpen] = useState(false);
  const write = canWrite(user, "finance"),
    abbot = isAbbot(user),
    signer = user.role === "abbot" ? "abbot" : user.signer;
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
      <p className="warning" role="alert">
        {error}
      </p>
    ) : (
      <p>กำลังโหลดข้อมูลบัญชี...</p>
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
    <div className="filters">
      <label>
        ปี พ.ศ.
        <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {year_list.map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
      </label>
      <label>
        เดือน
        <select
          value={month}
          onChange={(e) => setMonth(Number(e.target.value))}
        >
          <option value={0}>ทั้งปี</option>
          {thaiMonths.map((m, i) => (
            <option key={m} value={i + 1}>
              {m}
            </option>
          ))}
        </select>
      </label>
    </div>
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
  const yearSummary = (): YearSummary => {
    const carryDate = `${year - 543}-01-01`;
    const carry =
      accounts.reduce((s, a) => s + Number(a.opening_balance), 0) +
      entries
        .filter((e) => e.entry_date < carryDate && counted(e))
        .reduce((s, e) => s + (e.direction === "in" ? 1 : -1) * Number(e.amount), 0);
    const rows = (direction: string) => {
      const out: { month: string; day: string; label: string; amount: number }[] = [];
      for (let m = 1; m <= 12; m++) {
        const map = new Map<string, number>();
        for (const e of inYear.filter(
          (x) =>
            counted(x) &&
            x.direction === direction &&
            Number(x.entry_date.slice(5, 7)) === m,
        ))
          map.set(e.category_name, (map.get(e.category_name) || 0) + Number(e.amount));
        for (const [label, amount] of map)
          out.push({
            month: `${thaiMonths[m - 1]}-${String(year % 100)}`,
            day: String(new Date(year - 543, m, 0).getDate()),
            label,
            amount,
          });
      }
      return out;
    };
    return {
      year,
      carry,
      firstMonth: `${thaiMonths[0]}-${String(year % 100)}`,
      receipts: rows("in"),
      payments: rows("out"),
    };
  };
  const base = location.origin + "/fonts/";
  const firstEntry = entries.length
    ? entries.reduce((m: string, e: any) => (e.entry_date < m ? e.entry_date : m), entries[0].entry_date)
    : null;
  const due = reminders(new Date(), new Set<string>(d.reports_sent || []), firstEntry);
  const openLoanList = (d.loans || []).filter((l: any) => l.outstanding > 0);
  return (
    <>
      <div className="tabs" role="tablist">
        {tabs
          .filter((t) => t !== "ตั้งค่าบัญชี" || admin(user))
          .map((t) => (
            <button
              key={t}
              role="tab"
              className={tab === t ? "active" : ""}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
      </div>
      {error && (
        <p className="warning" role="alert">
          {error}
        </p>
      )}
      {note && <p role="status">{note}</p>}
      {tab === "ภาพรวม" && (
        <>
          {due.length > 0 && (
            <section className="panel reminders" aria-label="กำหนดส่งรายงาน">
              <h3>กำหนดส่งรายงาน</h3>
              {due.map((r) => {
                const [k, v] = r.key.split(":");
                const label =
                  k === "month"
                    ? `รายงานเงินคงเหลือสิ้นเดือน ${thaiMonths[Number(v.slice(5)) - 1]} ${Number(v.slice(0, 4)) + 543}`
                    : `สรุปบัญชีรายรับ-รายจ่ายประจำปี ${Number(v) + 543}`;
                return (
                  <div className={"reminder " + r.level} key={r.key}>
                    <span>
                      <strong>{label}</strong>
                      <small>
                        กำหนดส่ง {be(r.due)} {" - "}
                        {r.daysLeft < 0
                          ? `เลยกำหนด ${-r.daysLeft} วัน`
                          : r.daysLeft === 0
                            ? "ครบกำหนดวันนี้"
                            : `อีก ${r.daysLeft} วัน`}
                      </small>
                    </span>
                    <button
                      onClick={() => {
                        if (k === "year") setYear(Number(v) + 543);
                        else {
                          setYear(Number(v.slice(0, 4)) + 543);
                          setMonth(Number(v.slice(5)));
                        }
                        setTab("พิมพ์รายงาน");
                      }}
                    >
                      เปิดรายงาน
                    </button>
                    {write && (
                      <button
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
                      </button>
                    )}
                  </div>
                );
              })}
            </section>
          )}
          {openLoanList.length > 0 && (
            <section className="panel">
              <h3>เงินยืมที่ยังไม่ได้คืน</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>วันที่ยืม</th>
                      <th>รายละเอียด</th>
                      <th>ยอดยืม</th>
                      <th>คืนแล้ว</th>
                      <th>ค้างคืน</th>
                    </tr>
                  </thead>
                  <tbody>
                    {openLoanList.map((l: any) => (
                      <tr key={l.id}>
                        <td>{be(l.entry_date)}</td>
                        <td>{l.detail}</td>
                        <td className="num">{baht(l.amount)}</td>
                        <td className="num">{baht(l.repaid)}</td>
                        <td className="num">{baht(l.outstanding)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          {periodPicker}
          <div className="stats">
            <article>
              <span>เงินสดคงเหลือทั้งหมด</span>
              <strong>{baht(cash)}</strong>
            </article>
            <article>
              <span>เงินในบัญชีธนาคารทั้งหมด</span>
              <strong>{baht(bank)}</strong>
            </article>
            <article>
              <span>รวมรับ ({month ? thaiMonths[month - 1] : "ทั้งปี"})</span>
              <strong>{baht(incomeTotal)}</strong>
            </article>
            <article>
              <span>รวมจ่าย ({month ? thaiMonths[month - 1] : "ทั้งปี"})</span>
              <strong>{baht(expenseTotal)}</strong>
            </article>
            <article>
              <span>รายการรอเจ้าอาวาสตรวจ</span>
              <strong>{pendingCheck}</strong>
            </article>
            <article>
              <span>ถอนเงินที่ยังลงนามไม่ครบ 2 คน</span>
              <strong>{pendingSign}</strong>
            </article>
          </div>
          <div className="two-col">
            {(["in", "out"] as const).map((dd) => (
              <section className="panel" key={dd}>
                <h3>{dd === "in" ? "รายรับแยกตามหมวดหมู่" : "รายจ่ายแยกตามหมวดหมู่"}</h3>
                {byCategory(dd).map(([name, v]) => (
                  <div className="bar-row" key={name}>
                    <span>{name}</span>
                    <strong>{baht(v)}</strong>
                    <div>
                      <i
                        style={{
                          width: `${(v / Math.max(1, dd === "in" ? incomeTotal : expenseTotal)) * 100}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
                {!byCategory(dd).length && <p>ยังไม่มีรายการ</p>}
              </section>
            ))}
          </div>
          <section className="panel">
            <h3>สรุปรายเดือน พ.ศ. {year}</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>เดือน</th>
                    <th>รับ</th>
                    <th>จ่าย</th>
                    <th>คงเหลือสุทธิ</th>
                    <th>แผนภูมิ</th>
                  </tr>
                </thead>
                <tbody>
                  {monthly.map(([m, a, b]) => (
                    <tr key={m}>
                      <td>{m}</td>
                      <td>{baht(a)}</td>
                      <td>{baht(b)}</td>
                      <td>{baht(a - b)}</td>
                      <td>
                        <div className="twin">
                          <i style={{ width: `${(a / maxMonth) * 100}%` }} />
                          <i
                            className="out"
                            style={{ width: `${(b / maxMonth) * 100}%` }}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            
          </section>
        </>
      )}
      {tab === "รายการรับ-จ่าย" && (
        <>
          {write && (
            <EntryForm
              loans={d.loans}
              accounts={accounts}
              cats={cats}
              busy={busy}
              onSave={(body: any, file: File | null) =>
                act(async () => {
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
                })
              }
            />
          )}
          <section className="panel">
            <h3>รายการทั้งหมด</h3>
            {periodPicker}
            <div className="filters">
              <select
                aria-label="บัญชี"
                value={account}
                onChange={(e) => setAccount(e.target.value)}
              >
                <option value="">ทุกบัญชี</option>
                <option value="cash">เงินสดทั้งหมด</option>
                <option value="bank">ธนาคารทั้งหมด</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="ประเภท"
                value={dir}
                onChange={(e) => setDir(e.target.value)}
              >
                <option value="">รับและจ่าย</option>
                <option value="in">เฉพาะรายรับ</option>
                <option value="out">เฉพาะรายจ่าย</option>
              </select>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>วันที่</th>
                    <th>เลขที่เอกสาร</th>
                    <th>รายละเอียด</th>
                    <th>หมวดหมู่</th>
                    <th>บัญชี</th>
                    <th>รับ</th>
                    <th>จ่าย</th>
                    <th>สถานะ</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {visible.map((e) => (
                    <React.Fragment key={e.id}>
                      <tr className={e.edited ? "edited" : ""}>
                        <td>{be(e.entry_date)}</td>
                        <td>{e.receipt_no}</td>
                        <td>
                          {e.detail}
                          {e.edited && (
                            <small className="note">
                              เจ้าอาวาสแก้ไขเมื่อ {e.last_edit_at && be(String(e.last_edit_at).slice(0, 10))}:{" "}
                              {e.last_edit_note}
                            </small>
                          )}
                          {e.verify_note && (
                            <small className="note">หมายเหตุจากเจ้าอาวาส: {e.verify_note}</small>
                          )}
                          {e.files.map((f: any) => (
                            <small key={f.id}>
                              <a href={"/api/files/" + f.id} target="_blank" rel="noreferrer">
                                ไฟล์แนบ: {f.name}
                              </a>
                              {admin(user) && (
                                <button
                                  className="danger"
                                  onClick={() =>
                                    void remove("/fin/files/" + f.id, "ลบไฟล์แนบนี้?", f.name, "ลบไฟล์แล้ว")
                                  }
                                >
                                  ลบไฟล์
                                </button>
                              )}
                            </small>
                          ))}
                        </td>
                        <td>{e.category_name}</td>
                        <td>{e.account_name}</td>
                        <td className="num">
                          {e.direction === "in" ? baht(Number(e.amount)) : ""}
                        </td>
                        <td className="num">
                          {e.direction === "out" ? baht(Number(e.amount)) : ""}
                        </td>
                        <td>
                          {e.status === "verified"
                            ? "เจ้าอาวาสตรวจแล้ว"
                            : "รอเจ้าอาวาสตรวจ"}
                          <small>
                            {e.treasurer_by
                              ? "ไวยาวัจกรตรวจแล้ว (" + e.treasurer_name + ")"
                              : "ไวยาวัจกรยังไม่ตรวจ"}
                          </small>
                          {e.needs_signatures && (
                            <small>
                              ลงนาม {e.sig_count}/2 คน
                              {e.sig_count < 2 && ""}
                            </small>
                          )}
                        </td>
                        <td className="row-actions">
                          {e.needs_signatures &&
                            signer &&
                            !e.signatures.some((s: any) => s.signer === signer) && (
                              <button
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
                              </button>
                            )}
                          {write && (
                            <button onClick={() => setAttachFor(e)}>แนบไฟล์</button>
                          )}
                          {abbot && (
                            <>
                              <button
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
                                          status:
                                            e.status === "verified"
                                              ? "pending"
                                              : "verified",
                                          note: n,
                                        }),
                                      }),
                                    e.status === "verified"
                                      ? "ยกเลิกการตรวจแล้ว"
                                      : "บันทึกว่าตรวจแล้ว",
                                  );
                                }}
                              >
                                {e.status === "verified" ? "ยกเลิกการตรวจ" : "ตรวจแล้ว"}
                              </button>
                            </>
                          )}
                          {(abbot || (write && e.created_by === user.id)) && (
                            <button onClick={() => setEdit(e)}>แก้ไข</button>
                          )}
                          {(user.signer === "treasurer" || admin(user)) && (
                            <button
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
                            </button>
                          )}
                          {e.receipt_kind === "voucher" && (
                            <button
                              onClick={() =>
                                openPreview(
                                  voucherHtml(user.temple_name, base, {
                                    no: e.receipt_no,
                                    date: e.entry_date,
                                    detail: e.detail,
                                    amount: Number(e.amount),
                                    category: e.category_name,
                                    direction: e.direction,
                                  }, user.temple_profile || {}),
                                  "ใบสำคัญ " + e.receipt_no,
                                )
                              }
                            >
                              พิมพ์ใบสำคัญ
                            </button>
                          )}
                          {admin(user) && (
                            <button
                              className="danger"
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
                            </button>
                          )}
                          <button
                            onClick={async () => {
                              if (open === e.id) return setOpen("");
                              try {
                                setHistory(
                                  await store.api("/fin/entries/" + e.id + "/history"),
                                );
                                setOpen(e.id);
                              } catch (er: any) {
                                setError(er.message);
                              }
                            }}
                          >
                            ประวัติ
                          </button>
                        </td>
                      </tr>
                      {open === e.id && (
                        <tr>
                          <td colSpan={9}>
                            {history.map((h) => (
                              <p key={h.id}>
                                {be(String(h.created_at).slice(0, 10))} {h.name}:{" "}
                                {{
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
                                }[h.action as string] || h.action}{" "}
                                {h.note}
                                {h.before_data && h.after_data && (
                                  <small>
                                    {" "}
                                    (จำนวนเงินเดิม {baht(Number(h.before_data.amount))} เป็น{" "}
                                    {baht(Number(h.after_data.amount))})
                                  </small>
                                )}
                              </p>
                            ))}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
              {!visible.length && <p className="empty">ไม่มีรายการในช่วงที่เลือก</p>}
            </div>
          </section>
        </>
      )}
      {tab === "เงินคงเหลือและ Statement" && (
        <>
          <section className="panel">
            <h3>เงินคงเหลือตอนนี้</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>บัญชี</th>
                    <th>ประเภท</th>
                    <th>เลขที่บัญชี</th>
                    <th>คงเหลือ (บาท)</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((a) => (
                    <tr key={a.id}>
                      <td>{a.name}</td>
                      <td>{a.kind === "cash" ? "เงินสด" : "ธนาคาร " + a.bank_name}</td>
                      <td>{a.account_no}</td>
                      <td className="num">{baht(d.balances[a.id] || 0)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td colSpan={3}>รวมเงินสด</td>
                    <td className="num">{baht(cash)}</td>
                  </tr>
                  <tr>
                    <td colSpan={3}>รวมเงินในธนาคาร</td>
                    <td className="num">{baht(bank)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
          <section className="panel">
            <h3>Statement ธนาคารรายเดือน</h3>
            
            {write && (
              <div className="form-actions">
                <button className="primary" onClick={() => setStatementOpen(true)}>
                  เพิ่ม Statement
                </button>
              </div>
            )}
            {statementOpen && (
              <Modal title="เพิ่ม Statement ธนาคาร" onClose={() => setStatementOpen(false)}>
                <form
                  className="form-grid"
                  onSubmit={(ev) => {
                    ev.preventDefault();
                    const form = ev.currentTarget;
                    void act(async () => {
                      await store.api("/fin/statements", {
                        method: "POST",
                        body: new FormData(form),
                      });
                    }, "บันทึก Statement แล้ว").then((ok) => ok && setStatementOpen(false));
                  }}
                >
                  <label>
                    บัญชีธนาคาร
                    <select name="account_id" required>
                      {accounts
                        .filter((a) => a.kind === "bank")
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    เดือน
                    <input name="month" type="month" required />
                  </label>
                  <label>
                    ยอดคงเหลือสิ้นเดือนตาม Statement
                    <input name="closing_balance" type="number" step="0.01" />
                  </label>
                  <FileDrop
                    name="file"
                    required
                    label="ลากไฟล์ Statement มาวางที่นี่"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                  />
                  <div className="form-actions" style={{ gridColumn: "1 / -1" }}>
                    <button type="button" onClick={() => setStatementOpen(false)}>
                      ยกเลิก
                    </button>
                    <button className="primary" disabled={busy}>
                      บันทึก Statement
                    </button>
                  </div>
                </form>
              </Modal>
            )}
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>เดือน</th>
                    <th>บัญชี</th>
                    <th>ยอดตาม Statement</th>
                    <th>ยอดในระบบ</th>
                    <th>ผลเทียบ</th>
                    <th>ไฟล์</th>
                  </tr>
                </thead>
                <tbody>
                  {d.statements.map((s: any) => {
                    const acc = accounts.find((a) => a.id === s.account_id);
                    const [y, m] = s.month.split("-").map(Number);
                    const mine = acc ? balanceAt(acc, y + 543, m) : 0;
                    const same =
                      s.closing_balance !== null &&
                      Math.abs(Number(s.closing_balance) - mine) < 0.005;
                    return (
                      <tr key={s.id}>
                        <td>
                          {thaiMonths[m - 1]} {y + 543}
                        </td>
                        <td>{acc?.name}</td>
                        <td className="num">
                          {s.closing_balance === null ? "-" : baht(Number(s.closing_balance))}
                        </td>
                        <td className="num">{baht(mine)}</td>
                        <td>
                          {s.closing_balance === null
                            ? "ไม่ได้ใส่ยอด"
                            : same
                              ? "ตรงกัน"
                              : "ไม่ตรงกัน ต้องตรวจสอบ"}
                        </td>
                        <td>
                          <a href={"/api/files/" + s.file_id} target="_blank" rel="noreferrer">
                            {s.file_name}
                          </a>
                          {admin(user) && (
                            <button
                              className="danger"
                              onClick={() =>
                                void remove("/fin/statements/" + s.id, "ลบ Statement นี้?", s.file_name, "ลบ Statement แล้ว")
                              }
                            >
                              ลบ
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!d.statements.length && <p className="empty">ยังไม่มี Statement</p>}
            </div>
          </section>
        </>
      )}
      {tab === "พิมพ์รายงาน" && (
        <section className="panel">
          <h3>พิมพ์รายงานส่งสำนักงานพระพุทธศาสนา</h3>
          
          {periodPicker}
          <div className="form-actions">
            <button
              className="primary"
              onClick={() =>
                openPreview(
                  incomeExpenseHtml(user.temple_name, base, yearSummary()),
                  "สรุปบัญชีรายรับ - รายจ่าย",
                )
              }
            >
              ดูตัวอย่างและบันทึก PDF: สรุปรายรับ-รายจ่าย ปี {year}
            </button>
            <button
              onClick={() =>
                openPreview(
                  balanceReportHtml(
                    user.temple_name,
                    base,
                    year,
                    month || 12,
                    accounts.map((a) => ({
                      name: a.name,
                      kind: a.kind,
                      account_no: a.account_no,
                      balance: balanceAt(a, year, month || 12),
                    })),
                  ),
                )
              }
            >
              ดูตัวอย่างและบันทึก PDF: เงินคงเหลือสิ้นเดือน {thaiMonths[(month || 12) - 1]} {year}
            </button>
          </div>
          
        </section>
      )}
      {tab === "ตั้งค่าบัญชี" && admin(user) && (
        <Setup d={d} act={act} busy={busy} remove={remove} />
      )}
      {attachFor && (
        <div className="overlay" onClick={() => setAttachFor(null)}>
          <section className="modal narrow" onClick={(e) => e.stopPropagation()}>
            <h2>แนบไฟล์หลักฐาน: {attachFor.detail}</h2>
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
            <div className="form-actions">
              <button onClick={() => setAttachFor(null)}>ยกเลิก</button>
            </div>
          </section>
        </div>
      )}
      {edit && (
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
      )}
      
    </>
  );
}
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
}: any) {
  const [e, setE] = useState<any>(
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
    <form
      className="form-grid"
      onSubmit={(ev) => {
        ev.preventDefault();
        onSubmit(
          {
            ...e,
            amount: Number(e.amount),
            needs_signatures: forced || e.needs_signatures,
            loan_entry_id: repay ? e.loan_entry_id : null,
            ...(withNote ? { note } : {}),
          },
          file,
        );
      }}
    >
      <fieldset>
        <legend>ประเภทรายการ</legend>
        {["in", "out"].map((v) => (
          <label className="check" key={v}>
            <input
              type="radio"
              name="direction"
              checked={e.direction === v}
              onChange={() => setE({ ...e, direction: v, category_id: "" })}
            />
            {v === "in" ? "รายรับ" : "รายจ่าย"}
          </label>
        ))}
      </fieldset>
      {dateEditable ? (
        <label>
          วันที่
          <input
            type="date"
            required
            value={e.entry_date}
            onChange={(x) => set("entry_date", x.target.value)}
          />
        </label>
      ) : (
        <p className="hint">
          วันที่ของรายการ: {be(e.entry_date)} (ระบบใส่ให้อัตโนมัติตามวันที่บันทึก)
        </p>
      )}
      <label>
        บัญชี
        <select
          required
          value={e.account_id}
          onChange={(x) => set("account_id", x.target.value)}
        >
          <option value="">เลือกบัญชี</option>
          {accounts
            .filter((a: any) => a.active)
            .map((a: any) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
        </select>
      </label>
      <label>
        หมวดหมู่
        <select
          required
          value={e.category_id}
          onChange={(x) => set("category_id", x.target.value)}
        >
          <option value="">เลือกหมวดหมู่</option>
          {cats
            .filter((c: any) => c.direction === e.direction && c.active)
            .map((c: any) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </select>
      </label>
      {repay && (
        <label>
          ชำระคืนเงินยืมรายการ
          <select
            required
            value={e.loan_entry_id || ""}
            onChange={(x) => set("loan_entry_id", x.target.value || null)}
          >
            <option value="">เลือกรายการเงินยืม</option>
            {openLoans.map((l: any) => (
              <option key={l.id} value={l.id}>
                {be(l.entry_date)} {l.detail} (ค้าง {baht(l.outstanding)})
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        รายละเอียด
        <input
          required
          maxLength={1000}
          value={e.detail}
          onChange={(x) => set("detail", x.target.value)}
        />
      </label>
      <label>
        จำนวนเงิน (บาท)
        <input
          type="number"
          required
          min="0.01"
          step="0.01"
          value={e.amount}
          onChange={(x) => set("amount", x.target.value)}
        />
      </label>
      <label>
        เอกสาร
        <select
          value={e.receipt_kind}
          onChange={(x) => set("receipt_kind", x.target.value)}
        >
          {Object.entries(kinds).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      {e.receipt_kind !== "voucher" && (
        <label>
          เลขที่เอกสาร
          <input
            required
            value={e.receipt_no}
            onChange={(x) => set("receipt_no", x.target.value)}
          />
        </label>
      )}
      {forced ? (
        <label className="check"><input type="checkbox" checked disabled />ต้องลงนาม 2 ใน 3 คน</label>
      ) : (
        <label className="check">
          <input
            type="checkbox"
            checked={e.needs_signatures}
            onChange={(x) => set("needs_signatures", x.target.checked)}
          />
          รายการนี้ต้องมีลายเซ็น 2 ใน 3 คน
        </label>
      )}
      {withFile && (
        <FileDrop
          label="ลากไฟล์หลักฐานมาวางที่นี่ (ใบเสร็จ ใบสำคัญรับเงิน ใบแจ้งหนี้)"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          onFiles={(l) => setFile(l[0] || null)}
        />
      )}
      {withNote && (
        <label>
          หมายเหตุการแก้ไข (แก้แล้วต้องตรวจสอบใหม่ทั้งหมด)
          <input required value={note} onChange={(x) => setNote(x.target.value)} />
        </label>
      )}
      <div className="form-actions">
        <button className="primary" disabled={busy}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
function EntryForm({ accounts, cats, loans, busy, onSave }: any) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="form-actions">
        <button className="primary" onClick={() => setOpen(true)}>
          บันทึกรายการใหม่
        </button>
      </div>
      {open && (
        <Modal title="บันทึกรายการใหม่" onClose={() => setOpen(false)}>
          <EntryFields
            loans={loans}
            accounts={accounts}
            cats={cats}
            withFile
            busy={busy}
            submitLabel="บันทึกรายการ"
            onSubmit={async (body: any, file: File | null) => {
              if (await onSave(body, file)) setOpen(false);
            }}
          />
        </Modal>
      )}
    </>
  );
}
function EditDialog({ entry, loans, accounts, cats, dateEditable, onClose, onSave }: any) {
  return (
    <div className="overlay">
      <section className="modal">
        <h2>แก้ไขรายการ</h2>
        <EntryFields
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
        <button onClick={onClose}>ยกเลิก</button>
      </section>
    </div>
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
    <>
      <section className="panel">
        <div className="section-heading">
          <h3>บัญชีเงินสดและบัญชีธนาคาร</h3>
          <button className="primary" onClick={() => setAcct("new")}>
            เพิ่มบัญชีธนาคาร
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ชื่อบัญชี</th>
                <th>ธนาคาร</th>
                <th>เลขที่บัญชี</th>
                <th>ยอดยกมา</th>
                <th>สถานะ</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {d.accounts.map((a: any) => (
                <tr key={a.id}>
                  <td>{a.name}</td>
                  <td>{a.bank_name || (a.kind === "cash" ? "เงินสด" : "")}</td>
                  <td>{a.account_no}</td>
                  <td className="num">{baht(Number(a.opening_balance))}</td>
                  <td>
                    <span className={"badge " + (a.active ? "active" : "")}>
                      {a.active ? "ใช้งาน" : "ปิดใช้งาน"}
                    </span>
                  </td>
                  <td className="row-actions">
                    <button onClick={() => setAcct(a)}>แก้ไข</button>
                    {a.kind === "bank" && (
                      <button
                        className="danger"
                        disabled={busy}
                        onClick={() =>
                          void remove("/fin/accounts/" + a.id, "ลบบัญชีนี้?", a.name, "ลบบัญชีแล้ว")
                        }
                      >
                        ลบ
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {acct && (
        <Modal
          narrow
          title={acct === "new" ? "เพิ่มบัญชีธนาคาร" : "แก้ไขบัญชี: " + acct.name}
          onClose={() => setAcct(null)}
        >
          <form onSubmit={saveAccount}>
            <label>
              ชื่อบัญชี
              <input
                name="name"
                defaultValue={acct === "new" ? "" : acct.name}
                placeholder="เช่น บัญชีทำบุญ"
                required
                autoFocus
              />
            </label>
            <label>
              ธนาคาร
              <input name="bank_name" defaultValue={acct === "new" ? "" : acct.bank_name} />
            </label>
            <label>
              เลขที่บัญชี
              <input name="account_no" defaultValue={acct === "new" ? "" : acct.account_no} />
            </label>
            <label>
              ยอดยกมา (บาท)
              <input
                name="opening_balance"
                type="number"
                step="0.01"
                defaultValue={acct === "new" ? "" : Number(acct.opening_balance)}
                placeholder="0"
              />
            </label>
            {acct !== "new" && (
              <label className="check">
                <input name="active" type="checkbox" defaultChecked={acct.active} />
                ใช้งาน
              </label>
            )}
            <div className="form-actions">
              <button type="button" onClick={() => setAcct(null)}>
                ยกเลิก
              </button>
              <button className="primary" disabled={busy}>
                บันทึก
              </button>
            </div>
          </form>
        </Modal>
      )}
      <section className="panel">
        <div className="section-heading">
          <h3>หมวดหมู่รายรับและรายจ่าย</h3>
          <button className="primary" onClick={() => setCatOpen(true)}>
            เพิ่มหมวดหมู่
          </button>
        </div>
        {d.categories.map((c: any) => (
          <div className="location-row" key={c.id}>
            <span>
              {c.name}
              <small>{c.direction === "in" ? "รายรับ" : "รายจ่าย"}</small>
            </span>
            <span className="row-actions">
            <button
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
            </button>
            <button
              className="danger"
              disabled={busy}
              onClick={() =>
                void remove("/fin/categories/" + c.id, "ลบหมวดหมู่นี้?", c.name, "ลบหมวดหมู่แล้ว")
              }
            >
              ลบ
            </button>
            </span>
          </div>
        ))}
      </section>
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
            <label>
              ประเภท
              <select name="direction">
                <option value="in">รายรับ</option>
                <option value="out">รายจ่าย</option>
              </select>
            </label>
            <label>
              ชื่อหมวดหมู่
              <input name="name" required autoFocus />
            </label>
            <div className="form-actions">
              <button type="button" onClick={() => setCatOpen(false)}>
                ยกเลิก
              </button>
              <button className="primary" disabled={busy}>
                เพิ่มหมวดหมู่
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
