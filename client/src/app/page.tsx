"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { keyframes } from "@mui/material/styles";
import ShakyoBrush from "@/components/ShakyoBrush";
import { authApi } from "@/lib/api";
import { todaysText } from "@/lib/texts";
import { INK, INK_SOFT, MINCHO, RULE, SCRIPT, VERMILION, WASHI, WASHI_TEXTURE } from "@/lib/washi";

// トップページは画面の色（ライト・ダーク）に関わらず、和紙と墨の色で見せる
const PAPER = WASHI;

// 書き写していく英文（行ごとに、左から右へ筆で書かれていくように見せる）
const LINES = [
  "The quick brown fox",
  "jumps over the lazy dog.",
  "Write slowly, one word at a time,",
  "and let the words settle in your hand.",
];
const LINE_DURATION_S = 2.4;
const LINE_GAP_S = 0.5;

// 1文字ずつ、墨がにじんで定まるように現す
const CHAR_FADE_S = 0.25;
const inkIn = keyframes`
  from { opacity: 0; filter: blur(2px); }
  to { opacity: 1; filter: none; }
`;

/** 行 lineIndex の書き始め（秒） */
function lineStart(lineIndex: number): number {
  return lineIndex * (LINE_DURATION_S + LINE_GAP_S) + 0.6;
}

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
/** 最後の行を書き終える時刻。右の「写経」もこの時刻に書き終える */
const LAST_LINE_END_S = lineStart(LINES.length - 1) + LINE_DURATION_S;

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
      {LINES.map((line, i) => {
        // 行の長さに関わらず、1行を LINE_DURATION_S で書き終える
        const chars = Array.from(line);
        const step = (LINE_DURATION_S - CHAR_FADE_S) / Math.max(1, chars.length - 1);
        return (
          <Box
            key={line}
            aria-hidden
            sx={{
              fontFamily: SCRIPT,
              fontSize: { xs: 24, sm: 32 },
              lineHeight: "64px",
              color: INK,
              whiteSpace: "nowrap",
              // Safari でも行ごとに遅らせて動くよう、clip-path ではなく文字ごとの opacity で現す
              "& > span": {
                animation: `${inkIn} ${CHAR_FADE_S}s ease-out both`,
                "@media (prefers-reduced-motion: reduce)": { animation: "none" },
              },
            }}
          >
            {chars.map((char, j) => (
              <span key={j} style={{ animationDelay: `${(lineStart(i) + j * step).toFixed(2)}s` }}>
                {char}
              </span>
            ))}
          </Box>
        );
      })}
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
            lineHeight: 1,
            display: "flex",
            alignItems: "center",
            gap: 3,
          }}
        >
          <ShakyoBrush size={{ xs: 114, md: 177 }} startS={lineStart(0)} endS={LAST_LINE_END_S} />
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
              ペンでも指でも、今日の一文をその場で書けます。
              <br />
              ログインすると、書いたものを残して見返せます。
            </Box>
          </Box>
          <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2, justifyContent: "center" }}>
            <Button
              component={Link}
              href={`/texts/${todaysText().slug}`}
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
              書いてみる
            </Button>
            {/* 画面の色がダークでも和紙の上に出すので、墨の色を決めておく */}
            <Button
              component={Link}
              href="/login"
              size="large"
              sx={{ px: 3, py: 1.25, borderRadius: 0, fontFamily: MINCHO, fontSize: 15, color: INK }}
            >
              ログイン
            </Button>
          </Box>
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
    let active = true;
    void authApi.hasSession().then((loggedIn) => {
      if (!active) return;
      if (loggedIn) router.replace("/writings");
      else setShowLanding(true);
    });
    return () => {
      active = false;
    };
  }, [router]);

  // ログイン済みの人に一瞬トップページが見えないよう、確かめるまでは和紙の色だけを出す
  if (!showLanding) return <Box sx={{ minHeight: "100dvh", bgcolor: PAPER }} />;
  return <Landing />;
}
