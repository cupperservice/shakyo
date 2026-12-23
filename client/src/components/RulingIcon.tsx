import SvgIcon, { type SvgIconProps } from "@mui/material/SvgIcon";
import type { Ruling } from "@/lib/handwriting";

/** 紙の枠の中に引く線（24×24 の座標。y と、点線にするか） */
const LINES: Record<Ruling, { y: number; dashed?: boolean }[]> = {
  // 英語のノートの4線（2段分。上から2本目は点線）
  "four-line": [
    { y: 5.5 },
    { y: 7.5, dashed: true },
    { y: 9.5 },
    { y: 11.5 },
    { y: 14 },
    { y: 16, dashed: true },
    { y: 18 },
    { y: 20 },
  ],
  // 横罫（1段に1本）
  lined: [{ y: 8 }, { y: 12.5 }, { y: 17 }],
  plain: [],
};

/** 罫線の模様を、紙の形で描いたアイコン */
export default function RulingIcon({ ruling, ...props }: SvgIconProps & { ruling: Ruling }) {
  return (
    <SvgIcon {...props}>
      <rect x="3.5" y="2.5" width="17" height="19" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      {LINES[ruling].map(({ y, dashed }) => (
        <line
          key={y}
          x1="5.5"
          x2="18.5"
          y1={y}
          y2={y}
          stroke="currentColor"
          strokeWidth="1"
          strokeDasharray={dashed ? "1.5 1.2" : undefined}
        />
      ))}
    </SvgIcon>
  );
}
