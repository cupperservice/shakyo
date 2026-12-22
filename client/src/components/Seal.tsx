import Box from "@mui/material/Box";
import { MINCHO } from "@/lib/washi";

/** 朱印の「写」。ロゴに使う（size は一辺の px） */
export default function Seal({ size = 32 }: { size?: number }) {
  return (
    <Box
      aria-hidden
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        border: `${Math.max(2, size / 16)}px solid`,
        borderColor: "secondary.main",
        borderRadius: `${size / 8}px`,
        color: "secondary.main",
        fontFamily: MINCHO,
        fontWeight: 700,
        fontSize: size * 0.53,
        lineHeight: 1,
        display: "grid",
        placeItems: "center",
        transform: "rotate(-4deg)",
      }}
    >
      写
    </Box>
  );
}
