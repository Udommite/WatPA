import { Box } from "@mui/material";
import { keyframes } from "@mui/system";

const scroll = keyframes`
  from { transform: translateX(100%); }
  to { transform: translateX(-100%); }
`;
// Scrolling announcement bar; it pauses while the pointer is over it (or it has focus).
export default function Marquee({ text }: { text: string }) {
  if (!text.trim()) return null;
  return (
    <Box
      role="marquee"
      aria-label="ประกาศ"
      tabIndex={0}
      sx={{
        overflow: "hidden",
        whiteSpace: "nowrap",
        bgcolor: "primary.light",
        color: "primary.dark",
        py: 1,
        "&:hover span, &:focus span": { animationPlayState: "paused" },
        "@media (prefers-reduced-motion: reduce)": { "& span": { animation: "none", transform: "none" } },
      }}
    >
      <Box
        component="span"
        sx={{
          display: "inline-block",
          paddingLeft: "100%",
          animation: `${scroll} ${Math.max(15, text.length * 0.35)}s linear infinite`,
          fontWeight: 500,
        }}
      >
        {text}
      </Box>
    </Box>
  );
}
