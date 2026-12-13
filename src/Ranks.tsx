import { useEffect, useState } from "react";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  Checkbox,
  Chip,
  FormControlLabel,
  FormGroup,
  FormHelperText,
  IconButton,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import Grid from "@mui/material/Grid";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlined from "@mui/icons-material/DeleteOutlined";
import EditOutlined from "@mui/icons-material/EditOutlined";
import Modal from "./Modal";
import { confirmDialog, notify } from "./dialog";
import * as store from "./store";
import { permissionGroups, signerLabels } from "../shared/model";

const abilityLabel: Record<string, string> = Object.fromEntries(
  permissionGroups.flatMap((g) => g.items.map((i) => [i.key, i.label])),
);
// Abilities of a rank as short chips (read ability is hidden when write is also given).
function Abilities({ permissions }: { permissions: string[] }) {
  const shown = permissions.filter((p) => !(p.endsWith(".read") && permissions.includes(p.replace(".read", ".write"))));
  if (!shown.length)
    return (
      <Typography variant="body2" color="text.secondary">
        ยังไม่มีสิทธิ์ใด
      </Typography>
    );
  return (
    <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.75 }}>
      {shown.map((p) => (
        <Chip key={p} size="small" variant="outlined" label={abilityLabel[p] || p} />
      ))}
    </Stack>
  );
}

