import { useEffect, useRef, useState } from "react";
import * as store from "./store";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Collapse,
  ListItemButton,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import AddCircleIcon from "@mui/icons-material/AddCircle";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import UndoIcon from "@mui/icons-material/Undo";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import DrawIcon from "@mui/icons-material/Draw";
import AttachFileIcon from "@mui/icons-material/AttachFile";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";

// Long, searchable audit log of every create / edit / cancel / delete.
const verbs: Record<string, string> = {
  create: "เพิ่ม",
  update: "แก้ไข",
  edit: "แก้ไข",
  delete: "ลบ",
  delete_file: "ลบไฟล์ของ",
  detach: "ลบไฟล์แนบของ",
  attach: "แนบไฟล์ให้",
  verify: "ตรวจสอบ",
  unverify: "ยกเลิกการตรวจสอบ",
  treasurer_check: "ไวยาวัจกรตรวจ",
  treasurer_uncheck: "ไวยาวัจกรยกเลิกการตรวจ",
  sign: "ลงนาม",
};
const kinds: Record<string, string> = {
  asset: "ทรัพย์สิน",
  category: "หมวดหมู่",
  location: "สถานที่เก็บ",
  inventory: "รอบตรวจนับ",
  fin_entry: "รายการบัญชี",
};
const isDel = (a: string) => a === "delete" || a === "delete_file" || a === "detach";
const icon = (a: string) =>
  a === "create" ? (
    <AddCircleIcon />
  ) : isDel(a) ? (
    <DeleteIcon />
  ) : a.startsWith("un") || a.endsWith("uncheck") ? (
    <UndoIcon />
  ) : a === "verify" || a === "treasurer_check" ? (
    <CheckCircleIcon />
  ) : a === "sign" ? (
    <DrawIcon />
  ) : a === "attach" ? (
    <AttachFileIcon />
  ) : (
    <EditIcon />
  );
const tone = (a: string) =>
  a === "create" || a === "verify" || a === "treasurer_check"
    ? "success"
    : isDel(a)
      ? "error"
      : a.startsWith("un") || a.endsWith("uncheck")
        ? "warning"
        : "primary";
const when = (iso: string) => {
  const d = new Date(iso);
  return (
    `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear() + 543} ` +
    d.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })
  );
};
// Fields that changed between two snapshots, for the expanded row.
const changes = (a: any, b: any) =>
  Object.keys({ ...(a || {}), ...(b || {}) })
    .filter((k) => JSON.stringify(a?.[k]) !== JSON.stringify(b?.[k]))
    .slice(0, 12)
    .map((k) => `${k}: ${show(a?.[k])} -> ${show(b?.[k])}`);
const show = (v: any) =>
  v === undefined || v === null || v === ""
    ? "-"
    : typeof v === "object"
      ? JSON.stringify(v).slice(0, 60)
      : String(v).slice(0, 60);

