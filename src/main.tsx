import { confirmDialog, notify } from "./dialog";
import CategoryPie from "./CategoryPie";
import Modal from "./Modal";
import FileDrop from "./FileDrop";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  AppBar,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  CssBaseline,
  Divider,
  Drawer,
  FormControl,
  FormControlLabel,
  FormLabel,
  Grid,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  Pagination,
  Paper,
  Radio,
  RadioGroup,
  Stack as MuiStack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  ThemeProvider,
  Toolbar,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import MenuIcon from "@mui/icons-material/Menu";
import CloseIcon from "@mui/icons-material/Close";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import LogoutIcon from "@mui/icons-material/Logout";
import DashboardIcon from "@mui/icons-material/Dashboard";
import Inventory2Icon from "@mui/icons-material/Inventory2";
import CategoryIcon from "@mui/icons-material/Category";
import PlaceIcon from "@mui/icons-material/Place";
import FactCheckIcon from "@mui/icons-material/FactCheck";
import HistoryIcon from "@mui/icons-material/History";
import PrintIcon from "@mui/icons-material/Print";
import PeopleIcon from "@mui/icons-material/People";
import SettingsIcon from "@mui/icons-material/Settings";
import AccountBalanceWalletIcon from "@mui/icons-material/AccountBalanceWallet";
import DescriptionIcon from "@mui/icons-material/Description";
import AddIcon from "@mui/icons-material/Add";
import WifiIcon from "@mui/icons-material/Wifi";
import WifiOffIcon from "@mui/icons-material/WifiOff";
import { theme } from "./theme";
const Reports = React.lazy(() => import("./Reports"));
const Finance = React.lazy(() => import("./Finance"));
const Documents = React.lazy(() => import("./Documents"));
const AuditLog = React.lazy(() => import("./AuditLog"));
import "@fontsource/noto-sans-thai/400.css";
import "@fontsource/noto-sans-thai/500.css";
import "@fontsource/noto-sans-thai/600.css";
import "@fontsource/noto-sans-thai/700.css";
import * as store from "./store";
import {
  assetSchema,
  admin,
  isAbbot,
  canRead,
  canWrite,
  roleLabels,
  moduleLabels,
  signerLabels,
  modules as moduleList,
  sizes,
  type Module,
  type RecordRow,
  type Operation,
} from "../shared/model";
// Page numbers: 0-9 are the asset pages, 10 is finance, 11 is documents.
const nav: readonly (readonly [string, Module | "admin" | "abbot" | null])[] = [
  ["ภาพรวม", "assets"],
  ["ทะเบียนทรัพย์สิน", "assets"],
  ["เพิ่มทรัพย์สิน", "assets"],
  ["หมวดหมู่", "assets"],
  ["สถานที่เก็บ", "assets"],
  ["ตรวจนับ", "assets"],
  ["ประวัติการแก้ไข", "abbot"],
  ["พิมพ์แบบฟอร์ม", "assets"],
  ["ผู้ใช้งานและสิทธิ์", "admin"],
  ["ตั้งค่าและซิงก์", null],
  ["บัญชีรับ-จ่าย", "finance"],
  ["เอกสารวัด", "documents"],
] as const;
const navIcons: React.ReactNode[] = [
  <DashboardIcon />,
  <Inventory2Icon />,
  <AddIcon />,
  <CategoryIcon />,
  <PlaceIcon />,
  <FactCheckIcon />,
  <HistoryIcon />,
  <PrintIcon />,
  <PeopleIcon />,
  <SettingsIcon />,
  <AccountBalanceWalletIcon />,
  <DescriptionIcon />,
];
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
const NAV_W = 264;
// MUI v7 Stack takes layout props through sx only.
function Stack({ justifyContent, alignItems, flexWrap, gap, sx, ...r }: any) {
  return <MuiStack {...r} sx={{ justifyContent, alignItems, flexWrap, gap, ...sx }} />;
}
const rowSx = {
  display: "flex",
  flexDirection: { xs: "column", sm: "row" },
  alignItems: { xs: "stretch", sm: "center" },
  justifyContent: "space-between",
  gap: 1,
  p: 1.5,
  borderBottom: 1,
  borderColor: "divider",
} as const;
// Plain text field (small, full width); date fields and fields with a placeholder keep the label raised.
function Tx(p: any) {
  const { slotProps, ...r } = p;
  return (
    <TextField
      size="small"
      fullWidth
      {...r}
      slotProps={{
        ...slotProps,
        ...(p.type === "date" || p.placeholder ? { inputLabel: { shrink: true } } : {}),
      }}
    />
  );
}
// Native select field; give `aria` when there is no visible label.
function Sel({ children, aria, ...p }: any) {
  return (
    <TextField
      select
      size="small"
      fullWidth
      {...p}
      slotProps={{
        select: { native: true },
        inputLabel: { shrink: true },
        ...(aria ? { htmlInput: { "aria-label": aria } } : {}),
      }}
    >
      {children}
    </TextField>
  );
}
function Cap({ children }: { children: React.ReactNode }) {
  return (
    <Typography variant="caption" color="text.secondary" component="span" sx={{ display: "block" }}>
      {children}
    </Typography>
  );
}
function Panel({ title, action, children }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2.5 }, mb: 2, minWidth: 0 }}>
      {(title || action) && (
        <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} sx={{ mb: 1.5 }}>
          <Typography variant="h6" component="h3">
            {title}
          </Typography>
          {action}
        </Stack>
      )}
      {children}
    </Paper>
  );
}
function FormActions({ children }: { children: React.ReactNode }) {
  return (
    <Stack direction="row" gap={1} justifyContent="flex-end" flexWrap="wrap">
      {children}
    </Stack>
  );
}
function App() {
  const muiTheme = useTheme();
  const mdUp = useMediaQuery(muiTheme.breakpoints.up("md"));
  const narrow = useMediaQuery(muiTheme.breakpoints.down("sm"));
  const [navOpen, setNavOpen] = useState(false);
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
    setNavOpen(false);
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
    return m === null ? true : m === "admin" ? admin(user) : m === "abbot" ? isAbbot(user) : canRead(user, m);
  };
  const firstPage = (u: any) =>
    canRead(u, "assets") ? 0 : canRead(u, "finance") ? 10 : 11;
  if (!user)
    return (
      <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center", p: 2 }}>
        <Paper
          component="form"
          variant="outlined"
          sx={{ p: { xs: 2.5, sm: 4 }, width: "100%", maxWidth: 400 }}
          onSubmit={(e: React.FormEvent<HTMLFormElement>) => {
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
          <Stack gap={2}>
            <Typography variant="h5" component="h1">
              ระบบบัญชีทรัพย์สินวัด
            </Typography>
            <Tx label="อีเมล" name="email" type="email" required autoComplete="username" />
            <Tx
              label="รหัสผ่าน"
              name="password"
              type="password"
              required
              autoComplete="current-password"
            />
            <Button type="submit" variant="contained" size="large">
              เข้าสู่ระบบ
            </Button>
            {message && <Alert severity="error">{message}</Alert>}
          </Stack>
        </Paper>
      </Box>
    );
  const mayWriteAssets = canWrite(user, "assets");
  const navContent = (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <Box sx={{ p: 2 }}>
        <Typography variant="h6">บัญชีทรัพย์สินวัด</Typography>
        <Typography variant="body2" color="text.secondary">
          {user.temple_name}
        </Typography>
      </Box>
      <Divider />
      <Box component="nav" sx={{ flexGrow: 1, overflowY: "auto" }}>
        {groups.map(([title, items]) => {
          const shown = items.filter(can);
          return shown.length ? (
            <List
              key={title}
              dense
              subheader={<ListSubheader sx={{ bgcolor: "transparent" }}>{title}</ListSubheader>}
            >
              {shown.map((i) => (
                <ListItemButton key={i} selected={page === i} onClick={() => openPage(i)}>
                  <ListItemIcon sx={{ minWidth: 40 }}>{navIcons[i]}</ListItemIcon>
                  <ListItemText primary={nav[i][0]} />
                  {i === 1 && <Chip size="small" label={assets.length} />}
                </ListItemButton>
              ))}
            </List>
          ) : null;
        })}
      </Box>
      <Divider />
      <Box sx={{ p: 2 }}>
        <Typography variant="body2">{user.name}</Typography>
        <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 1 }}>
          {roleLabels[user.role] || user.role}
        </Typography>
        <Button
          fullWidth
          variant="outlined"
          startIcon={<LogoutIcon />}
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
        </Button>
      </Box>
    </Box>
  );
  const statusChip = canRead(user, "assets") && (
    <Chip
      clickable
      color={online ? "success" : "default"}
      variant={online ? "filled" : "outlined"}
      icon={online ? <WifiIcon /> : <WifiOffIcon />}
      onClick={() => void sync()}
      label={
        (syncing
          ? "กำลังส่งข้อมูล..."
          : online
            ? "เชื่อมต่ออินเทอร์เน็ตแล้ว"
            : "ไม่มีอินเทอร์เน็ต") +
        (ops.length > 0 ? ` (รอส่ง ${ops.length} รายการ)` : "")
      }
      sx={{ maxWidth: { xs: 200, sm: "none" } }}
    />
  );
  const statusColor = (s: string): any =>
    s === "active" ? "success" : s === "repair" ? "warning" : "default";
  const openDetail = (a: RecordRow) => {
    setDetail(a);
    setHistory(null);
  };
  const pageRows = filtered.slice((pg - 1) * 10, pg * 10);
  const statusBadge = (a: RecordRow) => (
    <Stack direction="row" alignItems="center" gap={0.5} flexWrap="wrap">
      <Chip
        size="small"
        color={statusColor(a.data.status)}
        label={
          labels[a.data.status] +
          (a.data.status === "disposed" && a.data.disposal_reason
            ? " (" + labels[a.data.disposal_reason] + ")"
            : "")
        }
      />
      {ops.some((o) => o.entity_id === a.id) && <Chip size="small" variant="outlined" color="warning" label="รอซิงก์" />}
    </Stack>
  );
  const valueText = (a: RecordRow) =>
    a.data.value === null ? "ไม่ทราบ" : Number(a.data.value).toLocaleString("th-TH") + " บาท";
  const stats: [string, number][] = [
    ["ทั้งหมด", assets.filter((a) => a.data.status !== "disposed").length],
    ["สังหาริมทรัพย์ที่เคลื่อนที่ได้", assets.filter((a) => a.data.type === "movable").length],
    ["สังหาริมทรัพย์ที่เคลื่อนที่ไม่ได้", assets.filter((a) => a.data.type === "fixed_movable").length],
    ["วัสดุ", assets.filter((a) => a.data.type === "supplies").length],
    ["อสังหาริมทรัพย์", assets.filter((a) => a.data.type === "immovable").length],
    ["รอซ่อมแซม", assets.filter((a) => a.data.status === "repair").length],
    ["จำหน่ายออกแล้ว", assets.filter((a) => a.data.status === "disposed").length],
    ...(seeAll
      ? ([
          ["แสดงในแบบฟอร์มสำนักพุทธ", assets.filter((a) => a.data.show_in_form !== false).length],
          ["ซ่อนจากแบบฟอร์ม", assets.filter((a) => a.data.show_in_form === false).length],
        ] as [string, number][])
      : []),
  ];
  return (
    <Box sx={{ display: "flex", minHeight: "100vh" }}>
      <AppBar
        position="fixed"
        color="inherit"
        elevation={0}
        sx={{
          width: { md: `calc(100% - ${NAV_W}px)` },
          ml: { md: `${NAV_W}px` },
          borderBottom: 1,
          borderColor: "divider",
        }}
      >
        <Toolbar sx={{ gap: 1 }}>
          {!mdUp && (
            <IconButton edge="start" aria-label="เมนู" onClick={() => setNavOpen(true)}>
              <MenuIcon />
            </IconButton>
          )}
          <Typography variant="h6" component="span" noWrap sx={{ flexGrow: 1, minWidth: 0 }}>
            {nav[page][0]}
          </Typography>
          {statusChip}
        </Toolbar>
      </AppBar>
      {mdUp ? (
        <Drawer
          variant="permanent"
          sx={{ width: NAV_W, flexShrink: 0, "& .MuiDrawer-paper": { width: NAV_W, boxSizing: "border-box" } }}
        >
          {navContent}
        </Drawer>
      ) : (
        <Drawer
          variant="temporary"
          open={navOpen}
          onClose={() => setNavOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{ "& .MuiDrawer-paper": { width: NAV_W, boxSizing: "border-box" } }}
        >
          {navContent}
        </Drawer>
      )}
      <Box component="main" sx={{ flexGrow: 1, minWidth: 0, p: { xs: 1.5, sm: 2, md: 3 } }}>
        <Toolbar />
        <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1} sx={{ mb: 2 }}>
          <Typography variant="h5" component="h1">
            {nav[page][0]}
          </Typography>
          {mayWriteAssets && page <= 1 && (
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => setEdit(null)}>
              เพิ่มทรัพย์สิน
            </Button>
          )}
        </Stack>
        {ops.some((o) => o.conflict) && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            ข้อมูลที่แก้ไขในเครื่องไม่ตรงกับของส่วนกลาง กรุณาเลือกว่าจะเก็บข้อมูลไหน
            <Stack direction="row" gap={1} flexWrap="wrap" sx={{ mt: 1 }}>
              {ops
                .filter((o) => o.conflict)
                .map((o) => (
                  <Button key={o.id} size="small" variant="outlined" onClick={() => setConflict(o)}>
                    ตรวจสอบ {o.data.name}
                  </Button>
                ))}
            </Stack>
          </Alert>
        )}
        {page === 0 && (
          <>
            <Grid container spacing={2} sx={{ mb: 2 }}>
              {stats.map(([t, n]) => (
                <Grid key={t} size={{ xs: 6, sm: 4, md: 3 }}>
                  <Card variant="outlined" sx={{ height: "100%" }}>
                    <CardContent>
                      <Typography variant="body2" color="text.secondary">
                        {t}
                      </Typography>
                      <Typography variant="h4" component="strong">
                        {n}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
              ))}
            </Grid>
            <Grid container spacing={2} sx={{ mb: 2 }}>
              <Grid size={{ xs: 12, md: 6 }}>
                <Panel title="แยกตามหมวดหมู่">
                  <CategoryPie
                    data={cats
                      .map((c) => ({
                        name: c.data.name + " (" + labels[c.data.type] + ")",
                        value: assets.filter((a) => a.data.category_id === c.id)
                          .length,
                      }))
                      .filter((d) => d.value > 0)}
                  />
                </Panel>
              </Grid>
              <Grid size={{ xs: 12, md: 6 }}>
                <Panel title="แยกตามสถานที่เก็บ">
                  <List disablePadding>
                    {locs
                      .filter((l) => !l.data.parent_id)
                      .map((l) => (
                        <ListItemButton
                          key={l.id}
                          onClick={() => {
                            setLocation(l.id);
                            setPage(1);
                          }}
                        >
                          <ListItemText
                            primary={l.data.name}
                            secondary={
                              assets.filter((a) =>
                                pathName(a.data.location_id).startsWith(
                                  pathName(l.id),
                                ),
                              ).length + " รายการ"
                            }
                          />
                        </ListItemButton>
                      ))}
                  </List>
                </Panel>
              </Grid>
            </Grid>
          </>
        )}
        {(page === 0 || page === 1) && (
          <Panel
            title={
              <>
                {page === 0 ? "รายการทรัพย์สินล่าสุด" : "รายการทรัพย์สิน"}{" "}
                <Typography variant="body2" color="text.secondary" component="span">
                  {filtered.length} รายการ
                </Typography>
              </>
            }
            action={
              mayWriteAssets && (
                <Button variant="outlined" onClick={download}>
                  ดาวน์โหลดข้อมูลทั้งหมด
                </Button>
              )
            }
          >
            <Box
              sx={{
                display: "grid",
                gap: 1.5,
                mb: 2,
                gridTemplateColumns: { xs: "1fr 1fr", md: "2fr 1fr 1fr 1fr 1fr" },
              }}
            >
              <Box sx={{ gridColumn: { xs: "1 / -1", md: "auto" } }}>
                <Tx
                  label="ค้นหาทรัพย์สิน"
                  placeholder="ค้นหาจากชื่อ ลำดับที่ หมวดหมู่ หรือสถานที่"
                  value={query}
                  onChange={(e: any) => {
                    setQuery(e.target.value);
                    setPg(1);
                  }}
                />
              </Box>
              <Sel
                label="ประเภท"
                value={type}
                onChange={(e: any) => {
                  setType(e.target.value);
                  setPg(1);
                }}
              >
                <option value="">ทุกประเภท</option>
                <option value="movable">{labels.movable}</option>
                <option value="fixed_movable">{labels.fixed_movable}</option>
                <option value="supplies">{labels.supplies}</option>
                <option value="immovable">{labels.immovable}</option>
              </Sel>
              <Sel
                label="หมวดหมู่"
                value={category}
                onChange={(e: any) => {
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
              </Sel>
              <Sel
                label="สถานที่"
                value={location}
                onChange={(e: any) => {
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
              </Sel>
              <Sel
                label="สถานะ"
                value={status}
                onChange={(e: any) => {
                  setStatus(e.target.value);
                  setPg(1);
                }}
              >
                <option value="">ทุกสถานะ</option>
                {["active", "repair", "disposed"].map((s) => (
                  <option key={s} value={s}>
                    {labels[s]}
                  </option>
                ))}
              </Sel>
            </Box>
            <Stack direction="row" alignItems="center" gap={2} flexWrap="wrap" sx={{ mb: 1.5 }}>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={showValue}
                    onChange={(e) => setShowValue(e.target.checked)}
                  />
                }
                label="แสดงมูลค่า"
              />
              <Sel label="เรียงตาม" value={sort} onChange={(e: any) => setSort(e.target.value)} sx={{ width: 180 }} fullWidth={false}>
                <option value="code">ลำดับที่</option>
                <option value="name">ชื่อ</option>
                <option value="location">สถานที่</option>
              </Sel>
              <Typography variant="body2" color="text.secondary">
                เลือก {selected.length} รายการ
              </Typography>
            </Stack>
            {narrow ? (
              <Stack divider={<Divider flexItem />}>
                <FormControlLabel
                  control={
                    <Checkbox
                      slotProps={{ input: { "aria-label": "เลือกหน้าปัจจุบัน" } as any }}
                      checked={
                        filtered.length > 0 &&
                        pageRows.every((a) => selected.includes(a.id))
                      }
                      onChange={(e) =>
                        setSelected(e.target.checked ? pageRows.map((a) => a.id) : [])
                      }
                    />
                  }
                  label="เลือกหน้าปัจจุบัน"
                />
                {pageRows.map((a) => (
                  <Stack key={a.id} direction="row" gap={1} alignItems="flex-start" sx={{ py: 1.5 }}>
                    <Checkbox
                      slotProps={{ input: { "aria-label": "เลือก " + a.data.name } as any }}
                      checked={selected.includes(a.id)}
                      onChange={(e) =>
                        setSelected(
                          e.target.checked
                            ? [...selected, a.id]
                            : selected.filter((id) => id !== a.id),
                        )
                      }
                    />
                    <Photo asset={a} photos={pictures} />
                    <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                      <Button
                        variant="text"
                        onClick={() => openDetail(a)}
                        sx={{ justifyContent: "flex-start", textAlign: "left", p: 0, minWidth: 0 }}
                      >
                        <Box>
                          <Cap>{a.data.code}</Cap>
                          {a.data.name}
                        </Box>
                      </Button>
                      <Typography variant="body2" color="text.secondary">
                        {catName(a.data.category_id)} - {a.data.quantity} {a.data.unit}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
                        {pathName(a.data.location_id)}
                      </Typography>
                      {showValue && <Typography variant="body2">{valueText(a)}</Typography>}
                      <Box sx={{ mt: 0.5 }}>{statusBadge(a)}</Box>
                      <Button size="small" variant="outlined" sx={{ mt: 1 }} onClick={() => openDetail(a)}>
                        ดูรายละเอียด
                      </Button>
                    </Box>
                  </Stack>
                ))}
              </Stack>
            ) : (
              <TableContainer sx={{ overflowX: "auto" }}>
                <Table size="small" sx={{ minWidth: 760 }}>
                  <TableHead>
                    <TableRow>
                      <TableCell padding="checkbox">
                        <Checkbox
                          slotProps={{ input: { "aria-label": "เลือกหน้าปัจจุบัน" } as any }}
                          checked={
                            filtered.length > 0 &&
                            pageRows.every((a) => selected.includes(a.id))
                          }
                          onChange={(e) =>
                            setSelected(e.target.checked ? pageRows.map((a) => a.id) : [])
                          }
                        />
                      </TableCell>
                      <TableCell>รูปภาพ</TableCell>
                      <TableCell>ลำดับที่ / ชื่อทรัพย์สิน</TableCell>
                      <TableCell>หมวดหมู่</TableCell>
                      <TableCell>จำนวน</TableCell>
                      <TableCell>สถานที่จัดเก็บ</TableCell>
                      <TableCell>สถานะ</TableCell>
                      {showValue && <TableCell>มูลค่าต่อหน่วย</TableCell>}
                      <TableCell />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {pageRows.map((a) => (
                      <TableRow key={a.id} hover>
                        <TableCell padding="checkbox">
                          <Checkbox
                            slotProps={{ input: { "aria-label": "เลือก " + a.data.name } as any }}
                            checked={selected.includes(a.id)}
                            onChange={(e) =>
                              setSelected(
                                e.target.checked
                                  ? [...selected, a.id]
                                  : selected.filter((id) => id !== a.id),
                              )
                            }
                          />
                        </TableCell>
                        <TableCell>
                          <Photo asset={a} photos={pictures} />
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="text"
                            onClick={() => openDetail(a)}
                            sx={{ justifyContent: "flex-start", textAlign: "left", p: 0, minWidth: 0 }}
                          >
                            <Box>
                              <Cap>{a.data.code}</Cap>
                              {a.data.name}
                            </Box>
                          </Button>
                        </TableCell>
                        <TableCell>{catName(a.data.category_id)}</TableCell>
                        <TableCell>
                          {a.data.quantity} <Cap>{a.data.unit}</Cap>
                        </TableCell>
                        <TableCell>{pathName(a.data.location_id)}</TableCell>
                        <TableCell>{statusBadge(a)}</TableCell>
                        {showValue && <TableCell>{valueText(a)}</TableCell>}
                        <TableCell>
                          <Button size="small" variant="outlined" onClick={() => openDetail(a)}>
                            ดูรายละเอียด
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
            {!filtered.length && (
              <Box sx={{ textAlign: "center", py: 4 }}>
                <Typography variant="h6" component="h3">
                  ไม่พบรายการที่ค้นหา
                </Typography>
              </Box>
            )}
            <Stack
              direction={{ xs: "column", sm: "row" }}
              justifyContent="space-between"
              alignItems="center"
              gap={1}
              sx={{ mt: 2 }}
            >
              <Typography variant="body2" color="text.secondary">
                แสดง {Math.min(filtered.length, (pg - 1) * 10 + 1)}-
                {Math.min(pg * 10, filtered.length)} จาก {filtered.length} รายการ
              </Typography>
              <Pagination
                count={Math.max(1, Math.ceil(filtered.length / 10))}
                page={pg}
                onChange={(_, v) => setPg(v)}
                siblingCount={narrow ? 0 : 1}
              />
            </Stack>
          </Panel>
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
          <React.Suspense fallback={<Typography>กำลังเปิดประวัติการแก้ไข...</Typography>}>
            <AuditLog />
          </React.Suspense>
        )}
        {page === 7 && (
          <React.Suspense fallback={<Typography>กำลังเปิดระบบรายงาน...</Typography>}>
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
          <Panel title="ผู้ใช้งานและสิทธิ์">
            {admin(user) ? (
              <>
                <FormActions>
                  <Button variant="outlined" onClick={() => setTempleOpen(true)}>
                    ข้อมูลวัด
                  </Button>
                  <Button variant="contained" onClick={() => setMemberOpen(true)}>
                    เพิ่มผู้ใช้
                  </Button>
                </FormActions>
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
                      <Tx label="ชื่อวัด" name="name" required autoFocus defaultValue={user.temple_name} />
                      <Tx label="ที่อยู่" name="address" defaultValue={user.temple_profile?.address || ""} />
                      <Tx label="เบอร์โทร" name="phone" defaultValue={user.temple_profile?.phone || ""} />
                      <Tx label="ชื่อเจ้าอาวาส" name="abbot_name" defaultValue={user.temple_profile?.abbot_name || ""} />
                      <Tx label="ชื่อไวยาวัจกร" name="treasurer_name" defaultValue={user.temple_profile?.treasurer_name || ""} />
                      <FormActions>
                        <Button type="button" variant="text" onClick={() => setTempleOpen(false)}>
                          ยกเลิก
                        </Button>
                        <Button type="submit" variant="contained">
                          บันทึก
                        </Button>
                      </FormActions>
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
                      <Tx label="ชื่อผู้ใช้" name="name" required autoFocus defaultValue={memberOpen.name || ""} />
                      {memberOpen === true ? (
                        <Tx label="อีเมล" name="email" type="email" required />
                      ) : (
                        <Typography variant="body2" color="text.secondary">
                          {memberOpen.email}
                        </Typography>
                      )}
                      <Tx
                        label={
                          memberOpen === true
                            ? "รหัสผ่านเริ่มต้น (อย่างน้อย 12 ตัวอักษร)"
                            : "ตั้งรหัสผ่านใหม่ (เว้นว่างถ้าไม่เปลี่ยน)"
                        }
                        name="password"
                        type="password"
                        required={memberOpen === true}
                        autoComplete="new-password"
                        slotProps={{ htmlInput: { minLength: 12 } }}
                      />
                      <Sel label="สิทธิ์" name="role" defaultValue={memberOpen.role || "editor"}>
                        <option value="editor">ผู้บันทึกข้อมูล</option>
                        <option value="viewer">ดูได้ทั้ง 3 ระบบ</option>
                        <option value="guest">รหัสกลาง ดูได้บางระบบ</option>
                        <option value="abbot">เจ้าอาวาส</option>
                        <option value="temple_admin">ผู้ดูแลระบบ (Admin)</option>
                      </Sel>
                      <FormControl component="fieldset">
                        <FormLabel component="legend">ระบบที่ใช้ได้</FormLabel>
                        {moduleList.map((m) => (
                          <FormControlLabel
                            key={m}
                            control={
                              <Checkbox
                                name="modules"
                                value={m}
                                defaultChecked={
                                  memberOpen === true || (memberOpen.modules || []).includes(m)
                                }
                              />
                            }
                            label={moduleLabels[m]}
                          />
                        ))}
                      </FormControl>
                      <Sel label="ผู้ลงนามการเงิน" name="signer" defaultValue={memberOpen.signer || ""}>
                        <option value="">ไม่ใช่ผู้ลงนามการเงิน</option>
                        <option value="treasurer">ลงนามในฐานะไวยาวัจกร</option>
                        <option value="delegate">ลงนามในฐานะผู้ที่เจ้าอาวาสมอบหมาย</option>
                      </Sel>
                      {memberOpen !== true && memberOpen.id !== user.id && (
                        <FormControlLabel
                          control={<Checkbox name="active" defaultChecked={memberOpen.active} />}
                          label="เปิดใช้งานบัญชีนี้"
                        />
                      )}
                      <FormActions>
                        <Button type="button" variant="text" onClick={() => setMemberOpen(false)}>
                          ยกเลิก
                        </Button>
                        <Button type="submit" variant="contained">
                          {memberOpen === true ? "เพิ่มผู้ใช้" : "บันทึก"}
                        </Button>
                      </FormActions>
                    </form>
                  </Modal>
                )}
                <Box sx={{ mt: 1 }}>
                  {members.map((m) => (
                    <Box key={m.id} sx={{ ...rowSx, opacity: m.active ? 1 : 0.55 }}>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography>{m.name}</Typography>
                        <Cap>{m.email}</Cap>
                      </Box>
                      <Typography variant="body2">
                        {roleLabels[m.role] || m.role}
                        {m.signer && " - " + signerLabels[m.signer]}
                      </Typography>
                      <Stack direction="row" gap={1} flexWrap="wrap">
                        <Button size="small" variant="outlined" onClick={() => setMemberOpen(m)}>
                          แก้ไขสิทธิ์
                        </Button>
                        {m.id !== user.id && m.active && (
                          <Button
                            size="small"
                            variant="outlined"
                            color="error"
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
                          </Button>
                        )}
                      </Stack>
                    </Box>
                  ))}
                </Box>
              </>
            ) : null}
          </Panel>
        )}
        {page === 9 && (
          <Panel title="ตั้งค่าและส่งข้อมูล">
            <Stack gap={2} alignItems="flex-start">
              {canRead(user, "assets") && (
                <>
                  <Button variant="contained" onClick={() => void sync()}>
                    ส่งข้อมูลตอนนี้
                  </Button>
                  <Box sx={{ width: "100%" }}>
                    {ops.map((o) => (
                      <Box key={o.id} sx={rowSx}>
                        <Box>
                          <Typography>{o.data.name || o.entity_id}</Typography>
                          <Cap>{o.error || "รอส่งข้อมูล"}</Cap>
                        </Box>
                      </Box>
                    ))}
                  </Box>
                  <Typography>
                    รูปภาพที่ยังไม่ได้ส่ง:{" "}
                    {pictures.filter((p) => p.status !== "synced").length} รูป
                  </Typography>
                </>
              )}
              {admin(user) && (
                <>
                  <Typography variant="h6" component="h3">
                    รายการตั้งต้นของวัด
                  </Typography>
                  <Button
                    variant="outlined"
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
                  </Button>
                </>
              )}
            </Stack>
          </Panel>
        )}
        {page === 10 && (
          <React.Suspense fallback={<Typography>กำลังเปิดหน้าบัญชี...</Typography>}>
            <Finance user={user} />
          </React.Suspense>
        )}
        {page === 11 && (
          <React.Suspense fallback={<Typography>กำลังเปิดหน้าเอกสาร...</Typography>}>
            <Documents user={user} />
          </React.Suspense>
        )}
        <Typography component="footer" variant="caption" color="text.secondary" sx={{ display: "block", textAlign: "center", mt: 3 }}>
          ระบบบัญชีทรัพย์สินวัด
        </Typography>
      </Box>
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
      <Drawer
        anchor="right"
        open={!!detail}
        onClose={() => setDetail(null)}
        slotProps={{ paper: { sx: { width: { xs: "100%", sm: 480 }, maxWidth: "100%" } } }}
      >
        {detail && (
          <Box sx={{ p: 2, display: "grid", gap: 2 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1}>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="h5" component="h2" sx={{ overflowWrap: "anywhere" }}>
                  {detail.data.name}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  ลำดับที่ {detail.data.code} (แก้ไขแล้ว {detail.revision - 1} ครั้ง)
                </Typography>
              </Box>
              <IconButton aria-label="ปิด" onClick={() => setDetail(null)}>
                <CloseIcon />
              </IconButton>
            </Stack>
            <Stack gap={2}>
              {pictures
                .filter((p) => p.asset_id === detail.id)
                .map((p) => (
                  <Card key={p.id} variant="outlined" component="figure" sx={{ m: 0 }}>
                    <Box component="img" src={p.data} alt="" sx={{ display: "block", width: "100%", maxHeight: 320, objectFit: "contain" }} />
                    <CardContent>
                      <Typography variant="body2" component="figcaption">
                        {p.caption || "ภาพทรัพย์สิน"} - {labels[p.status]}
                      </Typography>
                      <Stack direction="row" gap={1} flexWrap="wrap" sx={{ mt: 1 }}>
                        {admin(user) && (
                          <Button
                            size="small"
                            variant="outlined"
                            color="error"
                            onClick={async () => {
                              if (!(await confirmDialog("ลบภาพนี้?", { confirmText: "ลบ", danger: true }))) return;
                              void run(async () => {
                                await store.removeFile("photo", p.id);
                                await refresh();
                              });
                            }}
                          >
                            ลบภาพ
                          </Button>
                        )}
                        {mayWriteAssets && (
                          <Button
                            size="small"
                            variant="outlined"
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
                          </Button>
                        )}
                      </Stack>
                    </CardContent>
                  </Card>
                ))}
              {!pictures.some((p) => p.asset_id === detail.id) && (
                <Typography color="text.secondary">ยังไม่มีภาพถ่าย</Typography>
              )}
            </Stack>
            <Box
              component="dl"
              sx={{ m: 0, display: "grid", gridTemplateColumns: "max-content 1fr", columnGap: 2, rowGap: 1 }}
            >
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
                  <Typography component="dt" variant="body2" color="text.secondary">
                    {k}
                  </Typography>
                  <Typography component="dd" variant="body2" sx={{ m: 0, overflowWrap: "anywhere" }}>
                    {v || "-"}
                  </Typography>
                </React.Fragment>
              ))}
            </Box>
            {mayWriteAssets && (
              <>
                <Stack direction="row" gap={1} flexWrap="wrap">
                  <Button
                    variant="contained"
                    onClick={() => {
                      setEdit(detail);
                      setDetail(null);
                    }}
                  >
                    แก้ไข / ย้ายสถานที่
                  </Button>
                  {admin(user) && (
                    <Button
                      variant="outlined"
                      color="error"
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
                    </Button>
                  )}
                </Stack>
                <Tx
                  label="คำบรรยายภาพใหม่"
                  value={caption}
                  onChange={(e: any) => setCaption(e.target.value)}
                  slotProps={{ htmlInput: { maxLength: 500 } }}
                />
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
            <Typography variant="h6" component="h3">
              เอกสารประกอบ
            </Typography>
            {docs
              .filter((d) => d.asset_id === detail.id)
              .map((d) => (
                <Stack key={d.id} direction="row" alignItems="center" gap={1} flexWrap="wrap">
                  <a href={d.data} download={d.name}>
                    {d.name}
                  </a>
                  <Cap>{labels[d.status]}</Cap>
                  {admin(user) && (
                    <Button
                      size="small"
                      variant="outlined"
                      color="error"
                      onClick={async () => {
                        if (!(await confirmDialog("ลบเอกสารนี้?", { text: d.name, confirmText: "ลบ", danger: true }))) return;
                        void run(async () => {
                          await store.removeFile("document", d.id);
                          await refresh();
                        });
                      }}
                    >
                      ลบ
                    </Button>
                  )}
                </Stack>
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
            <Button
              variant="outlined"
              onClick={() =>
                void run(async () =>
                  setHistory(await store.api("/history/" + detail.id)),
                )
              }
            >
              ดูประวัติจากส่วนกลาง
            </Button>
            {history && (
              <>
                <Typography variant="h6" component="h3">
                  ประวัติการย้าย
                </Typography>
                {history.transfers.map((t: any) => (
                  <Box key={t.id}>
                    <Typography variant="body2">
                      {pathName(t.from_location)} ไปยัง {pathName(t.to_location)}
                    </Typography>
                    <Cap>
                      {date(t.created_at)} - {t.reason}
                    </Cap>
                  </Box>
                ))}
                <Typography variant="h6" component="h3">
                  ประวัติแก้ไข
                </Typography>
                {history.audit.map((a: any) => (
                  <details key={a.id}>
                    <summary>
                      {date(a.created_at)} - {a.operator} - {a.action}
                    </summary>
                    <Box component="pre" sx={{ overflowX: "auto", fontSize: 12 }}>
                      {JSON.stringify(
                        { before: a.before_data, after: a.after_data },
                        null,
                        2,
                      )}
                    </Box>
                  </details>
                ))}
              </>
            )}
          </Box>
        )}
      </Drawer>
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
    </Box>
  );
}
function Photo({ asset, photos }: { asset: RecordRow; photos: any[] }) {
  const p =
    photos.find((p) => p.id === asset.data.metadata?.primary_image_id) ||
    photos.find((p) => p.asset_id === asset.id);
  return p ? (
    <Box
      component="img"
      src={p.data}
      alt={asset.data.name}
      sx={{ width: 56, height: 56, objectFit: "cover", borderRadius: 1, display: "block", flexShrink: 0 }}
    />
  ) : (
    <Box
      sx={{
        width: 56,
        height: 56,
        borderRadius: 1,
        bgcolor: "action.hover",
        display: "grid",
        placeItems: "center",
        flexShrink: 0,
      }}
    >
      <Cap>ไม่มีรูป</Cap>
    </Box>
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
    <Tx
      label={label}
      type={type}
      required={required}
      slotProps={type === "number" ? { htmlInput: { min: 0, step: "any" } } : undefined}
      value={d[k] ?? ""}
      onChange={(e: any) =>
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
  );
  const canDispose = isAbbot(user);
  const locked = !!old && !unlocked;
  const grid = { display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } };
  return (
    <Modal title={old ? "แก้ไขข้อมูลทรัพย์สิน" : "เพิ่มทรัพย์สินใหม่"} onClose={onClose}>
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
        <Box sx={grid}>
          {text("code", "ลำดับที่", "text", true)}
          {text("name", "ชื่อทรัพย์สิน", "text", true)}
          <Sel
            label="ประเภท"
            value={d.type}
            onChange={(e: any) => setD({ ...d, type: e.target.value, category_id: "" })}
          >
            {["movable", "fixed_movable", "supplies", "immovable"].map((t) => (
              <option key={t} value={t}>
                {labels[t]}
              </option>
            ))}
          </Sel>
          <Sel
            label="หมวดหมู่"
            required
            value={d.category_id}
            onChange={(e: any) => set("category_id", e.target.value)}
          >
            <option value="">เลือกหมวดหมู่</option>
            {cats
              .filter((c) => c.data.type === d.type && c.data.active)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.data.name}
                </option>
              ))}
          </Sel>
          <Sel
            label="สถานที่จัดเก็บ"
            required
            value={d.location_id}
            onChange={(e: any) => set("location_id", e.target.value)}
          >
            <option value="">เลือกสถานที่</option>
            {locs
              .filter((l) => l.data.active)
              .map((l) => (
                <option key={l.id} value={l.id}>
                  {pathName(l.id)}
                </option>
              ))}
          </Sel>
          <Sel label="ขนาดของสิ่งของ" value={d.size} onChange={(e: any) => set("size", e.target.value)}>
            {sizes.map((s) => (
              <option key={s} value={s}>
                {labels[s]}
              </option>
            ))}
          </Sel>
          <Tx
            label="จำนวน"
            type="number"
            slotProps={{ htmlInput: { min: 0, step: "any" } }}
            value={qty}
            onChange={(e: any) => setQty(e.target.value)}
          />
          {text("unit", "หน่วยนับ")}
          <Sel label="สถานะ" value={d.status} onChange={(e: any) => set("status", e.target.value)}>
            <option value="active">ใช้งานอยู่</option>
            <option value="repair">รอซ่อมแซม</option>
            {(canDispose || d.status === "disposed") && (
              <option value="disposed" disabled={!canDispose}>
                จำหน่ายออก
              </option>
            )}
          </Sel>
          {d.status === "disposed" && (
            <>
              <Sel
                label="เหตุที่จำหน่ายออก"
                required
                value={d.disposal_reason || ""}
                disabled={!canDispose}
                onChange={(e: any) => set("disposal_reason", e.target.value || null)}
              >
                <option value="">เลือกเหตุ</option>
                <option value="unusable">ไม่สามารถใช้งานได้</option>
                <option value="lost">สูญหาย</option>
              </Sel>
              {text("disposal_date", "วันที่จำหน่ายออก", "date")}
            </>
          )}
          <FormControl component="fieldset" sx={{ gridColumn: { sm: "1 / -1" } }}>
            <FormLabel component="legend">การได้ทรัพย์สินมาเป็นของวัด</FormLabel>
            <RadioGroup
              row
              name="method"
              value={["donated", "purchased"].includes(d.acquisition_method) ? d.acquisition_method : ""}
              onChange={(_, m) =>
                setD({
                  ...d,
                  acquisition_method: m,
                  value: m === "donated" ? null : d.value,
                })
              }
            >
              {["donated", "purchased"].map((m) => (
                <FormControlLabel
                  key={m}
                  value={m}
                  control={<Radio />}
                  label={m === "donated" ? "รับบริจาค/ผู้ถวาย" : "โดยซื้อ"}
                />
              ))}
            </RadioGroup>
            {!["donated", "purchased"].includes(d.acquisition_method) && (
              <Cap>ข้อมูลเดิมระบุว่า: {labels[d.acquisition_method]}</Cap>
            )}
          </FormControl>
          {d.acquisition_method === "donated"
            ? text("source", "ชื่อผู้ถวาย/ผู้บริจาค")
            : text("value", "ราคาต่อหน่วย (บาท)", "number")}
          {text("acquisition_date", "วันที่ได้มา", "date")}
          {text("custodian", "ผู้ดูแลรับผิดชอบ")}
          {(cats.find((c) => c.id === d.category_id)?.data.fields || []).map(
            (f: string) => (
              <Tx
                key={f}
                label={f}
                value={d.metadata[f] || ""}
                onChange={(e: any) =>
                  set("metadata", { ...d.metadata, [f]: e.target.value })
                }
              />
            ),
          )}
        </Box>
        <Tx
          label="รายละเอียด"
          multiline
          minRows={3}
          value={d.description}
          onChange={(e: any) => set("description", e.target.value)}
        />
        <Tx
          label="หมายเหตุ"
          multiline
          minRows={3}
          value={d.notes}
          onChange={(e: any) => set("notes", e.target.value)}
        />
        {old && old.data.location_id !== d.location_id && (
          <Tx
            label="เหตุผลที่ย้ายสถานที่"
            required
            value={reason}
            onChange={(e: any) => setReason(e.target.value)}
          />
        )}
        <FormControl component="fieldset">
          <FormLabel component="legend">การแสดงในแบบฟอร์มของสำนักพุทธ</FormLabel>
          <FormControlLabel
            control={
              <Checkbox
                checked={d.show_in_form !== false}
                disabled={locked}
                onChange={(e) => set("show_in_form", e.target.checked)}
              />
            }
            label="แสดงรายการนี้เมื่อสั่งพิมพ์ตามแบบฟอร์ม"
          />
          {locked && (
            <Box>
              <Button
                type="button"
                variant="outlined"
                size="small"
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
              </Button>
            </Box>
          )}
        </FormControl>
        <Accordion variant="outlined" disableGutters>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography>ข้อมูลสำหรับทะเบียนทางการ</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Box sx={grid}>
              {[
                ["registration_number", "เลขที่ลงทะเบียน"],
                ["registration_date", "วันที่ลงทะเบียน"],
                ["title_document", "หนังสือสำคัญแสดงกรรมสิทธิ์"],
                ["property_location", "ที่ตั้งทรัพย์สิน (ตำบล อำเภอ จังหวัด)"],
                ["area", "เนื้อที่"],
              ].map(([k, l]) => (
                <Tx
                  key={k}
                  label={l}
                  type={k === "registration_date" ? "date" : "text"}
                  value={d.official[k] || ""}
                  onChange={(e: any) =>
                    set("official", { ...d.official, [k]: e.target.value })
                  }
                />
              ))}
            </Box>
          </AccordionDetails>
        </Accordion>
        <FileDrop
          multiple
          accept="image/*"
          label="ลากรูปภาพของสิ่งของมาวางที่นี่"
          onFiles={(l) => setFiles(l)}
        />
        {error && <Alert severity="error">{error}</Alert>}
        <FormActions>
          <Button type="button" variant="text" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button type="submit" variant="contained" disabled={busy}>
            {busy ? "กำลังบันทึก..." : "บันทึก"}
          </Button>
        </FormActions>
      </form>
    </Modal>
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
    const ok = await confirmDialog("ลบ" + noun + "นี้ใช่หรือไม่?", {
      text: name,
      confirmText: "ลบ",
      danger: true,
    });
    if (ok)
      void run(async () => {
        await remove(r.id);
        void notify("ลบแล้ว", "success");
      });
  };
  return (
    <Panel
      title={kind === "category" ? "หมวดหมู่ทรัพย์สิน" : "สถานที่เก็บ"}
      action={
        canEdit && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setEdit("new")}>
            เพิ่ม{noun}
          </Button>
        )
      }
    >
      {edit && (
        <Modal title={edit === "new" ? "เพิ่ม" + noun : "แก้ไข" + noun} narrow onClose={() => setEdit(null)}>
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
            <Tx
              label="ชื่อ"
              name="name"
              required
              autoFocus
              defaultValue={edit === "new" ? "" : edit.data.name}
            />
            <Sel
              label="อยู่ภายใต้"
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
            </Sel>
            {kind === "category" && (
              <>
                <Sel
                  label="ประเภททรัพย์สิน"
                  name="type"
                  defaultValue={edit === "new" ? "movable" : edit.data.type}
                >
                  {["movable", "fixed_movable", "supplies", "immovable"].map((t) => (
                    <option key={t} value={t}>
                      {labels[t]}
                    </option>
                  ))}
                </Sel>
                <Tx
                  label="ช่องข้อมูลเพิ่มเติม (คั่นด้วย ,)"
                  name="fields"
                  defaultValue={edit === "new" ? "" : edit.data.fields?.join(", ")}
                />
              </>
            )}
            <FormControlLabel
              control={
                <Checkbox
                  name="active"
                  defaultChecked={edit === "new" ? true : edit.data.active}
                />
              }
              label="ใช้งาน"
            />
            <FormActions>
              <Button type="button" variant="text" onClick={() => setEdit(null)}>
                ยกเลิก
              </Button>
              <Button type="submit" variant="contained">
                บันทึก
              </Button>
            </FormActions>
          </form>
        </Modal>
      )}
      {rows.map((r: any) => (
        <Box sx={rowSx} key={r.id}>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ overflowWrap: "anywhere" }}>
              {kind === "location" ? pathName(r.id) : r.data.name}
            </Typography>
            <Cap>
              {r.data.active ? "ใช้งาน" : "ปิดใช้งาน"},{" "}
              {kind === "category" ? labels[r.data.type] + ", " : ""}
              {assets.filter((a: any) => a.data[kind + "_id"] === r.id).length}{" "}
              รายการ
            </Cap>
          </Box>
          <Stack direction="row" gap={1} flexWrap="wrap">
            {kind === "location" && (
              <Button size="small" variant="outlined" onClick={() => onLocation(r.id)}>
                ดูทรัพย์สิน
              </Button>
            )}
            {canEdit && (
              <Button size="small" variant="outlined" onClick={() => setEdit(r)}>
                แก้ไข
              </Button>
            )}
            {canEdit && (
              <Button size="small" variant="outlined" color="error" onClick={() => void ask(r)}>
                ลบ
              </Button>
            )}
          </Stack>
        </Box>
      ))}
    </Panel>
  );
}
function Inventory({ assets, sessions, save, run, canEdit, isAdmin, onChanged }: any) {
  const [active, setActive] = useState<any>(null),
    [name, setName] = useState(""),
    [items, setItems] = useState<any>({}),
    [start, setStart] = useState(false);
  return (
    <Panel title="ตรวจนับทรัพย์สิน">
      {!active ? (
        <>
          <FormActions>
            <Button variant="contained" disabled={!canEdit} onClick={() => setStart(true)}>
              เริ่มรอบตรวจนับใหม่
            </Button>
          </FormActions>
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
                <Tx
                  label="ชื่อรอบตรวจนับ"
                  required
                  value={name}
                  onChange={(e: any) => setName(e.target.value)}
                  placeholder="ตรวจนับประจำปี 2569"
                  autoFocus
                />
                <FormActions>
                  <Button type="button" variant="text" onClick={() => setStart(false)}>
                    ยกเลิก
                  </Button>
                  <Button type="submit" variant="contained" disabled={!canEdit}>
                    เริ่มตรวจนับ
                  </Button>
                </FormActions>
              </form>
            </Modal>
          )}
          <List sx={{ mt: 1 }}>
            {sessions.map((s: any) => (
              <ListItemButton
                key={s.id}
                onClick={() => {
                  setActive(s);
                  setName(s.data.name);
                  setItems(s.data.items);
                }}
              >
                <ListItemText
                  primary={s.data.name}
                  secondary={s.data.status === "completed" ? "เสร็จสิ้น" : "กำลังตรวจนับ"}
                />
              </ListItemButton>
            ))}
          </List>
        </>
      ) : (
        <>
          <Typography variant="h6" component="h3" sx={{ mb: 1 }}>
            {name || active.data.name}
          </Typography>
          {Object.entries(items).map(([id, item]: any) => (
            <Box
              key={id}
              sx={{
                display: "grid",
                gap: 1,
                alignItems: "center",
                py: 1,
                borderBottom: 1,
                borderColor: "divider",
                gridTemplateColumns: { xs: "1fr", sm: "2fr 1fr 2fr" },
              }}
            >
              <Typography sx={{ overflowWrap: "anywhere" }}>
                {assets.find((a: any) => a.id === id)?.data.name || id}
              </Typography>
              <Sel
                aria="ผลตรวจนับ"
                disabled={!canEdit}
                value={item.result}
                onChange={(e: any) =>
                  setItems({
                    ...items,
                    [id]: { ...item, result: e.target.value },
                  })
                }
              >
                {["expected", "found", "missing", "damaged", "review"].map((t) => (
                  <option key={t} value={t}>
                    {labels[t]}
                  </option>
                ))}
              </Sel>
              <Tx
                placeholder="หมายเหตุ"
                slotProps={{ htmlInput: { "aria-label": "หมายเหตุตรวจนับ" } }}
                value={item.note}
                onChange={(e: any) =>
                  setItems({
                    ...items,
                    [id]: { ...item, note: e.target.value },
                  })
                }
              />
            </Box>
          ))}
          <Stack direction="row" gap={1} flexWrap="wrap" sx={{ mt: 2 }}>
            {canEdit &&
              ["open", "completed"].map((status) => (
                <Button
                  key={status}
                  variant={status === "completed" ? "contained" : "outlined"}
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
                </Button>
              ))}
            {isAdmin && active.id && (
              <Button
                variant="outlined"
                color="error"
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
              </Button>
            )}
            <Button variant="text" onClick={() => setActive(null)}>
              กลับ
            </Button>
          </Stack>
        </>
      )}
    </Panel>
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
    <Modal title="แก้ไขข้อมูลขัดแย้ง" onClose={close}>
      <Stack gap={2}>
        <Typography>
          ทั้งสองรุ่นยังถูกเก็บไว้ เลือกค่าทีละช่องแล้วส่งใหม่ รุ่นกลาง{" "}
          {op.conflict!.revision}
        </Typography>
        {Object.keys(op.data)
          .filter(
            (k) =>
              JSON.stringify(op.data[k]) !==
              JSON.stringify(op.conflict!.data[k]),
          )
          .map((k) => (
            <FormControl component="fieldset" key={k}>
              <FormLabel component="legend">{k}</FormLabel>
              <RadioGroup
                name={k}
                value={
                  [
                    ["จากเครื่องนี้", op.data[k]],
                    ["จากส่วนกลาง", op.conflict!.data[k]],
                  ].find(([, value]) => JSON.stringify(d[k]) === JSON.stringify(value))?.[0] || ""
                }
              >
                {[
                  ["จากเครื่องนี้", op.data[k]],
                  ["จากส่วนกลาง", op.conflict!.data[k]],
                ].map(([label, value]) => (
                  <FormControlLabel
                    key={label}
                    value={label}
                    control={<Radio onChange={() => setD({ ...d, [k]: value })} />}
                    label={
                      label +
                      ": " +
                      (typeof value === "object"
                        ? JSON.stringify(value)
                        : String(value ?? "ไม่ทราบ"))
                    }
                  />
                ))}
              </RadioGroup>
            </FormControl>
          ))}
        <FormActions>
          <Button variant="text" onClick={close}>
            ตรวจสอบภายหลัง
          </Button>
          <Button variant="contained" onClick={() => submit(d)}>
            บันทึกข้อมูลที่เลือก
          </Button>
        </FormActions>
      </Stack>
    </Modal>
  );
}
createRoot(document.getElementById("root")!).render(
  <ThemeProvider theme={theme}>
    <CssBaseline />
    <App />
  </ThemeProvider>,
);
