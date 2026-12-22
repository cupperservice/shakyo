"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { keyframes } from "@mui/material/styles";
import { tokenManager } from "@/lib/api";

// トップページは画面の色（ライト・ダーク）に関わらず、和紙と墨の色で見せる
const PAPER = "#f3ecdd";
const INK = "#2b2621";
const INK_SOFT = "#6b6258";
const VERMILION = "#b8402f";
const RULE = "rgba(184, 64, 47, 0.28)";

const MINCHO = '"Hiragino Mincho ProN", "Yu Mincho", "YuMincho", "Noto Serif JP", serif';
// iPad・Mac にある筆記体。ない環境では cursive に任せる
const SCRIPT = '"Snell Roundhand", "Apple Chancery", "Segoe Script", cursive';

// 和紙の繊維のようなざらつき（SVG のノイズを背景に敷く）
const WASHI_TEXTURE = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0.45  0 0 0 0 0.38  0 0 0 0 0.28  0 0 0 0.10 0"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>'
)}")`;

// 書き写していく英文（行ごとに、左から右へ筆で書かれていくように見せる）
const LINES = [
  "The quick brown fox",
  "jumps over the lazy dog.",
  "Write slowly, one word at a time,",
  "and let the words settle in your hand.",
];
const LINE_DURATION_S = 2.4;
const LINE_GAP_S = 0.5;

const reveal = keyframes`
  from { clip-path: inset(0 100% 0 0); }
  to { clip-path: inset(0 0 0 0); }
`;

const fadeIn = keyframes`
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: none; }
`;

const stamp = keyframes`
  0% { opacity: 0; transform: scale(1.4) rotate(-8deg); }
  60% { opacity: 1; transform: scale(0.96) rotate(-4deg); }
  100% { opacity: 1; transform: scale(1) rotate(-4deg); }
`;

const ALL_LINES_DONE_S = LINES.length * (LINE_DURATION_S + LINE_GAP_S);

/** 英文が筆で書かれていくように見える紙（写経の料紙のような朱の罫線） */
function CopyingPaper() {
  return (
    <Box
      aria-label={LINES.join(" ")}
      sx={{
        position: "relative",
        width: "100%",
        maxWidth: 640,
        px: { xs: 3, sm: 5 },
        pt: { xs: 3, sm: 4 },
        // 最後の行の下に一行空けて、そこに朱印を押す
        pb: { xs: 9, sm: 10 },
        bgcolor: "rgba(255, 252, 244, 0.7)",
        border: `1px solid ${RULE}`,
        boxShadow: "0 1px 0 rgba(0,0,0,0.04), 0 12px 30px rgba(60, 40, 20, 0.08)",
        // 写経の料紙のように、朱の罫線を引く
        backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent 63px, ${RULE} 63px, ${RULE} 64px)`,
        backgroundSize: "100% 64px",
        backgroundPosition: "0 20px",
      }}
    >
      {LINES.map((line, i) => (
        <Box
          key={line}
          aria-hidden
          sx={{
            fontFamily: SCRIPT,
            fontSize: { xs: 24, sm: 32 },
            lineHeight: "64px",
            color: INK,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "clip",
            clipPath: "inset(0 100% 0 0)",
            animation: `${reveal} ${LINE_DURATION_S}s ease-in-out ${i * (LINE_DURATION_S + LINE_GAP_S) + 0.6}s forwards`,
            "@media (prefers-reduced-motion: reduce)": { animation: "none", clipPath: "none" },
          }}
        >
          {line}
        </Box>
      ))}
      {/* 書き終えたところに押す朱印 */}
      <Box
        aria-hidden
        sx={{
          position: "absolute",
          right: { xs: 16, sm: 24 },
          bottom: { xs: 14, sm: 16 },
          width: 52,
          height: 52,
          border: `3px solid ${VERMILION}`,
          borderRadius: "6px",
          color: VERMILION,
          fontFamily: MINCHO,
          fontSize: 26,
          fontWeight: 700,
          display: "grid",
          placeItems: "center",
          opacity: 0,
          animation: `${stamp} 0.5s ease-out ${ALL_LINES_DONE_S + 0.4}s forwards`,
          "@media (prefers-reduced-motion: reduce)": { animation: "none", opacity: 1, transform: "rotate(-4deg)" },
        }}
      >
        写
      </Box>
    </Box>
  );
}

function Landing() {
  return (
    <Box
      component="main"
      sx={{
        minHeight: "100dvh",
        bgcolor: PAPER,
        backgroundImage: WASHI_TEXTURE,
        color: INK,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        px: 3,
        py: 6,
      }}
    >
      <Box
        sx={{
          display: "flex",
          flexDirection: { xs: "column", md: "row-reverse" },
          alignItems: "center",
          gap: { xs: 4, md: 8 },
          width: "100%",
          maxWidth: 1000,
        }}
      >
        {/* 縦書きの題字 */}
        <Box
          component="h1"
          sx={{
            m: 0,
            writingMode: "vertical-rl",
            fontFamily: MINCHO,
            fontWeight: 600,
            fontSize: { xs: 64, md: 96 },
            letterSpacing: "0.3em",
            lineHeight: 1,
            color: INK,
            display: "flex",
            alignItems: "center",
            gap: 2,
          }}
        >
          写経
          <Box
            component="span"
            sx={{
              fontFamily: SCRIPT,
              fontSize: { xs: 22, md: 28 },
              letterSpacing: "0.05em",
              color: INK_SOFT,
              fontWeight: 400,
            }}
          >
            shakyo
          </Box>
        </Box>

        <Box sx={{ flex: 1, display: "grid", gap: 4, justifyItems: { xs: "center", md: "start" } }}>
          <CopyingPaper />
          <Box
            sx={{
              display: "grid",
              gap: 1.5,
              textAlign: { xs: "center", md: "left" },
              opacity: 0,
              animation: `${fadeIn} 0.8s ease-out 0.2s forwards`,
              "@media (prefers-reduced-motion: reduce)": { animation: "none", opacity: 1 },
            }}
          >
            <Box component="p" sx={{ m: 0, fontFamily: MINCHO, fontSize: { xs: 20, sm: 24 }, color: INK }}>
              英文を、一字ずつ手で書き写す。
            </Box>
            <Box component="p" sx={{ m: 0, fontFamily: MINCHO, fontSize: 15, color: INK_SOFT, lineHeight: 1.9 }}>
              Apple Pencil で英文をゆっくり書き写し、
              <br />
              書いたものを残して、あとから見返せます。
            </Box>
          </Box>
          <Button
            component={Link}
            href="/login"
            variant="contained"
            size="large"
            disableElevation
            sx={{
              px: 5,
              py: 1.25,
              borderRadius: 0,
              fontFamily: MINCHO,
              fontSize: 17,
              letterSpacing: "0.2em",
              bgcolor: INK,
              color: PAPER,
              "&:hover": { bgcolor: VERMILION },
            }}
          >
            ログイン
          </Button>
        </Box>
      </Box>
    </Box>
  );
}

/** トップページ。ログインしていなければ写経の画面を見せ、ログイン済みなら一覧へ移す */
export default function TopPage() {
  const router = useRouter();
  const [showLanding, setShowLanding] = useState(false);

  useEffect(() => {
    if (tokenManager.getAccessToken()) {
      router.replace("/writings");
    } else {
      setShowLanding(true);
    }
  }, [router]);

  // ログイン済みの人に一瞬トップページが見えないよう、確かめるまでは和紙の色だけを出す
  if (!showLanding) return <Box sx={{ minHeight: "100dvh", bgcolor: PAPER }} />;
  return <Landing />;
}