export default function AuditLog() {
  const [rows, setRows] = useState<any[]>([]),
    [more, setMore] = useState(false),
    [filters, setFilters] = useState<{ users: any[]; actions: string[] }>({ users: [], actions: [] }),
    [user, setUser] = useState(""),
    [action, setAction] = useState(""),
    [area, setArea] = useState(""),
    [q, setQ] = useState(""),
    [open, setOpen] = useState(""),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false);
  const seq = useRef(0);
  const query = (before?: string) => {
    const p = new URLSearchParams();
    if (user) p.set("user", user);
    if (action) p.set("action", action);
    if (area) p.set("area", area);
    if (q.trim()) p.set("q", q.trim());
    if (before) p.set("before", before);
    return "/audit?" + p;
  };
  const load = async (append = false) => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const r = await store.api(query(append ? rows[rows.length - 1]?.created_at : undefined));
      if (mine !== seq.current) return;
      setRows(append ? [...rows, ...r.rows] : r.rows);
      setMore(r.more);
      if (r.filters) setFilters(r.filters);
      setError("");
    } catch (e: any) {
      setError(e.message);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };
  useEffect(() => {
    const t = setTimeout(() => void load(), q ? 300 : 0);
    return () => clearTimeout(t);
  }, [user, action, area, q]);
  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Stack spacing={2}>
        <Box
          sx={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 1.5,
          }}
        >
          <Typography variant="h6" component="h3" sx={{ flex: "1 1 100%", mb: 0.5 }}>
            ประวัติการแก้ไข
          </Typography>
          <TextField
            select
            size="small"
            label="ผู้ใช้"
            value={user}
            onChange={(e) => setUser(e.target.value)}
            slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
            sx={{ flex: "1 1 150px" }}
          >
            <option value="">ทุกคน</option>
            {filters.users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="การกระทำ"
            value={action}
            onChange={(e) => setAction(e.target.value)}
            slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
            sx={{ flex: "1 1 150px" }}
          >
            <option value="">ทุกประเภท</option>
            {filters.actions.map((a) => (
              <option key={a} value={a}>
                {verbs[a] || a}
              </option>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="ระบบ"
            value={area}
            onChange={(e) => setArea(e.target.value)}
            slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
            sx={{ flex: "1 1 150px" }}
          >
            <option value="">ทุกระบบ</option>
            <option value="assets">ทรัพย์สินวัด</option>
            <option value="finance">บัญชีรับ-จ่าย</option>
          </TextField>
          <TextField
            size="small"
            type="search"
            label="ค้นหา"
            placeholder="ชื่อรายการ ผู้ใช้ หรือหมายเหตุ"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
            sx={{ flex: "2 1 220px" }}
          />
        </Box>
        {error && <Alert severity="error">{error}</Alert>}
        <Stack spacing={1} component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
          {rows.map((r) => {
            const diff = changes(r.before_data, r.after_data);
            const isOpen = open === r.id;
            const t = tone(r.action);
            return (
              <Paper
                component="li"
                variant="outlined"
                key={r.id + r.created_at}
                sx={{ overflow: "hidden" }}
              >
                <ListItemButton
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? "" : r.id)}
                  sx={{ gap: 1.5, alignItems: "center" }}
                >
                  <Avatar sx={{ bgcolor: `${t}.main`, color: `${t}.contrastText`, width: 40, height: 40 }}>
                    {icon(r.action)}
                  </Avatar>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" sx={{ wordBreak: "break-word" }}>
                      <b>{r.user_name}</b> {verbs[r.action] || r.action} {kinds[r.kind] || ""}{" "}
                      <strong>{r.subject}</strong>
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {when(r.created_at)}
                    </Typography>
                  </Box>
                  {isOpen ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                </ListItemButton>
                <Collapse in={isOpen} unmountOnExit>
                  <Box sx={{ px: 2, pb: 2, pl: { xs: 2, sm: 9.5 } }}>
                    <Typography variant="body2">
                      ระบบ: {r.area === "finance" ? "บัญชีรับ-จ่าย" : "ทรัพย์สินวัด"}
                      {r.note && ` - หมายเหตุ: ${r.note}`}
                    </Typography>
                    {diff.length > 0 ? (
                      <Box component="ul" sx={{ m: 0, mt: 1, pl: 3, typography: "body2", wordBreak: "break-word" }}>
                        {diff.map((d) => (
                          <li key={d}>{d}</li>
                        ))}
                      </Box>
                    ) : r.before_data && !r.after_data ? (
                      <Typography variant="body2" sx={{ mt: 1, wordBreak: "break-word" }}>
                        ข้อมูลก่อนลบ: {show(r.before_data)}
                      </Typography>
                    ) : null}
                  </Box>
                </Collapse>
              </Paper>
            );
          })}
        </Stack>
        {!rows.length && !loading && (
          <Typography color="text.secondary" align="center" sx={{ py: 3 }}>
            ไม่พบรายการ
          </Typography>
        )}
        {more && (
          <Box sx={{ display: "flex", justifyContent: "center" }}>
            <Button variant="outlined" disabled={loading} onClick={() => void load(true)}>
              ดูรายการที่เก่ากว่า
            </Button>
          </Box>
        )}
      </Stack>
    </Paper>
  );
}
