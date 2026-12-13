import { Box } from "@mui/material";

// Announcement banner shown at the top of every page (static text).
export default function Marquee({ text }: { text: string }) {
  if (!text.trim()) return null;
  return (
    <Box
      role="status"
      aria-label="ประกาศ"
      sx={{
        bgcolor: "primary.light",
        color: "primary.dark",
        px: 2,
        py: 1.25,
        fontWeight: 500,
        whiteSpace: "pre-wrap",
        overflowWrap: "anywhere",
      }}
    >
      {text}
    </Box>
  );
}
