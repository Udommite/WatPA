import { confirmDialog, notify } from "./dialog";
import Modal from "./Modal";
import FileDrop from "./FileDrop";
import { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  Link,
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
  const narrow = useMediaQuery(useTheme().breakpoints.down("md"));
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
  const actions = (r: any) => (
    <>
      {write && (
        <Button size="small" variant="outlined" onClick={() => setEdit(r)}>
          แก้ไข
        </Button>
      )}
      {isAbbot(user) && (
        <Button
          size="small"
          variant="outlined"
          color="error"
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
        </Button>
      )}
    </>
  );
  const fileLink = (r: any) => (
    <>
      <Link href={"/api/files/" + r.file_id} target="_blank" rel="noreferrer">
        เปิดไฟล์
      </Link>{" "}
      <Typography component="small" variant="caption" color="text.secondary" sx={{ wordBreak: "break-all" }}>
        {r.file_name} ({bytes(r.bytes)})
      </Typography>
    </>
  );
  return (
    <Stack spacing={2}>
      {write && (
        <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
          <Button variant="contained" onClick={() => setAddOpen(true)}>
            เพิ่มเอกสาร
          </Button>
        </Box>
      )}
      {addOpen && (
        <Modal title="เพิ่มเอกสาร" onClose={() => setAddOpen(false)}>
          <form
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
            <TextField
              label="ปี พ.ศ. ของเอกสาร"
              name="year"
              type="number"
              defaultValue={thisYear}
              required
              fullWidth
              slotProps={{ htmlInput: { min: 2400, max: 2700 } }}
            />
            <TextField
              label="หัวข้อเรื่อง"
              name="title"
              required
              fullWidth
              slotProps={{ htmlInput: { maxLength: 300 } }}
            />
            <TextField
              label="หมายเหตุ"
              name="note"
              fullWidth
              slotProps={{ htmlInput: { maxLength: 2000 } }}
            />
            <FileDrop
              name="file"
              required
              label="ลากไฟล์สแกนมาวางที่นี่ (PDF, JPG, PNG ไม่เกิน 15 MB)"
              accept="application/pdf,image/jpeg,image/png,image/webp"
            />
            <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
              <Button type="button" onClick={() => setAddOpen(false)}>
                ยกเลิก
              </Button>
              <Button type="submit" variant="contained" disabled={busy}>
                {busy ? "กำลังบันทึก..." : "บันทึกเอกสาร"}
              </Button>
            </Stack>
          </form>
        </Modal>
      )}
      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
        <Stack spacing={2}>
          <Typography variant="h6" component="h3">
            ค้นหาเอกสาร
          </Typography>
          <Box
            component="form"
            onSubmit={(e: any) => {
              e.preventDefault();
              void load();
            }}
            sx={{ display: "flex", flexWrap: "wrap", gap: 1.5, alignItems: "center" }}
          >
            <TextField
              size="small"
              type="number"
              placeholder="ปี พ.ศ. เช่น 2569"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              slotProps={{ htmlInput: { "aria-label": "ปี พ.ศ." } }}
              sx={{ flex: "1 1 160px" }}
            />
            <TextField
              size="small"
              placeholder="คำที่อยู่ในหัวข้อเรื่อง"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              slotProps={{ htmlInput: { "aria-label": "คำค้น" } }}
              sx={{ flex: "2 1 220px" }}
            />
            <Button type="submit" variant="outlined">
              ค้นหา
            </Button>
            <Button
              type="button"
              variant="text"
              onClick={() => {
                setYear("");
                setQ("");
                void load("", "");
              }}
            >
              ล้างการค้นหา
            </Button>
          </Box>
          {error && <Alert severity="error">{error}</Alert>}
          {narrow ? (
            <Stack spacing={1.5}>
              {rows.map((r) => (
                <Card key={r.id} variant="outlined">
                  <CardContent sx={{ pb: 1 }}>
                    <Typography variant="caption" color="text.secondary">
                      ปี พ.ศ. {r.year}
                    </Typography>
                    <Typography variant="subtitle1" sx={{ fontWeight: 600, wordBreak: "break-word" }}>
                      {r.title}
                    </Typography>
                    {r.note && (
                      <Typography variant="body2" color="text.secondary" sx={{ wordBreak: "break-word" }}>
                        {r.note}
                      </Typography>
                    )}
                    <Box sx={{ mt: 1 }}>{fileLink(r)}</Box>
                    <Typography variant="caption" color="text.secondary">
                      บันทึกโดย {r.created_by_name}
                    </Typography>
                  </CardContent>
                  {(write || isAbbot(user)) && <CardActions sx={{ px: 2, pb: 2 }}>{actions(r)}</CardActions>}
                </Card>
              ))}
            </Stack>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>ปี พ.ศ.</TableCell>
                    <TableCell>หัวข้อเรื่อง</TableCell>
                    <TableCell>หมายเหตุ</TableCell>
                    <TableCell>ไฟล์</TableCell>
                    <TableCell>บันทึกโดย</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.id} hover>
                      <TableCell>{r.year}</TableCell>
                      <TableCell>{r.title}</TableCell>
                      <TableCell>{r.note}</TableCell>
                      <TableCell>{fileLink(r)}</TableCell>
                      <TableCell>{r.created_by_name}</TableCell>
                      <TableCell align="right">
                        <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
                          {actions(r)}
                        </Stack>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
          {!rows.length && (
            <Typography color="text.secondary" align="center" sx={{ py: 3 }}>
              ไม่พบเอกสาร
            </Typography>
          )}
        </Stack>
      </Paper>
      {edit && (
        <Modal title="แก้ไขข้อมูลเอกสาร" onClose={() => setEdit(null)}>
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
            <TextField label="ปี พ.ศ." name="year" type="number" defaultValue={edit.year} required fullWidth />
            <TextField label="หัวข้อเรื่อง" name="title" defaultValue={edit.title} required fullWidth />
            <TextField label="หมายเหตุ" name="note" defaultValue={edit.note} fullWidth />
            <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
              <Button type="button" onClick={() => setEdit(null)}>
                ยกเลิก
              </Button>
              <Button type="submit" variant="contained">
                บันทึก
              </Button>
            </Stack>
          </form>
        </Modal>
      )}
    </Stack>
  );
}
