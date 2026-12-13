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
  Switch,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import Grid from "@mui/material/Grid";
import AddIcon from "@mui/icons-material/Add";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import DeleteOutlined from "@mui/icons-material/DeleteOutlined";
import EditOutlined from "@mui/icons-material/EditOutlined";
import Modal from "./Modal";
import { confirmDialog, notify } from "./dialog";
import * as store from "./store";
import { useDraft } from "./draft";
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

const SHOWN = 4;
// Holders of a rank as chips; when there are many, the rest collapse into "+ n คน".
function Holders({ people, onOpen }: { people: any[]; onOpen: (m: any) => void }) {
  const [all, setAll] = useState(false);
  if (!people.length)
    return (
      <Typography variant="body2" color="text.secondary">
        ยังไม่มีผู้ถือบทบาทนี้
      </Typography>
    );
  const list = all ? people : people.slice(0, SHOWN);
  return (
    <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.75 }}>
      {list.map((m) => (
        <Chip
          key={m.id}
          size="small"
          avatar={<Avatar>{m.name.slice(0, 1)}</Avatar>}
          label={m.name}
          onClick={() => onOpen(m)}
          variant={m.active ? "filled" : "outlined"}
          sx={m.active ? undefined : { opacity: 0.5, filter: "grayscale(1)" }}
        />
      ))}
      {people.length > SHOWN && (
        <Chip
          size="small"
          color="primary"
          variant="outlined"
          label={all ? "ย่อ" : `+ ${people.length - SHOWN} คน`}
          onClick={() => setAll(!all)}
        />
      )}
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
  if (rank) return <RankForm rank={rank} user={user} run={run} onClose={() => setRank(null)} onSaved={load} />;
  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}>
        <Typography variant="h3" sx={{ flex: 1 }}>
          ผู้ใช้งานและบทบาท
        </Typography>
      </Stack>
      <Tabs value={tab} onChange={(_, v) => setTab(v)}>
        <Tab label={`สมาชิก (${members.filter((m) => m.active).length})`} />
        <Tab label={`บทบาทและสิทธิ์ (${ranks.length})`} />
        <Tab label="ข้อมูลวัด" />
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
                  label={m.active ? m.rank_name || "ยังไม่มีบทบาท" : "ปิดใช้งาน"}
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
              เพิ่มบทบาท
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
                    <Typography variant="subtitle2" sx={{ mt: 1.5, mb: 0.75 }}>
                      ผู้ถือบทบาทนี้
                    </Typography>
                    <Holders
                      people={members.filter((m) => m.rank_id === r.id)}
                      onOpen={setMember}
                    />
                  </CardContent>
                  <CardActions sx={{ justifyContent: "flex-end" }}>
                    <Tooltip title="แก้ไขบทบาท">
                      <IconButton aria-label={"แก้ไขบทบาท " + r.name} onClick={() => setRank(r)}>
                        <EditOutlined />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="ลบบทบาท">
                      <IconButton
                        color="error"
                        aria-label={"ลบบทบาท " + r.name}
                        onClick={async () => {
                          if (!(await confirmDialog("ลบบทบาทนี้?", { text: r.name, confirmText: "ลบ", danger: true }))) return;
                          void run(async () => {
                            await store.api("/ranks/" + r.id, { method: "DELETE" });
                            await load();
                            void notify("ลบบทบาทแล้ว");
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
              label="บทบาท"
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
                  บทบาทนี้ทำอะไรได้บ้าง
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

      {tab === 2 && <TempleForm user={user} onUser={onUser} run={run} />}
    </Stack>
  );
}

function RankForm({
  rank,
  user,
  run,
  onClose,
  onSaved,
}: {
  rank: any;
  user: any;
  run: (fn: () => Promise<any>) => Promise<boolean>;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const edit = rank !== true ? rank : null;
  const dr = useDraft<{ name: string; description: string; signer: string; perms: string[] }>(
    edit ? null : "rank:" + user.id,
    {
      name: edit?.name || "",
      description: edit?.description || "",
      signer: edit?.signer || "",
      perms: edit ? edit.permissions : [],
    },
  );
  const v = dr.value;
  const set = (patch: Partial<typeof v>) => dr.setValue({ ...v, ...patch });
  const toggle = (k: string, on: boolean) => {
    let next = on ? [...v.perms, k] : v.perms.filter((p) => p !== k);
    // writing implies reading
    if (on && k.endsWith(".write") && !next.includes(k.replace(".write", ".read"))) next.push(k.replace(".write", ".read"));
    if (!on && k.endsWith(".read")) next = next.filter((p) => p !== k.replace(".read", ".write"));
    set({ perms: next });
  };
  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Stack direction="row" sx={{ alignItems: "center", gap: 1, mb: 2 }}>
        <IconButton aria-label="กลับ" onClick={() => void dr.leave(onClose)}>
          <ArrowBackIcon />
        </IconButton>
        <Typography variant="h3">{edit ? "แก้ไขบทบาท: " + edit.name : "เพิ่มบทบาท"}</Typography>
      </Stack>
      {dr.restored && (
        <Alert severity="info" sx={{ mb: 2 }} action={<Button onClick={dr.discardRestored}>ทิ้งแบบร่าง</Button>}>
          กำลังใช้แบบร่างที่บันทึกไว้
        </Alert>
      )}
      <form
        style={{ display: "grid", gap: 16 }}
        onSubmit={(e) => {
          e.preventDefault();
          const body = {
            name: v.name,
            description: v.description,
            permissions: v.perms,
            signer: v.signer || null,
          };
          void run(async () => {
            await store.api(edit ? "/ranks/" + edit.id : "/ranks", {
              method: edit ? "PUT" : "POST",
              body: JSON.stringify(body),
            });
            await onSaved();
          }).then((ok) => {
            if (ok) {
              dr.done();
              onClose();
            }
          });
        }}
      >
        <TextField label="ชื่อบทบาท" required autoFocus value={v.name} onChange={(e) => set({ name: e.target.value })} />
        <TextField label="คำอธิบาย" value={v.description} onChange={(e) => set({ description: e.target.value })} />
        <Box>
          <Typography variant="subtitle1" sx={{ mb: 1 }}>
            บทบาทนี้ทำอะไรได้บ้าง
          </Typography>
          <Grid container spacing={2}>
            {permissionGroups.map((g) => (
              <Grid key={g.title} size={{ xs: 12, md: 6 }}>
                <Paper variant="outlined" sx={{ p: 1.5, height: "100%" }}>
                  <Typography variant="subtitle2">{g.title}</Typography>
                  <FormGroup>
                    {g.items.map((i) => (
                      <Box key={i.key}>
                        <FormControlLabel
                          control={<Checkbox checked={v.perms.includes(i.key)} onChange={(e) => toggle(i.key, e.target.checked)} />}
                          label={i.label}
                        />
                        <FormHelperText sx={{ mt: -0.75, ml: 4 }}>{i.hint}</FormHelperText>
                      </Box>
                    ))}
                  </FormGroup>
                </Paper>
              </Grid>
            ))}
          </Grid>
        </Box>
        <TextField
          select
          label="ผู้ลงนามการเงิน (ถอนเงินต้องลงนาม 2 ใน 3 คน)"
          value={v.signer}
          onChange={(e) => set({ signer: e.target.value })}
          slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
        >
          <option value="">ไม่ใช่ผู้ลงนาม</option>
          <option value="abbot">ลงนามในฐานะเจ้าอาวาส</option>
          <option value="treasurer">ลงนามในฐานะไวยาวัจกร</option>
          <option value="delegate">ลงนามในฐานะผู้ที่เจ้าอาวาสมอบหมาย</option>
        </TextField>
        {edit && edit.members > 0 && (
          <Alert severity="info">มีสมาชิก {edit.members} คนถือบทบาทนี้ เมื่อบันทึกแล้วเขาต้องเข้าสู่ระบบใหม่เพื่อใช้สิทธิ์ใหม่</Alert>
        )}
        <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
          <Button onClick={() => void dr.leave(onClose)}>ยกเลิก</Button>
          <Button type="submit" variant="contained">
            บันทึก
          </Button>
        </Stack>
      </form>
    </Paper>
  );
}

// General information about the temple, as an in-page form.
function TempleForm({ user, onUser, run }: { user: any; onUser: (u: any) => void; run: (fn: () => Promise<any>) => Promise<boolean> }) {
  const p = user.temple_profile || {};
  const initial = {
    name: user.temple_name || "",
    address: p.address || "",
    phone: p.phone || "",
    abbot_name: p.abbot_name || "",
    treasurer_name: p.treasurer_name || "",
    welcome: p.welcome || "",
    announcement: p.announcement || "",
    announcement_on: !!p.announcement_on,
  };
  const dr = useDraft<typeof initial>(null, initial);
  const v = dr.value;
  const set = (patch: Partial<typeof v>) => dr.setValue({ ...v, ...patch });
  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Typography variant="h4" sx={{ mb: 2 }}>
        ข้อมูลทั่วไปของวัด
      </Typography>
      <form
        style={{ display: "grid", gap: 16, maxWidth: 640 }}
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            const r = await store.api("/temple", { method: "PUT", body: JSON.stringify(v) });
            onUser({ ...user, ...r });
            // Show exactly what the server stored (it trims text) and treat it as the current data.
            const q = r.temple_profile || {};
            dr.reset({
              name: r.temple_name || "",
              address: q.address || "",
              phone: q.phone || "",
              abbot_name: q.abbot_name || "",
              treasurer_name: q.treasurer_name || "",
              welcome: q.welcome || "",
              announcement: q.announcement || "",
              announcement_on: !!q.announcement_on,
            });
          }).then((ok) => ok && void notify("บันทึกข้อมูลวัดแล้ว"));
        }}
      >
        <TextField label="ชื่อวัด" required value={v.name} onChange={(e) => set({ name: e.target.value })} />
        <TextField label="ที่อยู่" value={v.address} onChange={(e) => set({ address: e.target.value })} />
        <TextField label="เบอร์โทร" value={v.phone} onChange={(e) => set({ phone: e.target.value })} />
        <TextField label="ชื่อเจ้าอาวาส" value={v.abbot_name} onChange={(e) => set({ abbot_name: e.target.value })} />
        <TextField label="ชื่อไวยาวัจกร" value={v.treasurer_name} onChange={(e) => set({ treasurer_name: e.target.value })} />
        <TextField
          label="ข้อความต้อนรับ (หน้าเข้าสู่ระบบ)"
          placeholder="ยินดีต้อนรับ"
          value={v.welcome}
          onChange={(e) => set({ welcome: e.target.value })}
          slotProps={{ htmlInput: { maxLength: 200 } }}
        />
        <Paper variant="outlined" sx={{ p: 2, display: "grid", gap: 1.5 }}>
          <FormControlLabel
            control={<Switch checked={v.announcement_on} onChange={(e) => set({ announcement_on: e.target.checked })} />}
            label="แสดงข้อความประกาศด้านบนของระบบ"
          />
          <TextField
            label="ข้อความประกาศ"
            multiline
            minRows={2}
            disabled={!v.announcement_on}
            value={v.announcement}
            onChange={(e) => set({ announcement: e.target.value })}
            slotProps={{ htmlInput: { maxLength: 500 } }}
          />
        </Paper>
        <Stack direction="row" sx={{ justifyContent: "flex-end" }}>
          <Button type="submit" variant="contained" disabled={!dr.dirty}>
            บันทึก
          </Button>
        </Stack>
      </form>
    </Paper>
  );
}
