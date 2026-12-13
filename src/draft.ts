import { useEffect, useRef, useState } from "react";
import { confirmDialog, leaveDialog, notify } from "./dialog";

// Drafts of big forms are kept in this browser only (localStorage), per user and form.
const key = (k: string) => "watpa-draft:" + k;
export const draftStore = {
  get<T>(k: string): T | null {
    try {
      const v = localStorage.getItem(key(k));
      return v ? (JSON.parse(v) as T) : null;
    } catch {
      return null;
    }
  },
  set(k: string, v: unknown) {
    localStorage.setItem(key(k), JSON.stringify(v));
  },
  clear(k: string) {
    localStorage.removeItem(key(k));
  },
};

/**
 * State for a big form with draft handling.
 *  - starts from the saved draft (if any) instead of `initial`
 *  - `dirty` is true once the values differ from what the form started with
 *  - `leave(onClose)` asks save draft / discard / keep editing when dirty
 *  - `done()` clears the draft after a successful save
 * Pass `draftKey = null` to turn drafts off (e.g. when editing an existing record).
 */
export function useDraft<T>(draftKey: string | null, initial: T) {
  const saved = draftKey ? draftStore.get<T>(draftKey) : null;
  const [value, setValue] = useState<T>(saved ?? initial);
  const [restored, setRestored] = useState(!!saved);
  const base = useRef(JSON.stringify(saved ?? initial));
  const dirty = JSON.stringify(value) !== base.current;
  // Warn if the tab is closed or reloaded with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [dirty]);
  const leave = async (onClose: () => void) => {
    if (!dirty) return onClose();
    if (!draftKey) {
      // editing an existing record: nothing is kept as a draft, so just confirm
      const ok = await confirmDialog("ทิ้งการแก้ไขที่ยังไม่ได้บันทึก?", {
        text: "ข้อมูลที่แก้ไขจะหายไป",
        confirmText: "ทิ้งการแก้ไข",
        danger: true,
      });
      return ok ? onClose() : undefined;
    }
    const r = await leaveDialog();
    if (r === "save") {
      draftStore.set(draftKey, value);
      void notify("บันทึกแบบร่างแล้ว");
      onClose();
    } else if (r === "discard") {
      draftStore.clear(draftKey);
      onClose();
    }
  };
  return {
    value,
    setValue,
    dirty,
    restored,
    leave,
    discardRestored: () => {
      if (draftKey) draftStore.clear(draftKey);
      setValue(initial);
      base.current = JSON.stringify(initial);
      setRestored(false);
    },
    // Make `v` the new starting point (e.g. the values the server stored after saving).
    reset: (v: T) => {
      setValue(v);
      base.current = JSON.stringify(v);
      setRestored(false);
    },
    done: () => {
      if (draftKey) draftStore.clear(draftKey);
    },
  };
}