export default function Ranks({
  user,
  onUser,
  run,
}: {
  user: any;
  onUser: (u: any) => void;
  run: (fn: () => Promise<any>) => Promise<boolean>;
}) {
  const [tab, setTab] = useState(0),
    [members, setMembers] = useState<any[]>([]),
    [ranks, setRanks] = useState<any[]>([]),
    [member, setMember] = useState<any>(null), // true = new, row = edit
    [rank, setRank] = useState<any>(null), // true = new, row = edit
    [temple, setTemple] = useState(false),
    [pick, setPick] = useState("");
  const load = async () => {
    setMembers(await store.api("/members"));
    setRanks(await store.api("/ranks"));
  };
  useEffect(() => {
    void run(load);
  }, []);
  const rankOf = (id: string) => ranks.find((r) => r.id === id);
  useEffect(() => {
    setPick(member && member !== true ? member.rank_id || "" : ranks[0]?.id || "");
  }, [member, ranks]);
  const picked = rankOf(pick);
  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}>
        <Typography variant="h3" sx={{ flex: 1 }}>
          ผู้ใช้งานและยศ
        </Typography>
        <Button variant="outlined" onClick={() => setTemple(true)}>
          ข้อมูลวัด
        </Button>
      </Stack>
      <Tabs value={tab} onChange={(_, v) => setTab(v)}>
        <Tab label={`สมาชิก (${members.filter((m) => m.active).length})`} />
        <Tab label={`ยศและสิทธิ์ (${ranks.length})`} />
        <Tab label="ใครถือยศนี้บ้าง" />
      </Tabs>

      {tab === 0 && (
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Stack direction="row" sx={{ justifyContent: "flex-end", mb: 1 }}>
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => setMember(true)}>
              เพิ่มผู้ใช้
            </Button>
          </Stack>
          <List disablePadding>
            {members.map((m) => (
              <ListItem
                key={m.id}
                divider
                sx={{ opacity: m.active ? 1 : 0.5, filter: m.active ? "none" : "grayscale(1)" }}
                secondaryAction={
                  <Tooltip title="แก้ไข">
                    <IconButton aria-label={"แก้ไข " + m.name} onClick={() => setMember(m)}>
                      <EditOutlined />
                    </IconButton>
                  </Tooltip>
                }
              >
                <ListItemAvatar>
                  <Avatar sx={{ bgcolor: "primary.light", color: "primary.dark" }}>{m.name.slice(0, 1)}</Avatar>
                </ListItemAvatar>
                <ListItemText
                  primary={m.name}
                  secondary={m.email}
                  slotProps={{ primary: { sx: { fontWeight: 500 } } }}
                />
                <Chip
                  sx={{ mr: 5 }}
                  label={m.active ? m.rank_name || "ยังไม่มียศ" : "ปิดใช้งาน"}
                  color={m.active ? "primary" : "default"}
                  variant={m.active ? "filled" : "outlined"}
                />
              </ListItem>
            ))}
          </List>
        </Paper>
      )}

      {tab === 1 && (
        <>
          <Stack direction="row" sx={{ justifyContent: "flex-end" }}>
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => setRank(true)}>
              เพิ่มยศ
            </Button>
          </Stack>
          <Grid container spacing={2}>
            {ranks.map((r) => (
              <Grid key={r.id} size={{ xs: 12, md: 6 }}>
                <Card sx={{ height: "100%", display: "flex", flexDirection: "column" }}>
                  <CardContent sx={{ flex: 1 }}>
                    <Stack direction="row" sx={{ alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                      <Typography variant="h4" sx={{ flex: 1 }}>
                        {r.name}
                      </Typography>
                      {r.signer && <Chip size="small" color="primary" label={"ลงนามเป็น" + signerLabels[r.signer]} />}
                      <Chip size="small" label={r.members + " คน"} />
                    </Stack>
                    {r.description && (
                      <Typography variant="body2" color="text.secondary" sx={{ my: 1 }}>
                        {r.description}
                      </Typography>
                    )}
                    <Typography variant="subtitle2" sx={{ mt: 1.5, mb: 0.75 }}>
                      ทำอะไรได้บ้าง
                    </Typography>
                    <Abilities permissions={r.permissions} />
                  </CardContent>
                  <CardActions sx={{ justifyContent: "flex-end" }}>
                    <Tooltip title="แก้ไขยศ">
                      <IconButton aria-label={"แก้ไขยศ " + r.name} onClick={() => setRank(r)}>
                        <EditOutlined />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="ลบยศ">
                      <IconButton
                        color="error"
                        aria-label={"ลบยศ " + r.name}
                        onClick={async () => {
                          if (!(await confirmDialog("ลบยศนี้?", { text: r.name, confirmText: "ลบ", danger: true }))) return;
                          void run(async () => {
                            await store.api("/ranks/" + r.id, { method: "DELETE" });
                            await load();
                            void notify("ลบยศแล้ว");
                          });
                        }}
                      >
                        <DeleteOutlined />
                      </IconButton>
                    </Tooltip>
                  </CardActions>
                </Card>
              </Grid>
            ))}
          </Grid>
        </>
      )}

      {tab === 2 && (
        <Stack spacing={2}>
          {ranks.map((r) => {
            const holders = members.filter((m) => m.rank_id === r.id);
            return (
              <Paper key={r.id} variant="outlined" sx={{ p: 2 }}>
                <Stack direction="row" sx={{ alignItems: "center", gap: 1, mb: 1, flexWrap: "wrap" }}>
                  <Typography variant="h4" sx={{ flex: 1 }}>
                    {r.name}
                  </Typography>
                  <Chip size="small" label={holders.filter((m) => m.active).length + " คน"} />
                </Stack>
                {holders.length ? (
                  <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
                    {holders.map((m) => (
                      <Chip
                        key={m.id}
                        avatar={<Avatar>{m.name.slice(0, 1)}</Avatar>}
                        label={m.name}
                        onClick={() => setMember(m)}
                        variant={m.active ? "filled" : "outlined"}
                        sx={m.active ? undefined : { opacity: 0.5, filter: "grayscale(1)" }}
                      />
                    ))}
                  </Stack>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    ยังไม่มีผู้ถือยศนี้
                  </Typography>
                )}
              </Paper>
            );
          })}
        </Stack>
      )}

      {member && (
        <Modal title={member === true ? "เพิ่มผู้ใช้" : "แก้ไขผู้ใช้"} narrow onClose={() => setMember(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const edit = member !== true ? member : null;
              const body: any = {
                name: String(f.get("name")),
                password: String(f.get("password") || ""),
                rank_id: pick,
              };
              if (edit) body.active = edit.id === user.id ? true : f.get("active") === "on";
              else body.email = String(f.get("email"));
              void run(async () => {
                await store.api(edit ? "/members/" + edit.id : "/members", {
                  method: edit ? "PUT" : "POST",
                  body: JSON.stringify(body),
                });
                await load();
              }).then((ok) => ok && setMember(null));
            }}
          >
            <TextField label="ชื่อผู้ใช้" name="name" required autoFocus defaultValue={member === true ? "" : member.name} />
            {member === true ? (
              <TextField label="อีเมล" name="email" type="email" required />
            ) : (
              <Typography color="text.secondary">{member.email}</Typography>
            )}
            <TextField
              label={member === true ? "รหัสผ่านเริ่มต้น (อย่างน้อย 12 ตัวอักษร)" : "ตั้งรหัสผ่านใหม่ (เว้นว่างถ้าไม่เปลี่ยน)"}
              name="password"
              type="password"
              required={member === true}
              autoComplete="new-password"
              slotProps={{ htmlInput: { minLength: 12 } }}
            />
            <TextField
              select
              label="ยศ"
              value={pick}
              onChange={(e) => setPick(e.target.value)}
              slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
            >
              {ranks.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </TextField>
            {picked && (
              <Paper variant="outlined" sx={{ p: 1.5 }}>
                <Typography variant="subtitle2" sx={{ mb: 0.75 }}>
                  ยศนี้ทำอะไรได้บ้าง
                </Typography>
                <Abilities permissions={picked.permissions} />
              </Paper>
            )}
            {member !== true && member.id !== user.id && (
              <FormControlLabel control={<Checkbox name="active" defaultChecked={member.active} />} label="เปิดใช้งานบัญชีนี้" />
            )}
            <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
              <Button onClick={() => setMember(null)}>ยกเลิก</Button>
              <Button type="submit" variant="contained" disabled={!pick}>
                {member === true ? "เพิ่มผู้ใช้" : "บันทึก"}
              </Button>
            </Stack>
          </form>
        </Modal>
      )}

      {rank && <RankDialog rank={rank} run={run} onClose={() => setRank(null)} onSaved={load} />}

      {temple && (
        <Modal title="ข้อมูลทั่วไปของวัด" narrow onClose={() => setTemple(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void run(async () => {
                const r = await store.api("/temple", {
                  method: "PUT",
                  body: JSON.stringify(Object.fromEntries(f.entries())),
                });
                onUser({ ...user, ...r });
              }).then((ok) => ok && setTemple(false));
            }}
          >
            <TextField label="ชื่อวัด" name="name" required autoFocus defaultValue={user.temple_name} />
            <TextField label="ที่อยู่" name="address" defaultValue={user.temple_profile?.address || ""} />
            <TextField label="เบอร์โทร" name="phone" defaultValue={user.temple_profile?.phone || ""} />
            <TextField label="ชื่อเจ้าอาวาส" name="abbot_name" defaultValue={user.temple_profile?.abbot_name || ""} />
            <TextField label="ชื่อไวยาวัจกร" name="treasurer_name" defaultValue={user.temple_profile?.treasurer_name || ""} />
            <TextField
              label="ข้อความต้อนรับ (หน้าเข้าสู่ระบบ)"
              name="welcome"
              placeholder="ยินดีต้อนรับ"
              defaultValue={user.temple_profile?.welcome || ""}
              slotProps={{ htmlInput: { maxLength: 200 } }}
            />
            <TextField
              label="ข้อความวิ่งประกาศ (แสดงด้านบนของระบบ เว้นว่างถ้าไม่ต้องการ)"
              name="announcement"
              multiline
              minRows={2}
              defaultValue={user.temple_profile?.announcement || ""}
              slotProps={{ htmlInput: { maxLength: 500 } }}
            />
            <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
              <Button onClick={() => setTemple(false)}>ยกเลิก</Button>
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

function RankDialog({
  rank,
  run,
  onClose,
  onSaved,
}: {
  rank: any;
  run: (fn: () => Promise<any>) => Promise<boolean>;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const edit = rank !== true ? rank : null;
  const [perms, setPerms] = useState<string[]>(edit ? edit.permissions : []);
  const toggle = (k: string, on: boolean) => {
    let next = on ? [...perms, k] : perms.filter((p) => p !== k);
    // writing implies reading
    if (on && k.endsWith(".write") && !next.includes(k.replace(".write", ".read"))) next.push(k.replace(".write", ".read"));
    if (!on && k.endsWith(".read")) next = next.filter((p) => p !== k.replace(".read", ".write"));
    setPerms(next);
  };
  return (
    <Modal title={edit ? "แก้ไขยศ: " + edit.name : "เพิ่มยศ"} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const body = {
            name: String(f.get("name")),
            description: String(f.get("description") || ""),
            permissions: perms,
            signer: String(f.get("signer") || "") || null,
          };
          void run(async () => {
            await store.api(edit ? "/ranks/" + edit.id : "/ranks", {
              method: edit ? "PUT" : "POST",
              body: JSON.stringify(body),
            });
            await onSaved();
          }).then((ok) => ok && onClose());
        }}
      >
        <TextField label="ชื่อยศ" name="name" required autoFocus defaultValue={edit?.name || ""} />
        <TextField label="คำอธิบาย" name="description" defaultValue={edit?.description || ""} />
        <Box>
          <Typography variant="subtitle1" sx={{ mb: 1 }}>
            ยศนี้ทำอะไรได้บ้าง
          </Typography>
          <Stack spacing={2}>
            {permissionGroups.map((g) => (
              <Paper key={g.title} variant="outlined" sx={{ p: 1.5 }}>
                <Typography variant="subtitle2">{g.title}</Typography>
                <FormGroup>
                  {g.items.map((i) => (
                    <Box key={i.key}>
                      <FormControlLabel
                        control={<Checkbox checked={perms.includes(i.key)} onChange={(e) => toggle(i.key, e.target.checked)} />}
                        label={i.label}
                      />
                      <FormHelperText sx={{ mt: -0.75, ml: 4 }}>{i.hint}</FormHelperText>
                    </Box>
                  ))}
                </FormGroup>
              </Paper>
            ))}
          </Stack>
        </Box>
        <TextField
          select
          label="ผู้ลงนามการเงิน (ถอนเงินต้องลงนาม 2 ใน 3 คน)"
          name="signer"
          defaultValue={edit?.signer || ""}
          slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
        >
          <option value="">ไม่ใช่ผู้ลงนาม</option>
          <option value="abbot">ลงนามในฐานะเจ้าอาวาส</option>
          <option value="treasurer">ลงนามในฐานะไวยาวัจกร</option>
          <option value="delegate">ลงนามในฐานะผู้ที่เจ้าอาวาสมอบหมาย</option>
        </TextField>
        {edit && edit.members > 0 && (
          <Alert severity="info">มีสมาชิก {edit.members} คนถือยศนี้ เมื่อบันทึกแล้วเขาต้องเข้าสู่ระบบใหม่เพื่อใช้สิทธิ์ใหม่</Alert>
        )}
        <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
          <Button onClick={onClose}>ยกเลิก</Button>
          <Button type="submit" variant="contained">
            บันทึก
          </Button>
        </Stack>
      </form>
    </Modal>
  );
}
