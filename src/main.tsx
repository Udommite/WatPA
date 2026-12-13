import { confirmDialog, notify } from "./dialog";
import CategoryPie from "./CategoryPie";
import Modal from "./Modal";
import FileDrop from "./FileDrop";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
const Reports = React.lazy(() => import("./Reports"));
const Finance = React.lazy(() => import("./Finance"));
const Documents = React.lazy(() => import("./Documents"));
import "@fontsource/noto-sans-thai/400.css";
import "@fontsource/noto-sans-thai/500.css";
import "@fontsource/noto-sans-thai/600.css";
import "@fontsource/noto-sans-thai/700.css";
import Swal from "sweetalert2";
import "./style.css";
import * as store from "./store";
import {
  assetSchema,
  admin,
  isAbbot,
  canRead,
  canWrite,
  roleLabels,
  moduleLabels,
  modules as moduleList,
  sizes,
  type Module,
  type RecordRow,
  type Operation,
} from "../shared/model";
// Page numbers: 0-9 are the asset pages, 10 is finance, 11 is documents.
const nav: readonly (readonly [string, Module | "admin" | null])[] = [
  ["ภาพรวม", "assets"],
  ["ทะเบียนทรัพย์สิน", "assets"],
  ["เพิ่มทรัพย์สิน", "assets"],
  ["หมวดหมู่", "assets"],
  ["สถานที่เก็บ", "assets"],
  ["ตรวจนับ", "assets"],
  ["ประวัติการแก้ไข", "assets"],
  ["พิมพ์แบบฟอร์ม", "assets"],
  ["ผู้ใช้งานและสิทธิ์", "admin"],
  ["ตั้งค่าและซิงก์", null],
  ["บัญชีรับ-จ่าย", "finance"],
  ["เอกสารวัด", "documents"],
] as const;
const groups: [string, number[]][] = [
  ["บัญชีรับ-จ่าย", [10]],
  ["ทรัพย์สินวัด", [0, 1, 3, 4, 5, 6, 7]],
  ["เอกสารวัด", [11]],
  ["ผู้ดูแล", [8, 9]],
];
const labels: any = {
  active: "ใช้งานอยู่",
  repair: "รอซ่อมแซม",
  review: "รอซ่อมแซม",
  disposed: "จำหน่ายออก",
  unusable: "ไม่สามารถใช้งานได้",
  lost: "สูญหาย",
  small: "ขนาดเล็ก",
  medium: "ขนาดกลาง (ใหญ่ครึ่งหนึ่งของตัวคน)",
  large: "ขนาดใหญ่ (ใหญ่เท่าตัวคน)",
  xlarge: "ขนาดใหญ่พิเศษ (ใหญ่กว่าตัวคน)",
  movable: "สังหาริมทรัพย์ที่เคลื่อนที่ได้",
  fixed_movable: "สังหาริมทรัพย์ที่เคลื่อนที่ไม่ได้",
  supplies: "วัสดุ",
  immovable: "อสังหาริมทรัพย์",
  purchased: "ซื้อ",
  donated: "รับบริจาค/ผู้ถวาย",
  transferred: "รับโอน",
  other: "อื่น ๆ",
  found: "พบ",
  expected: "ยังไม่ตรวจ",
  local: "บันทึกในเครื่อง",
  syncing: "กำลังส่งข้อมูล",
  synced: "ส่งข้อมูลแล้ว",
  error: "ผิดพลาด",
};
const date = (d: string) =>
  new Date(d).toLocaleDateString("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
function App() {
  const [user, setUser] = useState<any>(null),
    [page, setPage] = useState(0),
    [data, setData] = useState<RecordRow[]>([]),
    [pictures, setPictures] = useState<any[]>([]),
    [docs, setDocs] = useState<any[]>([]),
    [caption, setCaption] = useState(""),
    [ops, setOps] = useState<Operation[]>([]),
    [message, setMessage] = useState(""),
    [syncing, setSyncing] = useState(false),
    [online, setOnline] = useState(navigator.onLine),
    [edit, setEdit] = useState<RecordRow | null | undefined>(undefined),
    [detail, setDetail] = useState<RecordRow | null>(null),
    [query, setQuery] = useState(""),
    [category, setCategory] = useState(""),
    [location, setLocation] = useState(""),
    [status, setStatus] = useState(""),
    [type, setType] = useState(""),
    [sort, setSort] = useState("code"),
    [pg, setPg] = useState(1),
    [history, setHistory] = useState<any>(null),
    [members, setMembers] = useState<any[]>([]),
    [conflict, setConflict] = useState<Operation | null>(null),
    [selected, setSelected] = useState<string[]>([]),
    [showValue, setShowValue] = useState(false),
    [memberOpen, setMemberOpen] = useState<any>(false),
    [templeOpen, setTempleOpen] = useState(false);
  const refresh = async () => {
    setData(await store.rows());
    setPictures(await store.photos());
    setDocs(await store.documents());
    setOps(await store.operations());
  };
  const run = async (fn: () => Promise<any>) => {
    try {
      await fn();
      return true;
    } catch (e: any) {
      setMessage(e.message);
      return false;
    }
  };
  const sync = async () => {
    setSyncing(true);
    try {
      await store.sync(() => void refresh());
      await refresh();
    } catch (e: any) {
      setMessage(e.message);
      if (e.status === 401 || e.status === 403) {
        await store.logout();
        setUser(null);
        setData([]);
        setPictures([]);
        setDocs([]);
      }
    } finally {
      setSyncing(false);
    }
  };
  useEffect(() => {
    if (!message) return;
    void notify(message, /^เพิ่มรายการ|สำเร็จ|แล้ว$/.test(message) ? "success" : "error");
    setMessage("");
  }, [message]);
  useEffect(() => {
    const up = () => setOnline(navigator.onLine);
    window.addEventListener("online", up);
    window.addEventListener("offline", up);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", up);
    };
  }, []);
  useEffect(() => {
    if (!user) return;
    void refresh();
    void sync();
    const timer = setInterval(() => {
      if (Date.now() > Date.parse(user.offline_until)) {
        void store.logout();
        setUser(null);
        setData([]);
        setPictures([]);
        setDocs([]);
        setMessage("สิทธิ์ออฟไลน์หมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง");
      } else void sync();
    }, 30000);
    return () => clearInterval(timer);
  }, [user, online]);
  // Assets left off the official forms are for the abbot and admins only; this also
  // clears rows an older sync may have left on this device.
  const seeAll = !!user && isAbbot(user);
  const hiddenIds = new Set(
    seeAll
      ? []
      : data
          .filter((r) => r.kind === "asset" && r.data.show_in_form === false)
          .map((r) => r.id),
  );
  const live = data.filter((r) => !r.deleted_at && !hiddenIds.has(r.id)),
    assets = live.filter((r) => r.kind === "asset"),
    cats = live.filter((r) => r.kind === "category"),
    locs = live.filter((r) => r.kind === "location");
  const pathName = (id: string, seen = new Set<string>()): string => {
    const r = locs.find((x) => x.id === id);
    if (!r || seen.has(id)) return "";
    seen.add(id);
    return (
      (r.data.parent_id ? pathName(r.data.parent_id, seen) + " / " : "") +
      r.data.name
    );
  };
  const catName = (id: string) =>
    cats.find((c) => c.id === id)?.data.name || "-";
  const filtered = assets
    .filter(
      (a) =>
        (!query ||
          [
            a.data.name,
            a.data.code,
            catName(a.data.category_id),
            pathName(a.data.location_id),
          ]
            .join(" ")
            .toLowerCase()
            .includes(query.toLowerCase())) &&
        (!category || a.data.category_id === category) &&
        (!location ||
          pathName(a.data.location_id).startsWith(pathName(location))) &&
        (!status || a.data.status === status || a.data.condition === status) &&
        (!type || a.data.type === type),
    )
    .sort((a, b) =>
      String(
        sort === "location" ? pathName(a.data.location_id) : a.data[sort],
      ).localeCompare(
        String(
          sort === "location" ? pathName(b.data.location_id) : b.data[sort],
        ),
        "th",
      ),
    );
  const openPage = (i: number) => {
    if (i === 2) {
      setEdit(null);
      return;
    }
    setPage(i);
    if (i === 8) void run(async () => setMembers(await store.api("/members")));
  };
  const save = async (
    kind: string,
    d: any,
    old?: RecordRow,
    reason?: string,
  ) => {
    const row = await store.save(kind, d, old, reason);
    await refresh();
    void sync();
    return row;
  };
  const download = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            exported_at: new Date().toISOString(),
            temple: user.temple_name,
            records: selected.length
              ? data.filter((d) => selected.includes(d.id))
              : data,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "watassets-data.json";
    a.click();
    URL.revokeObjectURL(url);
  };
  const can = (i: number) => {
    const m = nav[i][1];
    if (!user) return false;
    if (i === 7) return canWrite(user, "assets");
    return m === null ? true : m === "admin" ? admin(user) : canRead(user, m);
  };
  const firstPage = (u: any) =>
    canRead(u, "assets") ? 0 : canRead(u, "finance") ? 10 : 11;
  if (!user)
    return (
      <div className="login">
        <form
          className="login-box"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void run(async () => {
              const u = await store.login(
                String(f.get("email")),
                String(f.get("password")),
              );
              setUser(u);
              setPage(firstPage(u));
              setMessage("");
            });
          }}
        >
          <h1>ระบบบัญชีทรัพย์สินวัด</h1>
          
          <label>
            อีเมล
            <input name="email" type="email" required autoComplete="username" />
          </label>
          <label>
            รหัสผ่าน
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
            />
          </label>
          <button className="primary">เข้าสู่ระบบ</button>
          {message && (
            <div role="alert" className="warning">
              {message}
            </div>
          )}
          
        </form>
      </div>
    );
  const mayWriteAssets = canWrite(user, "assets");
  return (
    <div className="shell">
      <aside>
        <div className="brand">
          บัญชีทรัพย์สินวัด
          <small>{user.temple_name}</small>
        </div>
        <nav>
          {groups.map(([title, items]) => {
            const shown = items.filter(can);
            return shown.length ? (
              <div key={title}>
                <small className="nav-label">{title}</small>
                {shown.map((i) => (
                  <button
                    key={i}
                    className={page === i ? "active" : ""}
                    onClick={() => openPage(i)}
                  >
                    {nav[i][0]}
                    {i === 1 && <span>{assets.length}</span>}
                  </button>
                ))}
              </div>
            ) : null;
          })}
        </nav>
        <div className="sidebar-bottom">
          <div>
            {user.name}
            <small>{roleLabels[user.role] || user.role}</small>
          </div>
          <button
            onClick={() =>
              void run(async () => {
                await store.logout();
                setUser(null);
                setData([]);
                setPictures([]);
              })
            }
          >
            ออกจากระบบ
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header>
          <span>{nav[page][0]}</span>
          {canRead(user, "assets") && (
            <button
              className={online ? "online" : "offline"}
              onClick={() => void sync()}
            >
              {syncing
                ? "กำลังส่งข้อมูล..."
                : online
                  ? "เชื่อมต่ออินเทอร์เน็ตแล้ว"
                  : "ไม่มีอินเทอร์เน็ต"}
              {ops.length > 0 && ` (รอส่ง ${ops.length} รายการ)`}
            </button>
          )}
        </header>
        <main>
          <div className="page-heading">
            <h1>{nav[page][0]}</h1>
            {mayWriteAssets && page <= 1 && (
              <button className="primary" onClick={() => setEdit(null)}>
                เพิ่มทรัพย์สิน
              </button>
            )}
          </div>
          {ops.some((o) => o.conflict) && (
            <div className="warning">
              ข้อมูลที่แก้ไขในเครื่องไม่ตรงกับของส่วนกลาง กรุณาเลือกว่าจะเก็บข้อมูลไหน{" "}
              {ops
                .filter((o) => o.conflict)
                .map((o) => (
                  <button key={o.id} onClick={() => setConflict(o)}>
                    ตรวจสอบ {o.data.name}
                  </button>
                ))}
            </div>
          )}
          {page === 0 && (
            <>
              <div className="stats">
                {[
                  ["ทั้งหมด", assets.filter((a) => a.data.status !== "disposed").length],
                  ["สังหาริมทรัพย์ที่เคลื่อนที่ได้", assets.filter((a) => a.data.type === "movable").length],
                  ["สังหาริมทรัพย์ที่เคลื่อนที่ไม่ได้", assets.filter((a) => a.data.type === "fixed_movable").length],
                  ["วัสดุ", assets.filter((a) => a.data.type === "supplies").length],
                  ["อสังหาริมทรัพย์", assets.filter((a) => a.data.type === "immovable").length],
                  ["รอซ่อมแซม", assets.filter((a) => a.data.status === "repair").length],
                  ["จำหน่ายออกแล้ว", assets.filter((a) => a.data.status === "disposed").length],
                  ...(seeAll
                    ? [
                        ["แสดงในแบบฟอร์มสำนักพุทธ", assets.filter((a) => a.data.show_in_form !== false).length],
                        ["ซ่อนจากแบบฟอร์ม", assets.filter((a) => a.data.show_in_form === false).length],
                      ]
                    : []),
                ].map(([t, n]) => (
                  <article key={t}>
                    <span>{t}</span>
                    <strong>{n}</strong>
                  </article>
                ))}
              </div>
              <div className="two-col">
                <section className="panel">
                  <h3>แยกตามหมวดหมู่</h3>
                  <CategoryPie
                    data={cats
                      .map((c) => ({
                        name: c.data.name + " (" + labels[c.data.type] + ")",
                        value: assets.filter((a) => a.data.category_id === c.id)
                          .length,
                      }))
                      .filter((d) => d.value > 0)}
                  />
                </section>
                <section className="panel">
                  <h3>แยกตามสถานที่เก็บ</h3>
                  {locs
                    .filter((l) => !l.data.parent_id)
                    .map((l) => (
                      <button
                        className="location-row"
                        key={l.id}
                        onClick={() => {
                          setLocation(l.id);
                          setPage(1);
                        }}
                      >
                        <span>{l.data.name}</span>
                        <small>
                          {
                            assets.filter((a) =>
                              pathName(a.data.location_id).startsWith(
                                pathName(l.id),
                              ),
                            ).length
                          }{" "}
                          รายการ
                        </small>
                      </button>
                    ))}
                </section>
              </div>
            </>
          )}
          {(page === 0 || page === 1) && (
            <section className="panel registry">
              <div className="section-heading">
                <h3>
                  {page === 0 ? "รายการทรัพย์สินล่าสุด" : "รายการทรัพย์สิน"}{" "}
                  <small>{filtered.length} รายการ</small>
                </h3>
                {mayWriteAssets && (
                  <button onClick={download}>ดาวน์โหลดข้อมูลทั้งหมด</button>
                )}
              </div>
              <div className="filters">
                <div className="search">
                  <input
                    aria-label="ค้นหาทรัพย์สิน"
                    placeholder="ค้นหาจากชื่อ ลำดับที่ หมวดหมู่ หรือสถานที่"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setPg(1);
                    }}
                  />
                </div>
                <select
                  aria-label="ประเภท"
                  value={type}
                  onChange={(e) => {
                    setType(e.target.value);
                    setPg(1);
                  }}
                >
                  <option value="">ทุกประเภท</option>
                  <option value="movable">{labels.movable}</option>
                  <option value="fixed_movable">{labels.fixed_movable}</option>
                  <option value="supplies">{labels.supplies}</option>
                  <option value="immovable">{labels.immovable}</option>
                </select>
                <select
                  aria-label="หมวดหมู่"
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setPg(1);
                  }}
                >
                  <option value="">ทุกหมวดหมู่</option>
                  {cats.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.data.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="สถานที่"
                  value={location}
                  onChange={(e) => {
                    setLocation(e.target.value);
                    setPg(1);
                  }}
                >
                  <option value="">ทุกสถานที่</option>
                  {locs.map((l) => (
                    <option key={l.id} value={l.id}>
                      {pathName(l.id)}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="สถานะ"
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setPg(1);
                  }}
                >
                  <option value="">ทุกสถานะ</option>
                  {["active", "repair", "disposed"].map(
                    (s) => (
                      <option key={s} value={s}>
                        {labels[s]}
                      </option>
                    ),
                  )}
                </select>
              </div>
              <div className="toolbar">
                <label className="check">
                  <input
                    type="checkbox"
                    checked={showValue}
                    onChange={(e) => setShowValue(e.target.checked)}
                  />
                  แสดงมูลค่า
                </label>
                <label className="inline">
                  เรียงตาม
                  <select
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                  >
                    <option value="code">ลำดับที่</option>
                    <option value="name">ชื่อ</option>
                    <option value="location">สถานที่</option>
                  </select>
                </label>
                <small>เลือก {selected.length} รายการ</small>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>
                        <input
                          aria-label="เลือกหน้าปัจจุบัน"
                          type="checkbox"
                          checked={
                            filtered.length > 0 &&
                            filtered
                              .slice((pg - 1) * 10, pg * 10)
                              .every((a) => selected.includes(a.id))
                          }
                          onChange={(e) =>
                            setSelected(
                              e.target.checked
                                ? filtered
                                    .slice((pg - 1) * 10, pg * 10)
                                    .map((a) => a.id)
                                : [],
                            )
                          }
                        />
                      </th>
                      <th>รูปภาพ</th>
                      <th>ลำดับที่ / ชื่อทรัพย์สิน</th>
                      <th>หมวดหมู่</th>
                      <th>จำนวน</th>
                      <th>สถานที่จัดเก็บ</th>
                      <th>สถานะ</th>
                      {showValue && <th>มูลค่าต่อหน่วย</th>}
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.slice((pg - 1) * 10, pg * 10).map((a) => (
                      <tr key={a.id}>
                        <td>
                          <input
                            aria-label={"เลือก " + a.data.name}
                            type="checkbox"
                            checked={selected.includes(a.id)}
                            onChange={(e) =>
                              setSelected(
                                e.target.checked
                                  ? [...selected, a.id]
                                  : selected.filter((id) => id !== a.id),
                              )
                            }
                          />
                        </td>
                        <td>
                          <Photo asset={a} photos={pictures} />
                        </td>
                        <td>
                          <button
                            className="asset-name"
                            onClick={() => {
                              setDetail(a);
                              setHistory(null);
                            }}
                          >
                            <small>{a.data.code}</small>
                            {a.data.name}
                          </button>
                        </td>
                        <td>{catName(a.data.category_id)}</td>
                        <td>
                          {a.data.quantity} <small>{a.data.unit}</small>
                        </td>
                        <td>
                          {pathName(a.data.location_id)}
                        </td>
                        <td>
                          <span className={"badge " + a.data.status}>
                            {labels[a.data.status]}
                            {a.data.status === "disposed" &&
                              a.data.disposal_reason &&
                              " (" + labels[a.data.disposal_reason] + ")"}
                          </span>
                          {ops.some((o) => o.entity_id === a.id) && (
                            <small className="pending">รอซิงก์</small>
                          )}
                        </td>
                        {showValue && (
                          <td>
                            {a.data.value === null
                              ? "ไม่ทราบ"
                              : Number(a.data.value).toLocaleString("th-TH") +
                                " บาท"}
                          </td>
                        )}
                        <td>
                          <button
                            onClick={() => {
                              setDetail(a);
                              setHistory(null);
                            }}
                          >
                            ดูรายละเอียด
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!filtered.length && (
                  <div className="empty">
                    <h3>ไม่พบรายการที่ค้นหา</h3>
                    
                  </div>
                )}
              </div>
              <div className="pagination">
                <small>
                  แสดง {Math.min(filtered.length, (pg - 1) * 10 + 1)}-
                  {Math.min(pg * 10, filtered.length)} จาก {filtered.length}{" "}
                  รายการ
                </small>
                <button disabled={pg === 1} onClick={() => setPg(pg - 1)}>
                  ก่อนหน้า
                </button>
                <span>{pg}</span>
                <button
                  disabled={pg * 10 >= filtered.length}
                  onClick={() => setPg(pg + 1)}
                >
                  ถัดไป
                </button>
              </div>
            </section>
          )}
          {(page === 3 || page === 4) && (
            <Taxonomy
              kind={page === 3 ? "category" : "location"}
              rows={page === 3 ? cats : locs}
              canEdit={admin(user)}
              save={save}
              run={run}
              remove={async (id: string) => {
                await store.api("/records/" + id, { method: "DELETE" });
                await sync();
              }}
              pathName={pathName}
              assets={assets}
              onLocation={(id: string) => {
                setLocation(id);
                setPage(1);
              }}
            />
          )}
          {page === 5 && (
            <Inventory
              assets={assets}
              sessions={data.filter((r) => r.kind === "inventory" && !r.deleted_at)}
              isAdmin={admin(user)}
              onChanged={sync}
              save={save}
              run={run}
              canEdit={mayWriteAssets}
            />
          )}
          {page === 6 && (
            <section className="panel">
              <h3>ประวัติการเคลื่อนย้ายและแก้ไข</h3>
              <p>
                เลือกรายการเพื่อเรียกประวัติจากฐานข้อมูลกลาง
                ต้องเชื่อมต่ออินเทอร์เน็ต
              </p>
              {assets.map((a) => (
                <button
                  className="location-row"
                  key={a.id}
                  onClick={() => {
                    setDetail(a);
                    void run(async () =>
                      setHistory(await store.api("/history/" + a.id)),
                    );
                  }}
                >
                  {a.data.code} {a.data.name}
                </button>
              ))}
            </section>
          )}
          {page === 7 && (
            <React.Suspense fallback={<p>กำลังเปิดระบบรายงาน...</p>}>
              <Reports
                records={data}
                temple={user.temple_name}
                locationName={pathName}
                photos={pictures}
                canEdit={mayWriteAssets}
                onChange={async () => {
                  await refresh();
                  void sync();
                }}
              />
            </React.Suspense>
          )}
          {page === 8 && (
            <section className="panel">
              <h3>ผู้ใช้งานและสิทธิ์</h3>
              {admin(user) ? (
                <>
                  <div className="form-actions">
                    <button onClick={() => setTempleOpen(true)}>ข้อมูลวัด</button>
                    <button className="primary" onClick={() => setMemberOpen(true)}>
                      เพิ่มผู้ใช้
                    </button>
                  </div>
                  {templeOpen && (
                    <Modal title="ข้อมูลทั่วไปของวัด" narrow onClose={() => setTempleOpen(false)}>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const f = new FormData(e.currentTarget);
                          void run(async () => {
                            const r = await store.api("/temple", {
                              method: "PUT",
                              body: JSON.stringify(Object.fromEntries(f.entries())),
                            });
                            setUser({ ...user, ...r });
                          }).then((ok) => ok && setTempleOpen(false));
                        }}
                      >
                        <label>
                          ชื่อวัด
                          <input name="name" required autoFocus defaultValue={user.temple_name} />
                        </label>
                        <label>
                          ที่อยู่
                          <input name="address" defaultValue={user.temple_profile?.address || ""} />
                        </label>
                        <label>
                          เบอร์โทร
                          <input name="phone" defaultValue={user.temple_profile?.phone || ""} />
                        </label>
                        <label>
                          ชื่อเจ้าอาวาส
                          <input name="abbot_name" defaultValue={user.temple_profile?.abbot_name || ""} />
                        </label>
                        <label>
                          ชื่อไวยาวัจกร
                          <input name="treasurer_name" defaultValue={user.temple_profile?.treasurer_name || ""} />
                        </label>
                        <div className="form-actions">
                          <button type="button" onClick={() => setTempleOpen(false)}>
                            ยกเลิก
                          </button>
                          <button className="primary">บันทึก</button>
                        </div>
                      </form>
                    </Modal>
                  )}
                  {memberOpen && (
                    <Modal title={memberOpen === true ? "เพิ่มผู้ใช้" : "แก้ไขสิทธิ์ผู้ใช้"} narrow onClose={() => setMemberOpen(false)}>
                  <form
                    
                    onSubmit={(e) => {
                      e.preventDefault();
                      const form = e.currentTarget;
                      const f = new FormData(form);
                      const edit = memberOpen !== true ? memberOpen : null;
                      const d: any = {
                        name: String(f.get("name")),
                        email: String(f.get("email")),
                        password: String(f.get("password")),
                        role: String(f.get("role")),
                        modules: f.getAll("modules").map(String),
                        signer: String(f.get("signer") || "") || null,
                      };
                      if (edit) {
                        delete d.email;
                        d.active = edit.id === user.id ? true : f.get("active") === "on";
                      }
                      void run(async () => {
                        await store.api(edit ? "/members/" + edit.id : "/members", {
                          method: edit ? "PUT" : "POST",
                          body: JSON.stringify(d),
                        });
                        setMembers(await store.api("/members"));
                      }).then((ok) => ok && setMemberOpen(false));
                    }}
                  >
                    <label>
                      ชื่อผู้ใช้
                      <input name="name" required autoFocus defaultValue={memberOpen.name || ""} />
                    </label>
                    {memberOpen === true ? (
                      <label>
                        อีเมล
                        <input name="email" type="email" required />
                      </label>
                    ) : (
                      <p className="hint">{memberOpen.email}</p>
                    )}
                    <label>
                      {memberOpen === true
                        ? "รหัสผ่านเริ่มต้น (อย่างน้อย 12 ตัวอักษร)"
                        : "ตั้งรหัสผ่านใหม่ (เว้นว่างถ้าไม่เปลี่ยน)"}
                      <input
                        name="password"
                        type="password"
                        minLength={12}
                        required={memberOpen === true}
                        autoComplete="new-password"
                      />
                    </label>
                    <label>
                      สิทธิ์
                    <select name="role" defaultValue={memberOpen.role || "editor"}>
                      <option value="editor">
                        ผู้บันทึกข้อมูล
                      </option>
                      <option value="viewer">
                        ดูได้ทั้ง 3 ระบบ
                      </option>
                      <option value="guest">
                        รหัสกลาง ดูได้บางระบบ
                      </option>
                      <option value="abbot">เจ้าอาวาส</option>
                      <option value="temple_admin">ผู้ดูแลระบบ (Admin)</option>
                    </select>
                    </label>
                    <fieldset>
                      <legend>ระบบที่ใช้ได้</legend>
                      {moduleList.map((m) => (
                        <label key={m} className="check">
                          <input
                            type="checkbox"
                            name="modules"
                            value={m}
                            defaultChecked={
                              memberOpen === true || (memberOpen.modules || []).includes(m)
                            }
                          />
                          {moduleLabels[m]}
                        </label>
                      ))}
                    </fieldset>
                    <label>
                      ผู้ลงนามการเงิน
                    <select name="signer" defaultValue={memberOpen.signer || ""}>
                      <option value="">ไม่ใช่ผู้ลงนามการเงิน</option>
                      <option value="treasurer">ลงนามในฐานะไวยาวัจกร</option>
                      <option value="delegate">
                        ลงนามในฐานะผู้ที่เจ้าอาวาสมอบหมาย
                      </option>
                    </select>
                    </label>
                    {memberOpen !== true && memberOpen.id !== user.id && (
                      <label className="check">
                        <input type="checkbox" name="active" defaultChecked={memberOpen.active} />
                        เปิดใช้งานบัญชีนี้
                      </label>
                    )}
                    <div className="form-actions">
                      <button type="button" onClick={() => setMemberOpen(false)}>
                        ยกเลิก
                      </button>
                      <button className="primary">{memberOpen === true ? "เพิ่มผู้ใช้" : "บันทึก"}</button>
                    </div>
                  </form>
                    </Modal>
                  )}
                  
                  {members.map((m) => (
                    <div className="location-row" key={m.id}>
                      <span>
                        {m.name}
                        <small>{m.email}</small>
                      </span>
                      <span>
                        {roleLabels[m.role] || m.role}
                        {["editor", "guest"].includes(m.role) &&
                          ": " +
                            (m.modules || [])
                              .map((x: string) => moduleLabels[x])
                              .join(", ")}
                        {m.signer === "treasurer" && " (ลงนามเป็นไวยาวัจกร)"}
                        {m.signer === "delegate" && " (ลงนามเป็นผู้รับมอบหมาย)"}
                        {" - "}
                        {m.active ? "ใช้งานอยู่" : "ยกเลิกสิทธิ์แล้ว"}
                      </span>
                      <button onClick={() => setMemberOpen(m)}>แก้ไขสิทธิ์</button>
                      {m.id !== user.id && m.active && (
                        <button
                          onClick={() =>
                            void run(async () => {
                              await store.api("/members/" + m.id + "/revoke", {
                                method: "POST",
                              });
                              setMembers(await store.api("/members"));
                            })
                          }
                        >
                          ยกเลิกสิทธิ์
                        </button>
                      )}
                    </div>
                  ))}
                </>
              ) : null}
            </section>
          )}
          {page === 9 && (
            <section className="panel">
              <h3>ตั้งค่าและส่งข้อมูล</h3>
              {canRead(user, "assets") && (
                <>
                  
                  <button className="primary" onClick={() => void sync()}>
                    ส่งข้อมูลตอนนี้
                  </button>
                  {ops.map((o) => (
                    <div className="location-row" key={o.id}>
                      <span>
                        {o.data.name || o.entity_id}
                        <small>{o.error || "รอส่งข้อมูล"}</small>
                      </span>
                    </div>
                  ))}
                  <p>
                    รูปภาพที่ยังไม่ได้ส่ง:{" "}
                    {pictures.filter((p) => p.status !== "synced").length} รูป
                  </p>
                </>
              )}
              {admin(user) && (
                <>
                  <h3>รายการตั้งต้นของวัด</h3>
                  
                  <button
                    onClick={() =>
                      void run(async () => {
                        const r = await store.api("/defaults", {
                          method: "POST",
                        });
                        setMessage("เพิ่มรายการใหม่ " + r.added + " รายการ");
                        await sync();
                      })
                    }
                  >
                    เพิ่มหมวดหมู่และสถานที่ตั้งต้น
                  </button>
                </>
              )}
              
            </section>
          )}
          {page === 10 && (
            <React.Suspense fallback={<p>กำลังเปิดหน้าบัญชี...</p>}>
              <Finance user={user} />
            </React.Suspense>
          )}
          {page === 11 && (
            <React.Suspense fallback={<p>กำลังเปิดหน้าเอกสาร...</p>}>
              <Documents user={user} />
            </React.Suspense>
          )}
          <footer>ระบบบัญชีทรัพย์สินวัด</footer>
        </main>
      </div>
      {edit !== undefined && (
        <AssetForm
          old={edit}
          cats={cats}
          locs={locs}
          pathName={pathName}
          user={user}
          nextCode={String(
            assets.reduce(
              (m, a) =>
                Math.max(m, /^\d+$/.test(a.data.code) ? Number(a.data.code) : 0),
              0,
            ) + 1,
          )}
          onClose={() => setEdit(undefined)}
          onSave={async (d, files, reason) => {
            const row = await store.save(
              "asset",
              assetSchema.parse(d),
              edit || undefined,
              reason,
            );
            for (const f of files) await store.addPhoto(row.id, f, "");
            setEdit(undefined);
            await refresh();
            void sync();
          }}
        />
      )}
      {detail && (
        <div className="overlay" onClick={() => setDetail(null)}>
          <section className="drawer" onClick={(e) => e.stopPropagation()}>
            <button
              className="close"
              aria-label="ปิด"
              onClick={() => setDetail(null)}
            >
              ปิด
            </button>
            <h2>{detail.data.name}</h2>
            <p>
              ลำดับที่ {detail.data.code} (แก้ไขแล้ว {detail.revision - 1} ครั้ง)
            </p>
            <div className="gallery">
              {pictures
                .filter((p) => p.asset_id === detail.id)
                .map((p) => (
                  <figure key={p.id}>
                    <img src={p.data} />
                    <figcaption>
                      {p.caption || "ภาพทรัพย์สิน"}   {labels[p.status]}
                    </figcaption>
                    {admin(user) && (
                      <button
                        className="danger"
                        onClick={async () => {
                          if (!(await confirmDialog("ลบภาพนี้?", { confirmText: "ลบ", danger: true }))) return;
                          void run(async () => {
                            await store.removeFile("photo", p.id);
                            await refresh();
                          });
                        }}
                      >
                        ลบภาพ
                      </button>
                    )}
                    {mayWriteAssets && (
                      <button
                        onClick={() =>
                          void run(async () => {
                            const current = data.find(
                              (r) => r.id === detail.id,
                            )!;
                            const row = await save(
                              "asset",
                              {
                                ...current.data,
                                metadata: {
                                  ...current.data.metadata,
                                  primary_image_id: p.id,
                                },
                              },
                              current,
                            );
                            setDetail(row);
                          })
                        }
                      >
                        {detail.data.metadata?.primary_image_id === p.id
                          ? "ภาพหลัก"
                          : "ใช้เป็นภาพหลัก"}
                      </button>
                    )}
                  </figure>
                ))}
              {!pictures.some((p) => p.asset_id === detail.id) && (
                <div className="empty">
                  <p>ยังไม่มีภาพถ่าย</p>
                </div>
              )}
            </div>
            <dl>
              {[
                ["ประเภท", labels[detail.data.type]],
                ["หมวดหมู่", catName(detail.data.category_id)],
                ["ขนาด", labels[detail.data.size || "small"]],
                [
                  "สถานะ",
                  labels[detail.data.status] +
                    (detail.data.status === "disposed" &&
                    detail.data.disposal_reason
                      ? " (" + labels[detail.data.disposal_reason] + ")"
                      : ""),
                ],
                ...(mayWriteAssets
                  ? [
                      [
                        "แสดงในแบบฟอร์มสำนักพุทธ",
                        detail.data.show_in_form === false ? "ไม่แสดง" : "แสดง",
                      ],
                    ]
                  : []),
                ["สถานที่", pathName(detail.data.location_id)],
                ["จำนวน", detail.data.quantity + " " + detail.data.unit],
                [
                  "มูลค่าต่อหน่วย",
                  detail.data.value === null
                    ? "ไม่ทราบ"
                    : detail.data.value + " บาท",
                ],
                [
                  "วันที่ได้มา",
                  detail.data.acquisition_date
                    ? date(detail.data.acquisition_date)
                    : "ไม่ทราบ",
                ],
                ["วิธีได้มา", labels[detail.data.acquisition_method]],
                ["แหล่งที่มา", detail.data.source],
                ["ผู้รับผิดชอบ", detail.data.custodian],
                ["รายละเอียด", detail.data.description],
                ["หมายเหตุ", detail.data.notes],
                ["ปรับปรุงล่าสุด", date(detail.updated_at)],
              ].map(([k, v]) => (
                <React.Fragment key={k}>
                  <dt>{k}</dt>
                  <dd>{v || "-"}</dd>
                </React.Fragment>
              ))}
            </dl>
            {mayWriteAssets && (
              <>
                <button
                  className="primary"
                  onClick={() => {
                    setEdit(detail);
                    setDetail(null);
                  }}
                >
                  แก้ไข / ย้ายสถานที่
                </button>
                {admin(user) && (
                  <button
                    className="danger"
                    onClick={async () => {
                      if (
                        !(await confirmDialog("ลบทรัพย์สินนี้ออกจากทะเบียน?", {
                          text: detail.data.code + " " + detail.data.name + " (ประวัติยังเก็บไว้ รหัสนี้จะไม่ถูกนำไปใช้ซ้ำ)",
                          confirmText: "ลบ",
                          danger: true,
                        }))
                      )
                        return;
                      void run(async () => {
                        await store.api("/records/" + detail.id, { method: "DELETE" });
                        setDetail(null);
                        await sync();
                      });
                    }}
                  >
                    ลบทรัพย์สิน
                  </button>
                )}
                <label>
                  คำบรรยายภาพใหม่
                  <input
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    maxLength={500}
                  />
                </label>
                <FileDrop
                  instant
                  multiple
                  accept="image/*"
                  label="ลากรูปภาพมาวางที่นี่"
                  onFiles={(list) =>
                    void run(async () => {
                      for (const f of list)
                        await store.addPhoto(detail.id, f, caption);
                      await refresh();
                      void sync();
                    })
                  }
                />
              </>
            )}
            <h3>เอกสารประกอบ</h3>
            {docs
              .filter((d) => d.asset_id === detail.id)
              .map((d) => (
                <p key={d.id}>
                  <a href={d.data} download={d.name}>
                    {d.name}
                  </a>{" "}
                    {labels[d.status]}
                  {admin(user) && (
                    <button
                      className="danger"
                      onClick={async () => {
                        if (!(await confirmDialog("ลบเอกสารนี้?", { text: d.name, confirmText: "ลบ", danger: true }))) return;
                        void run(async () => {
                          await store.removeFile("document", d.id);
                          await refresh();
                        });
                      }}
                    >
                      ลบ
                    </button>
                  )}
                </p>
              ))}
            {mayWriteAssets && (
              <FileDrop
                instant
                multiple
                accept="application/pdf"
                label="ลากไฟล์ PDF มาวางที่นี่ (ไม่เกิน 15 MB)"
                onFiles={(list) =>
                  void run(async () => {
                    for (const f of list) await store.addDocument(detail.id, f);
                    await refresh();
                    void sync();
                  })
                }
              />
            )}
            <button
              onClick={() =>
                void run(async () =>
                  setHistory(await store.api("/history/" + detail.id)),
                )
              }
            >
              ดูประวัติจากส่วนกลาง
            </button>
            {history && (
              <>
                <h3>ประวัติการย้าย</h3>
                {history.transfers.map((t: any) => (
                  <p key={t.id}>
                    {pathName(t.from_location)} ไปยัง {pathName(t.to_location)}
                    <br />
                    <small>
                      {date(t.created_at)}   {t.reason}
                    </small>
                  </p>
                ))}
                <h3>ประวัติแก้ไข</h3>
                {history.audit.map((a: any) => (
                  <details key={a.id}>
                    <summary>
                      {date(a.created_at)}   {a.operator}   {a.action}
                    </summary>
                    <pre>
                      {JSON.stringify(
                        { before: a.before_data, after: a.after_data },
                        null,
                        2,
                      )}
                    </pre>
                  </details>
                ))}
              </>
            )}
          </section>
        </div>
      )}
      {conflict && (
        <Conflict
          op={conflict}
          close={() => setConflict(null)}
          submit={(d) =>
            void run(async () => {
              await store.resolve(conflict, d);
              setConflict(null);
              await refresh();
              void sync();
            })
          }
        />
      )}
    </div>
  );
}
function Photo({ asset, photos }: { asset: RecordRow; photos: any[] }) {
  const p =
    photos.find((p) => p.id === asset.data.metadata?.primary_image_id) ||
    photos.find((p) => p.asset_id === asset.id);
  return p ? (
    <img className="thumb" src={p.data} alt={asset.data.name} />
  ) : (
    <div className="placeholder">
      <small>ไม่มีรูป</small>
    </div>
  );
}
function AssetForm({
  old,
  cats,
  locs,
  pathName,
  nextCode,
  user,
  onClose,
  onSave,
}: {
  old: RecordRow | null;
  cats: RecordRow[];
  locs: RecordRow[];
  pathName: (id: string) => string;
  nextCode: string;
  user: any;
  onClose: () => void;
  onSave: (d: any, f: File[], r: string) => Promise<void>;
}) {
  const [d, setD] = useState<any>(
      old
        ? { show_in_form: true, size: "small", ...old.data }
        : {
            code: nextCode,
            name: "",
            type: "movable",
            category_id: "",
            location_id: "",
            quantity: 1,
            unit: "ชิ้น",
            value: null,
            acquisition_date: null,
            acquisition_method: "donated",
            source: "",
            description: "",
            custodian: "",
            size: "small",
            condition: "good",
            status: "active",
            disposal_reason: null,
            disposal_date: null,
            show_in_form: true,
            notes: "",
            official: {},
            metadata: {},
          },
    ),
    [qty, setQty] = useState(old && old.data.quantity !== 1 ? String(old.data.quantity) : ""),
    [files, setFiles] = useState<File[]>([]),
    [reason, setReason] = useState(""),
    [unlocked, setUnlocked] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const set = (k: string, v: any) => setD({ ...d, [k]: v });
  const text = (k: string, label: string, type = "text", required = false) => (
    <label>
      {label}
      <input
        type={type}
        required={required}
        min={type === "number" ? "0" : undefined}
        step="any"
        value={d[k] ?? ""}
        onChange={(e) =>
          set(
            k,
            type === "number"
              ? e.target.value === ""
                ? null
                : Number(e.target.value)
              : type === "date"
                ? e.target.value || null
                : e.target.value,
          )
        }
      />
    </label>
  );
  const canDispose = isAbbot(user);
  const locked = !!old && !unlocked;
  return (
    <div className="overlay">
      <section className="modal">
        <button className="close" aria-label="ปิด" onClick={onClose}>
          ปิด
        </button>
        <h2>{old ? "แก้ไขข้อมูลทรัพย์สิน" : "เพิ่มทรัพย์สินใหม่"}</h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              const n = qty.trim() === "" ? 1 : Number(qty);
              await onSave({ ...d, quantity: n }, files, reason);
            } catch (e: any) {
              setError(e.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="form-grid">
            {text("code", "ลำดับที่", "text", true)}
            {text("name", "ชื่อทรัพย์สิน", "text", true)}
            <label>
              ประเภท
              <select
                value={d.type}
                onChange={(e) =>
                  setD({ ...d, type: e.target.value, category_id: "" })
                }
              >
                {["movable", "fixed_movable", "supplies", "immovable"].map(
                  (t) => (
                    <option key={t} value={t}>
                      {labels[t]}
                    </option>
                  ),
                )}
              </select>
            </label>
            <label>
              หมวดหมู่
              <select
                required
                value={d.category_id}
                onChange={(e) => set("category_id", e.target.value)}
              >
                <option value="">เลือกหมวดหมู่</option>
                {cats
                  .filter((c) => c.data.type === d.type && c.data.active)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.data.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              สถานที่จัดเก็บ
              <select
                required
                value={d.location_id}
                onChange={(e) => set("location_id", e.target.value)}
              >
                <option value="">เลือกสถานที่</option>
                {locs
                  .filter((l) => l.data.active)
                  .map((l) => (
                    <option key={l.id} value={l.id}>
                      {pathName(l.id)}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              ขนาดของสิ่งของ
              <select value={d.size} onChange={(e) => set("size", e.target.value)}>
                {sizes.map((s) => (
                  <option key={s} value={s}>
                    {labels[s]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              จำนวน
              <input
                type="number"
                min="0"
                step="any"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
              />
            </label>
            {text("unit", "หน่วยนับ")}
            <label>
              สถานะ
              <select
                value={d.status}
                onChange={(e) => set("status", e.target.value)}
              >
                <option value="active">ใช้งานอยู่</option>
                <option value="repair">รอซ่อมแซม</option>
                {(canDispose || d.status === "disposed") && (
                  <option value="disposed" disabled={!canDispose}>
                    จำหน่ายออก
                  </option>
                )}
              </select>
            </label>
            {d.status === "disposed" && (
              <>
                <label>
                  เหตุที่จำหน่ายออก
                  <select
                    required
                    value={d.disposal_reason || ""}
                    disabled={!canDispose}
                    onChange={(e) => set("disposal_reason", e.target.value || null)}
                  >
                    <option value="">เลือกเหตุ</option>
                    <option value="unusable">ไม่สามารถใช้งานได้</option>
                    <option value="lost">สูญหาย</option>
                  </select>
                </label>
                {text("disposal_date", "วันที่จำหน่ายออก", "date")}
              </>
            )}
            <fieldset>
              <legend>การได้ทรัพย์สินมาเป็นของวัด</legend>
              {["donated", "purchased"].map((m) => (
                <label key={m} className="check">
                  <input
                    type="radio"
                    name="method"
                    checked={d.acquisition_method === m}
                    onChange={() =>
                      setD({
                        ...d,
                        acquisition_method: m,
                        value: m === "donated" ? null : d.value,
                      })
                    }
                  />
                  {m === "donated" ? "รับบริจาค/ผู้ถวาย" : "โดยซื้อ"}
                </label>
              ))}
              {!["donated", "purchased"].includes(d.acquisition_method) && (
                <small>
                  ข้อมูลเดิมระบุว่า: {labels[d.acquisition_method]}
                </small>
              )}
            </fieldset>
            {d.acquisition_method === "donated"
              ? text("source", "ชื่อผู้ถวาย/ผู้บริจาค")
              : text("value", "ราคาต่อหน่วย (บาท)", "number")}
            {text("acquisition_date", "วันที่ได้มา", "date")}
            {text("custodian", "ผู้ดูแลรับผิดชอบ")}
            {(cats.find((c) => c.id === d.category_id)?.data.fields || []).map(
              (f: string) => (
                <label key={f}>
                  {f}
                  <input
                    value={d.metadata[f] || ""}
                    onChange={(e) =>
                      set("metadata", { ...d.metadata, [f]: e.target.value })
                    }
                  />
                </label>
              ),
            )}
          </div>
          <label>
            รายละเอียด
            <textarea
              value={d.description}
              onChange={(e) => set("description", e.target.value)}
            />
          </label>
          <label>
            หมายเหตุ
            <textarea
              value={d.notes}
              onChange={(e) => set("notes", e.target.value)}
            />
          </label>
          {old && old.data.location_id !== d.location_id && (
            <label>
              เหตุผลที่ย้ายสถานที่
              <input
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
          )}
          <fieldset className="print-flag">
            <legend>การแสดงในแบบฟอร์มของสำนักพุทธ</legend>
            <label className="check">
              <input
                type="checkbox"
                checked={d.show_in_form !== false}
                disabled={locked}
                onChange={(e) => set("show_in_form", e.target.checked)}
              />
              แสดงรายการนี้เมื่อสั่งพิมพ์ตามแบบฟอร์ม
            </label>
            {locked && (
              <button
                type="button"
                onClick={async () => {
                  if (
                    await confirmDialog(
                      "ต้องการเปลี่ยนการแสดงรายการนี้ในแบบฟอร์มของสำนักพุทธหรือไม่?",
                    )
                  )
                    setUnlocked(true);
                }}
              >
                เปลี่ยนการแสดงผลในแบบฟอร์ม
              </button>
            )}
          </fieldset>
          <details>
            <summary>ข้อมูลสำหรับทะเบียนทางการ</summary>
            <div className="form-grid">
              {[
                ["registration_number", "เลขที่ลงทะเบียน"],
                ["registration_date", "วันที่ลงทะเบียน"],
                ["title_document", "หนังสือสำคัญแสดงกรรมสิทธิ์"],
                ["property_location", "ที่ตั้งทรัพย์สิน (ตำบล อำเภอ จังหวัด)"],
                ["area", "เนื้อที่"],
              ].map(([k, l]) => (
                <label key={k}>
                  {l}
                  <input
                    type={k === "registration_date" ? "date" : "text"}
                    value={d.official[k] || ""}
                    onChange={(e) =>
                      set("official", { ...d.official, [k]: e.target.value })
                    }
                  />
                </label>
              ))}
            </div>
          </details>
          <FileDrop
            multiple
            accept="image/*"
            label="ลากรูปภาพของสิ่งของมาวางที่นี่"
            onFiles={(l) => setFiles(l)}
          />
          {error && <p className="warning">{error}</p>}
          <div className="form-actions">
            <button type="button" onClick={onClose}>
              ยกเลิก
            </button>
            <button className="primary" disabled={busy}>
              {busy ? "กำลังบันทึก..." : "บันทึก"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
function Taxonomy({
  kind,
  rows,
  canEdit,
  save,
  run,
  remove,
  pathName,
  assets,
  onLocation,
}: any) {
  // edit: null = closed, "new" = add form, a record = edit form
  const [edit, setEdit] = useState<any>(null);
  const noun = kind === "category" ? "หมวดหมู่" : "สถานที่เก็บ";
  const ask = async (r: any) => {
    const name = kind === "location" ? pathName(r.id) : r.data.name;
    const ok = await Swal.fire({
      title: "ลบ" + noun + "นี้ใช่หรือไม่?",
      text: name,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "ลบ",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#64748b",
      reverseButtons: true,
      focusCancel: true,
    });
    if (ok.isConfirmed)
      void run(async () => {
        await remove(r.id);
        await Swal.fire({
          title: "ลบแล้ว",
          icon: "success",
          timer: 1200,
          showConfirmButton: false,
        });
      });
  };
  return (
    <section className="panel">
      <div className="section-heading">
        <h3>{kind === "category" ? "หมวดหมู่ทรัพย์สิน" : "สถานที่เก็บ"}</h3>
        {canEdit && (
          <button className="primary" onClick={() => setEdit("new")}>
            เพิ่ม{noun}
          </button>
        )}
      </div>
      {edit && (
        <div className="overlay" onClick={() => setEdit(null)}>
          <section
            className="modal narrow"
            role="dialog"
            aria-label={edit === "new" ? "เพิ่ม" + noun : "แก้ไข" + noun}
            onClick={(e) => e.stopPropagation()}
          >
            <h2>{edit === "new" ? "เพิ่ม" + noun : "แก้ไข" + noun}</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void run(async () => {
                  await save(
                    kind,
                    {
                      name: String(f.get("name")),
                      parent_id: f.get("parent_id") || null,
                      active: f.get("active") === "on",
                      ...(kind === "category"
                        ? {
                            type: f.get("type"),
                            fields: String(f.get("fields"))
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean),
                          }
                        : {}),
                    },
                    edit === "new" ? undefined : edit,
                  );
                  setEdit(null);
                });
              }}
            >
              <label>
                ชื่อ
                <input
                  name="name"
                  required
                  autoFocus
                  defaultValue={edit === "new" ? "" : edit.data.name}
                />
              </label>
              <label>
                อยู่ภายใต้
                <select
                  name="parent_id"
                  defaultValue={edit === "new" ? "" : edit.data.parent_id || ""}
                >
                  <option value="">ไม่มี (ระดับบนสุด)</option>
                  {rows
                    .filter((r: any) => r.id !== edit?.id)
                    .map((r: any) => (
                      <option value={r.id} key={r.id}>
                        {kind === "location" ? pathName(r.id) : r.data.name}
                      </option>
                    ))}
                </select>
              </label>
              {kind === "category" && (
                <>
                  <label>
                    ประเภททรัพย์สิน
                    <select
                      name="type"
                      defaultValue={edit === "new" ? "movable" : edit.data.type}
                    >
                      {["movable", "fixed_movable", "supplies", "immovable"].map(
                        (t) => (
                          <option key={t} value={t}>
                            {labels[t]}
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                  <label>
                    ช่องข้อมูลเพิ่มเติม (คั่นด้วย ,)
                    <input
                      name="fields"
                      defaultValue={
                        edit === "new" ? "" : edit.data.fields?.join(", ")
                      }
                    />
                  </label>
                </>
              )}
              <label className="check">
                <input
                  name="active"
                  type="checkbox"
                  defaultChecked={edit === "new" ? true : edit.data.active}
                />
                ใช้งาน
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
      {rows.map((r: any) => (
        <div className="location-row" key={r.id}>
          <span>
            {kind === "location" ? pathName(r.id) : r.data.name}
            <small>
              {r.data.active ? "ใช้งาน" : "ปิดใช้งาน"},{" "}
              {kind === "category" ? labels[r.data.type] + ", " : ""}
              {assets.filter((a: any) => a.data[kind + "_id"] === r.id).length}{" "}
              รายการ
            </small>
          </span>
          <span>
            {kind === "location" && (
              <button onClick={() => onLocation(r.id)}>ดูทรัพย์สิน</button>
            )}
            {canEdit && <button onClick={() => setEdit(r)}>แก้ไข</button>}
            {canEdit && (
              <button className="danger" onClick={() => void ask(r)}>
                ลบ
              </button>
            )}
          </span>
        </div>
      ))}
    </section>
  );
}
function Inventory({ assets, sessions, save, run, canEdit, isAdmin, onChanged }: any) {
  const [active, setActive] = useState<any>(null),
    [name, setName] = useState(""),
    [items, setItems] = useState<any>({}),
    [start, setStart] = useState(false);
  return (
    <section className="panel">
      <h3>ตรวจนับทรัพย์สิน</h3>
      {!active ? (
        <>
          <div className="form-actions">
            <button className="primary" disabled={!canEdit} onClick={() => setStart(true)}>
              เริ่มรอบตรวจนับใหม่
            </button>
          </div>
          {start && (
            <Modal title="เริ่มรอบตรวจนับใหม่" narrow onClose={() => setStart(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setStart(false);
              setActive({ data: { name }, id: null });
              setItems(
                Object.fromEntries(
                  assets
                    .filter((a: any) => a.data.status !== "disposed")
                    .map((a: any) => [a.id, { result: "expected", note: "" }]),
                ),
              );
            }}
          >
            <label>
              ชื่อรอบตรวจนับ
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="ตรวจนับประจำปี 2569"
                autoFocus
              />
            </label>
            <div className="form-actions">
              <button type="button" onClick={() => setStart(false)}>
                ยกเลิก
              </button>
              <button className="primary" disabled={!canEdit}>
                เริ่มตรวจนับ
              </button>
            </div>
          </form>
            </Modal>
          )}
          {sessions.map((s: any) => (
            <button
              className="location-row"
              key={s.id}
              onClick={() => {
                setActive(s);
                setName(s.data.name);
                setItems(s.data.items);
              }}
            >
              {s.data.name}  {" "}
              {s.data.status === "completed" ? "เสร็จสิ้น" : "กำลังตรวจนับ"}
            </button>
          ))}
        </>
      ) : (
        <>
          <h3>{name || active.data.name}</h3>
          {Object.entries(items).map(([id, item]: any) => (
            <div className="location-row" key={id}>
              <span>
                {assets.find((a: any) => a.id === id)?.data.name || id}
              </span>
              <select
                disabled={!canEdit}
                value={item.result}
                onChange={(e) =>
                  setItems({
                    ...items,
                    [id]: { ...item, result: e.target.value },
                  })
                }
              >
                {["expected", "found", "missing", "damaged", "review"].map(
                  (t) => (
                    <option key={t} value={t}>
                      {labels[t]}
                    </option>
                  ),
                )}
              </select>
              <input
                aria-label="หมายเหตุตรวจนับ"
                placeholder="หมายเหตุ"
                value={item.note}
                onChange={(e) =>
                  setItems({
                    ...items,
                    [id]: { ...item, note: e.target.value },
                  })
                }
              />
            </div>
          ))}
          {canEdit &&
            ["open", "completed"].map((status) => (
              <button
                key={status}
                className={status === "completed" ? "primary" : ""}
                onClick={() =>
                  void run(async () => {
                    if (
                      status === "completed" &&
                      Object.values(items).some(
                        (i: any) => i.result === "expected",
                      )
                    )
                      throw new Error("กรุณาตรวจให้ครบทุกรายการก่อนปิดรอบ");
                    await save(
                      "inventory",
                      {
                        name: name || active.data.name,
                        location_id: null,
                        status,
                        items,
                      },
                      active.id ? active : undefined,
                    );
                    setActive(null);
                  })
                }
              >
                {status === "open"
                  ? "บันทึกฉบับร่าง"
                  : "บันทึกและปิดรอบตรวจนับ"}
              </button>
            ))}
          {isAdmin && active.id && (
            <button
              className="danger"
              onClick={async () => {
                if (!(await confirmDialog("ลบรอบตรวจนับนี้?", { text: active.data.name, confirmText: "ลบ", danger: true }))) return;
                void run(async () => {
                  await store.api("/records/" + active.id, { method: "DELETE" });
                  setActive(null);
                  await onChanged();
                });
              }}
            >
              ลบรอบตรวจนับ
            </button>
          )}
          <button onClick={() => setActive(null)}>กลับ</button>
        </>
      )}
    </section>
  );
}
function Conflict({
  op,
  submit,
  close,
}: {
  op: Operation;
  submit: (d: any) => void;
  close: () => void;
}) {
  const [d, setD] = useState({ ...op.conflict!.data });
  return (
    <div className="overlay">
      <section className="modal">
        <h2>แก้ไขข้อมูลขัดแย้ง</h2>
        <p>
          ทั้งสองรุ่นยังถูกเก็บไว้ เลือกค่าทีละช่องแล้วส่งใหม่ รุ่นกลาง{" "}
          {op.conflict!.revision}
        </p>
        {Object.keys(op.data)
          .filter(
            (k) =>
              JSON.stringify(op.data[k]) !==
              JSON.stringify(op.conflict!.data[k]),
          )
          .map((k) => (
            <fieldset key={k}>
              <legend>{k}</legend>
              {[
                ["จากเครื่องนี้", op.data[k]],
                ["จากส่วนกลาง", op.conflict!.data[k]],
              ].map(([label, value]) => (
                <label key={label}>
                  <input
                    type="radio"
                    name={k}
                    checked={JSON.stringify(d[k]) === JSON.stringify(value)}
                    onChange={() => setD({ ...d, [k]: value })}
                  />
                  {label}:{" "}
                  {typeof value === "object"
                    ? JSON.stringify(value)
                    : String(value ?? "ไม่ทราบ")}
                </label>
              ))}
            </fieldset>
          ))}
        <button className="primary" onClick={() => submit(d)}>
          บันทึกข้อมูลที่เลือก
        </button>
        <button onClick={close}>ตรวจสอบภายหลัง</button>
      </section>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
