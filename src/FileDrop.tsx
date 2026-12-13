import { useEffect, useRef, useState } from "react";
import { Alert, Box, Chip, Stack, Typography } from "@mui/material";
import CancelIcon from "@mui/icons-material/Cancel";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";

const size = (n: number) =>
  n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.ceil(n / 1024) + " KB";
const accepted = (f: File, accept?: string) => {
  if (!accept) return true;
  return accept.split(",").some((a) => {
    a = a.trim();
    if (a.endsWith("/*")) return f.type.startsWith(a.slice(0, -1));
    if (a.startsWith(".")) return f.name.toLowerCase().endsWith(a);
    return f.type === a;
  });
};
// One big drag-and-drop area used for every file upload in the app.
// It keeps a real hidden <input type="file"> so plain <form> + FormData still works.
export default function FileDrop({
  name,
  accept,
  multiple,
  required,
  instant,
  label,
  onFiles,
}: {
  name?: string;
  accept?: string;
  multiple?: boolean;
  required?: boolean;
  /** Hand the files over straight away and clear the area (no form to submit). */
  instant?: boolean;
  label?: string;
  onFiles?: (files: File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [over, setOver] = useState(false);
  const [bad, setBad] = useState("");
  const apply = (list: File[]) => {
    const dt = new DataTransfer();
    list.forEach((f) => dt.items.add(f));
    if (input.current) input.current.files = dt.files;
    setFiles(instant ? [] : list);
    if (instant && input.current) input.current.value = "";
    onFiles?.(list);
  };
  const take = (incoming: File[]) => {
    const ok = incoming.filter((f) => accepted(f, accept));
    setBad(
      ok.length < incoming.length ? "ไฟล์บางไฟล์เป็นชนิดที่ไม่รองรับ จึงไม่ถูกเลือก" : "",
    );
    if (!ok.length) return;
    apply(multiple ? [...(instant ? [] : files), ...ok] : [ok[0]]);
  };
  useEffect(() => {
    const form = input.current?.form;
    const reset = () => {
      setFiles([]);
      setBad("");
    };
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, []);
  return (
    <Box
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(Array.from(e.dataTransfer.files));
      }}
      onClick={() => input.current?.click()}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          input.current?.click();
        }
      }}
      sx={{
        position: "relative",
        border: 2,
        borderStyle: "dashed",
        borderColor: over || files.length ? "primary.main" : "divider",
        bgcolor: over ? "action.hover" : "background.paper",
        borderRadius: 2,
        p: { xs: 2, sm: 3 },
        textAlign: "center",
        cursor: "pointer",
        transition: "border-color .15s, background-color .15s",
        "&:hover, &:focus-visible": { borderColor: "primary.main", bgcolor: "action.hover" },
        outline: "none",
      }}
    >
      <input
        ref={input}
        name={name}
        type="file"
        accept={accept}
        multiple={multiple}
        required={required}
        tabIndex={-1}
        style={{
          position: "absolute",
          left: "50%",
          bottom: 0,
          width: 1,
          height: 1,
          opacity: 0,
          pointerEvents: "none",
        }}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => take(Array.from(e.target.files || []))}
      />
      <Stack spacing={0.5} sx={{ alignItems: "center" }}>
        <CloudUploadIcon color="primary" sx={{ fontSize: 48 }} />
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          {label || "ลากไฟล์มาวางที่นี่"}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          หรือคลิกเพื่อเลือกไฟล์
        </Typography>
        {files.length > 0 && (
          <Stack
            direction="row"
            useFlexGap
            spacing={1}
            sx={{ pt: 1, maxWidth: "100%", flexWrap: "wrap", justifyContent: "center" }}
            onClick={(e) => e.stopPropagation()}
          >
            {files.map((f, i) => (
              <Chip
                key={f.name + i}
                label={`${f.name} (${size(f.size)})`}
                onDelete={() => apply(files.filter((_, j) => j !== i))}
                deleteIcon={<CancelIcon titleAccess="เอาออก" />}
                sx={{ maxWidth: "100%" }}
              />
            ))}
          </Stack>
        )}
        {bad && (
          <Alert severity="warning" sx={{ mt: 1 }} onClick={(e) => e.stopPropagation()}>
            {bad}
          </Alert>
        )}
      </Stack>
    </Box>
  );
}
