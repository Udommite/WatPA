import { createRoot } from "react-dom/client";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Snackbar,
  TextField,
  ThemeProvider,
} from "@mui/material";
import { useState } from "react";
import { theme } from "./theme";

// Imperative Material dialogs with the same API the app has always used.
function mount<T>(render: (done: (v: T) => void) => React.ReactElement): Promise<T> {
  return new Promise((resolve) => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    const done = (v: T) => {
      resolve(v);
      setTimeout(() => {
        root.unmount();
        host.remove();
      }, 300);
    };
    root.render(<ThemeProvider theme={theme}>{render(done)}</ThemeProvider>);
  });
}
function Confirm({
  title,
  text,
  confirmText,
  danger,
  done,
}: {
  title: string;
  text?: string;
  confirmText: string;
  danger?: boolean;
  done: (v: boolean) => void;
}) {
  const [open, setOpen] = useState(true);
  const close = (v: boolean) => {
    setOpen(false);
    done(v);
  };
  return (
    <Dialog open={open} onClose={() => close(false)} maxWidth="xs" fullWidth>
      <DialogTitle>{title}</DialogTitle>
      {text && (
        <DialogContent>
          <DialogContentText>{text}</DialogContentText>
        </DialogContent>
      )}
      <DialogActions>
        <Button autoFocus={!!danger} onClick={() => close(false)}>
          ยกเลิก
        </Button>
        <Button
          variant="contained"
          color={danger ? "error" : "primary"}
          onClick={() => close(true)}
        >
          {confirmText}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
export const confirmDialog = (
  title: string,
  opts: { text?: string; confirmText?: string; danger?: boolean } = {},
) =>
  mount<boolean>((done) => (
    <Confirm title={title} text={opts.text} confirmText={opts.confirmText || "ตกลง"} danger={opts.danger} done={done} />
  ));
function Prompt({
  title,
  placeholder,
  done,
}: {
  title: string;
  placeholder: string;
  done: (v: string | null) => void;
}) {
  const [open, setOpen] = useState(true),
    [v, setV] = useState("");
  const close = (r: string | null) => {
    setOpen(false);
    done(r);
  };
  return (
    <Dialog open={open} onClose={() => close(null)} maxWidth="xs" fullWidth>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          close(v);
        }}
      >
        <DialogTitle>{title}</DialogTitle>
        <DialogContent>
          <TextField autoFocus placeholder={placeholder} value={v} onChange={(e) => setV(e.target.value)} sx={{ mt: 1 }} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => close(null)}>ยกเลิก</Button>
          <Button type="submit" variant="contained">
            ตกลง
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
// Resolves to the text typed (may be empty) or null when cancelled.
export const promptDialog = (title: string, placeholder = "") =>
  mount<string | null>((done) => <Prompt title={title} placeholder={placeholder} done={done} />);
function Toast({
  title,
  icon,
  done,
}: {
  title: string;
  icon: "success" | "error" | "info";
  done: (v: void) => void;
}) {
  const [open, setOpen] = useState(true);
  return (
    <Snackbar
      open={open}
      autoHideDuration={icon === "error" ? 6000 : 2500}
      onClose={() => {
        setOpen(false);
        done();
      }}
      anchorOrigin={{ vertical: "top", horizontal: "right" }}
    >
      <Alert severity={icon} variant="filled" onClose={() => { setOpen(false); done(); }}>
        {title}
      </Alert>
    </Snackbar>
  );
}
export const notify = (title: string, icon: "success" | "error" | "info" = "success") =>
  mount<void>((done) => <Toast title={title} icon={icon} done={done} />);

// Leaving a big form with unsaved changes: save a draft, discard it, or keep editing.
function Leave({ done }: { done: (v: "save" | "discard" | "stay") => void }) {
  const [open, setOpen] = useState(true);
  const close = (v: "save" | "discard" | "stay") => {
    setOpen(false);
    done(v);
  };
  return (
    <Dialog open={open} onClose={() => close("stay")} maxWidth="xs" fullWidth>
      <DialogTitle>ข้อมูลที่กรอกยังไม่ได้บันทึก</DialogTitle>
      <DialogContent>
        <DialogContentText>จะบันทึกเป็นแบบร่างไว้กลับมาแก้ต่อ หรือทิ้งแบบร่างนี้?</DialogContentText>
      </DialogContent>
      <DialogActions sx={{ flexWrap: "wrap", gap: 1 }}>
        <Button autoFocus onClick={() => close("stay")}>
          กลับไปแก้ต่อ
        </Button>
        <Button color="error" onClick={() => close("discard")}>
          ทิ้งแบบร่าง
        </Button>
        <Button variant="contained" onClick={() => close("save")}>
          บันทึกแบบร่าง
        </Button>
      </DialogActions>
    </Dialog>
  );
}
export const leaveDialog = () => mount<"save" | "discard" | "stay">((done) => <Leave done={done} />);
