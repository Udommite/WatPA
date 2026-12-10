import { useEffect, useRef, useState } from "react";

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
    <div
      className={"drop" + (over ? " over" : "") + (files.length ? " has" : "")}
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
    >
      <input
        ref={input}
        name={name}
        type="file"
        accept={accept}
        multiple={multiple}
        required={required}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => take(Array.from(e.target.files || []))}
      />
      <strong>{label || "ลากไฟล์มาวางที่นี่"}</strong>
      <span>หรือคลิกเพื่อเลือกไฟล์</span>
      {files.length > 0 && (
        <ul onClick={(e) => e.stopPropagation()}>
          {files.map((f, i) => (
            <li key={f.name + i}>
              {f.name} ({size(f.size)})
              <button
                type="button"
                onClick={() => apply(files.filter((_, j) => j !== i))}
              >
                เอาออก
              </button>
            </li>
          ))}
        </ul>
      )}
      {bad && <em>{bad}</em>}
    </div>
  );
}
