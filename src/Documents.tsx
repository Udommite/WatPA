import { confirmDialog, notify } from "./dialog";
import Modal from "./Modal";
import FileDrop from "./FileDrop";
import { useEffect, useState } from "react";
import { canWrite, isAbbot } from "../shared/model";
import * as store from "./store";
const thisYear = new Date().getFullYear() + 543;
const bytes = (n: number) =>
  n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.ceil(n / 1024) + " KB";
export default function Documents({ user }: { user: any }) {
  const [rows, setRows] = useState<any[]>([]),
    [year, setYear] = useState(""),
    [q, setQ] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [edit, setEdit] = useState<any>(null),
    [addOpen, setAddOpen] = useState(false);
  const write = canWrite(user, "documents");
  const load = async (y = year, text = q) => {
    const params = new URLSearchParams();
    if (y) params.set("year", y);
    if (text.trim()) params.set("q", text.trim());
    try {
      setRows(await store.api("/archive?" + params));
      setError("");
    } catch (e: any) {
      setError(e.message);
    }
  };
  useEffect(() => {
    void load();
  }, []);
  const guard = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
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
  return (
    <>
      {write && (
        <div className="form-actions">
          <button className="primary" onClick={() => setAddOpen(true)}>
            เพิ่มเอกสาร
          </button>
        </div>
      )}
      {addOpen && (
        <Modal title="เพิ่มเอกสาร" onClose={() => setAddOpen(false)}>
          <form
            className="form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              void guard(async () => {
                await store.api("/archive", {
                  method: "POST",
                  body: new FormData(form),
                });
                await load();
              }).then((ok) => ok && setAddOpen(false));
            }}
          >
            <label>
              ปี พ.ศ. ของเอกสาร
              <input
                name="year"
                type="number"
                min="2400"
                max="2700"
                defaultValue={thisYear}
                required
              />
            </label>
            <label>
              หัวข้อเรื่อง
              <input name="title" required maxLength={300} />
            </label>
            <label>
              หมายเหตุ
              <input name="note" maxLength={2000} />
            </label>
            <FileDrop
              name="file"
              required
              label="ลากไฟล์สแกนมาวางที่นี่ (PDF, JPG, PNG ไม่เกิน 15 MB)"
              accept="application/pdf,image/jpeg,image/png,image/webp"
            />
            <div className="form-actions" style={{ gridColumn: "1 / -1" }}>
              <button type="button" onClick={() => setAddOpen(false)}>
                ยกเลิก
              </button>
              <button className="primary" disabled={busy}>
                {busy ? "กำลังบันทึก..." : "บันทึกเอกสาร"}
              </button>
            </div>
          </form>
        </Modal>
      )}
      <section className="panel">
        <h3>ค้นหาเอกสาร</h3>
        <form
          className="filters"
          onSubmit={(e) => {
            e.preventDefault();
            void load();
          }}
        >
          <input
            aria-label="ปี พ.ศ."
            type="number"
            placeholder="ปี พ.ศ. เช่น 2569"
            value={year}
            onChange={(e) => setYear(e.target.value)}
          />
          <input
            aria-label="คำค้น"
            placeholder="คำที่อยู่ในหัวข้อเรื่อง"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <button>ค้นหา</button>
          <button
            type="button"
            onClick={() => {
              setYear("");
              setQ("");
              void load("", "");
            }}
          >
            ล้างการค้นหา
          </button>
        </form>
        {error && (
          <p className="warning" role="alert">
            {error}
          </p>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ปี พ.ศ.</th>
                <th>หัวข้อเรื่อง</th>
                <th>หมายเหตุ</th>
                <th>ไฟล์</th>
                <th>บันทึกโดย</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.year}</td>
                  <td>{r.title}</td>
                  <td>{r.note}</td>
                  <td>
                    <a
                      href={"/api/files/" + r.file_id}
                      target="_blank"
                      rel="noreferrer"
                    >
                      เปิดไฟล์
                    </a>{" "}
                    <small>
                      {r.file_name} ({bytes(r.bytes)})
                    </small>
                  </td>
                  <td>{r.created_by_name}</td>
                  <td>
                    {write && <button onClick={() => setEdit(r)}>แก้ไข</button>}
                    {isAbbot(user) && (
                      <button
                        onClick={async () => {
                          if (
                            await confirmDialog("ลบเอกสารนี้ออกจากระบบใช่หรือไม่?", {
                              confirmText: "ลบ",
                              danger: true,
                            })
                          )
                            void guard(async () => {
                              await store.api("/archive/" + r.id, {
                                method: "DELETE",
                              });
                              await load();
                            });
                        }}
                      >
                        ลบ
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <p className="empty">ไม่พบเอกสาร</p>}
        </div>
      </section>
      {edit && (
        <div className="overlay">
          <section className="modal">
            <h2>แก้ไขข้อมูลเอกสาร</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void guard(async () => {
                  await store.api("/archive/" + edit.id, {
                    method: "PUT",
                    body: JSON.stringify(Object.fromEntries(f)),
                  });
                  setEdit(null);
                  await load();
                });
              }}
            >
              <label>
                ปี พ.ศ.
                <input
                  name="year"
                  type="number"
                  defaultValue={edit.year}
                  required
                />
              </label>
              <label>
                หัวข้อเรื่อง
                <input name="title" defaultValue={edit.title} required />
              </label>
              <label>
                หมายเหตุ
                <input name="note" defaultValue={edit.note} />
              </label>
              <div className="form-actions">
                <button type="button" onClick={() => setEdit(null)}>
                  ยกเลิก
                </button>
                <button className="primary">บันทึก</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
