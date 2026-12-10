import Swal from "sweetalert2";

const base = {
  confirmButtonColor: "#8a6208",
  cancelButtonColor: "#64748b",
  cancelButtonText: "ยกเลิก",
  reverseButtons: true,
};
export async function confirmDialog(
  title: string,
  opts: { text?: string; confirmText?: string; danger?: boolean } = {},
) {
  const r = await Swal.fire({
    ...base,
    title,
    text: opts.text,
    icon: opts.danger ? "warning" : "question",
    showCancelButton: true,
    confirmButtonText: opts.confirmText || "ตกลง",
    confirmButtonColor: opts.danger ? "#dc2626" : base.confirmButtonColor,
    focusCancel: !!opts.danger,
  });
  return r.isConfirmed;
}
// Resolves to the text typed (may be empty) or null when cancelled.
export async function promptDialog(title: string, placeholder = "") {
  const r = await Swal.fire({
    ...base,
    title,
    input: "text",
    inputPlaceholder: placeholder,
    showCancelButton: true,
    confirmButtonText: "ตกลง",
  });
  return r.isConfirmed ? String(r.value ?? "") : null;
}
export const notify = (title: string, icon: "success" | "error" | "info" = "success") =>
  Swal.fire({
    toast: true,
    position: "top-end",
    icon,
    title,
    showConfirmButton: false,
    timer: icon === "error" ? 6000 : 2500,
    timerProgressBar: true,
  });
