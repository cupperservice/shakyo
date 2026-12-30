"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Container from "@mui/material/Container";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import Paper from "@mui/material/Paper";
import Switch from "@mui/material/Switch";
import Typography from "@mui/material/Typography";
import { keyframes } from "@mui/material/styles";
import DeleteSweepIcon from "@mui/icons-material/DeleteSweep";
import UndoIcon from "@mui/icons-material/Undo";
import HandwritingCanvas, { type ToolMode } from "./HandwritingCanvas";
import Header from "./Header";
import PenToolbar from "./PenToolbar";
import RulingPicker from "./RulingPicker";
import Seal from "./Seal";
import { useFingerDrawing } from "@/lib/finger-setting";
import { DEFAULT_RULING, type Ruling, type Stroke } from "@/lib/handwriting";
import { usePenStyle } from "@/lib/pen-settings";
import { loadLastRuling, saveLastRuling } from "@/lib/ruling-settings";
import { useStrokeHistory } from "@/lib/stroke-history";
import { loadTextWork, saveTextWork } from "@/lib/text-works";
import { nextText, type CopyText } from "@/lib/texts";
import { useTraceFont } from "@/lib/trace-font";
import { createTrialReporter, toEventTool, type EventTool, type TrialReporter } from "@/lib/trial-events";

// 画面の短い辺がこれより短ければ、罫線の間隔と線の太さを広げる（指でも書けるように）
const SMALL_SCREEN_PX = 600;
const SMALL_SCREEN_SCALE = 2;

const NO_STROKES: Stroke[] = [];

const stamp = keyframes`
  0% { opacity: 0; transform: scale(1.5); }
  60% { opacity: 1; transform: scale(0.95); }
  100% { opacity: 1; transform: none; }
`;

