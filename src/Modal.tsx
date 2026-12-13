import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogTitle, useMediaQuery, useTheme } from "@mui/material";

// Shared dialog for every add / edit action; full screen on phones.
export default function Modal({
  title,
  onClose,
  narrow,
  children,
}: {
  title: string;
  onClose: () => void;
  narrow?: boolean;
  children: ReactNode;
}) {
  const full = useMediaQuery(useTheme().breakpoints.down("sm"));
  return (
    <Dialog open onClose={onClose} fullScreen={full} maxWidth={narrow ? "xs" : "md"} fullWidth scroll="paper">
      <DialogTitle>{title}</DialogTitle>
      <DialogContent dividers sx={{ "& form": { display: "grid", gap: 2, pt: 1 } }}>{children}</DialogContent>
    </Dialog>
  );
}