/** お手本を見ながら1枚に書く画面。ログインは要らず、書いたものはこの端末の中だけに残す */
export default function TextWriter({ text }: { text: CopyText }) {
  const { strokes, change, undo, reset, canUndo } = useStrokeHistory(NO_STROKES);
  const [ruling, setRuling] = useState<Ruling>(DEFAULT_RULING);
  const [finished, setFinished] = useState(false);
  const [scale, setScale] = useState(1);
  const [loaded, setLoaded] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [tracing, setTracing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [mode, setMode] = useState<ToolMode>("pen");
  const [pen, setPen] = usePenStyle();
  const finger = useFingerDrawing(true);
  const reportRef = useRef<TrialReporter | null>(null);
  const toolRef = useRef<EventTool | undefined>(undefined);
  const traceReady = useTraceFont(tracing);

  // 端末に残したものと画面の大きさは、サーバーでは分からないので画面に出てから読む。
  // お手本ごとに別の部品として作り直されるので（key）、読むのは1回だけ
  useEffect(() => {
    const work = loadTextWork(text.slug);
    if (work) reset(work.strokes);
    setRuling(work?.ruling ?? loadLastRuling());
    setFinished(work?.finished ?? false);
    if (Math.min(window.screen.width, window.screen.height) < SMALL_SCREEN_PX) setScale(SMALL_SCREEN_SCALE);
    setLoaded(true);
    // 開発では effect が2回動くので、2つ作らないようにする。書き終えたものを見返しただけなら数えない
    reportRef.current ??= createTrialReporter(text.slug);
    if (!work?.finished) reportRef.current("text_open");
  }, []);

  function save(next: { strokes?: Stroke[]; ruling?: Ruling; finished?: boolean }) {
    setSaveFailed(!saveTextWork(text.slug, { strokes, ruling, finished, ...next }));
  }

  function handleStroke(pointerType: string) {
    toolRef.current = toEventTool(pointerType);
    reportRef.current?.("first_stroke", toolRef.current);
  }

  function changeStrokes(next: Stroke[]) {
    change(next);
    save({ strokes: next });
  }

  function changeRuling(next: Ruling) {
    setRuling(next);
    saveLastRuling(next);
    save({ ruling: next });
  }

  function finish() {
    setFinished(true);
    save({ finished: true });
    reportRef.current?.("finish", toolRef.current);
  }

  function startOver() {
    setConfirming(false);
    reset(NO_STROKES);
    setFinished(false);
    save({ strokes: NO_STROKES, finished: false });
    reportRef.current?.("text_open");
  }

  return (
    <>
      <Header guest />
      <Container maxWidth="md" component="main" sx={{ py: { xs: 2, sm: 3 }, display: "grid", gap: 2 }}>
        <Box component="figure" sx={{ m: 0, display: "grid", gap: 0.75 }}>
          <Typography component="h1" lang="en" sx={{ fontFamily: "Georgia, serif", fontSize: { xs: 20, sm: 26 }, lineHeight: 1.5 }}>
            {text.lines.map((line) => (
              <Box key={line} component="span" sx={{ display: "block" }}>
                {line}
              </Box>
            ))}
          </Typography>
          <Typography variant="body2">{text.translation}</Typography>
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
            <Typography component="figcaption" variant="caption" color="text.secondary">
              {text.author}
              {text.work}
            </Typography>
            {/* 幅の狭い画面でも気づけるよう、道具とは分けて紙の上に置く */}
            {loaded && !finished && (
              <FormControlLabel
                sx={{ mr: 0, flexShrink: 0 }}
                control={<Switch size="small" checked={tracing} onChange={(_, checked) => setTracing(checked)} />}
                label="なぞる"
                slotProps={{ typography: { variant: "body2" } }}
              />
            )}
          </Box>
        </Box>

        {!loaded ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
            <CircularProgress />
          </Box>
        ) : (
          <>
            {saveFailed && (
              <Alert severity="warning">
                この端末に残せませんでした。このまま書けますが、画面を閉じると消えます。
              </Alert>
            )}
            {/* 幅の狭い画面では、開いてすぐ紙が見えるよう、道具を紙の下に置く */}
            {!finished && (
              <Paper variant="outlined" sx={{ p: 1, display: "grid", gap: 1, order: { xs: 1, sm: 0 } }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                  <Button
                    variant="outlined"
                    startIcon={<UndoIcon />}
                    disabled={!canUndo}
                    onClick={() => save({ strokes: undo() })}
                  >
                    元に戻す
                  </Button>
                  <Button
                    variant="outlined"
                    color="warning"
                    startIcon={<DeleteSweepIcon />}
                    disabled={strokes.length === 0}
                    onClick={() => changeStrokes(NO_STROKES)}
                  >
                    全部消す
                  </Button>
                  <RulingPicker value={ruling} onChange={changeRuling} />
                </Box>
                <PenToolbar mode={mode} onModeChange={setMode} pen={pen} onPenChange={setPen} finger={finger} />
                <Typography variant="caption" color="text.secondary">
                  {finger.enabled
                    ? "指やペンで書けます。手のひらは浮かせて書いてください。スクロールするときは、紙の外をなぞるか「指で書く」を切ります。"
                    : "ペン（パソコンではマウス）で書きます。"}
                </Typography>
              </Paper>
            )}

            <Box sx={{ position: "relative" }}>
              <HandwritingCanvas
                strokes={strokes}
                onChange={changeStrokes}
                mode={mode}
                pen={{ ...pen, width: pen.width * scale }}
                ruling={ruling}
                fingerDrawing={finger.enabled && !finished}
                onPenUsed={finger.onPenUsed}
                onStroke={handleStroke}
                maxPages={1}
                rulingScale={scale}
                trace={traceReady && !finished ? text.lines.join("\n") : undefined}
                readOnly={finished}
              />
              {finished && (
                <Box
                  data-testid="finished-seal"
                  sx={{
                    position: "absolute",
                    right: "6%",
                    bottom: "4%",
                    pointerEvents: "none",
                    animation: `${stamp} 0.5s ease-out`,
                    "@media (prefers-reduced-motion: reduce)": { animation: "none" },
                  }}
                >
                  <Seal size={64} />
                </Box>
              )}
            </Box>

            <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 2 }}>
              {finished ? (
                <>
                  <Typography role="status">書き終えました。</Typography>
                  <Button component={Link} href={`/texts/${nextText(text.slug).slug}`} variant="contained">
                    次のお手本
                  </Button>
                  <Button variant="outlined" onClick={() => setConfirming(true)}>
                    もう一度書く
                  </Button>
                </>
              ) : (
                <Button variant="contained" size="large" disabled={strokes.length === 0} onClick={finish}>
                  書き終えた
                </Button>
              )}
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ textAlign: "center" }}>
              書いたものはこの端末の中だけに残ります。
            </Typography>
          </>
        )}
      </Container>

      <Dialog open={confirming} onClose={() => setConfirming(false)}>
        <DialogTitle>もう一度書きますか？</DialogTitle>
        <DialogContent>
          <DialogContentText>今の紙を白紙に戻します。書いたものは元に戻せません。</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirming(false)}>やめる</Button>
          <Button color="error" onClick={startOver}>
            白紙に戻す
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
