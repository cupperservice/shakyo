"use client";
import { useEffect, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import DeleteSweepIcon from "@mui/icons-material/DeleteSweep";
import SaveIcon from "@mui/icons-material/Save";
import UndoIcon from "@mui/icons-material/Undo";
import HandwritingCanvas, { type ToolMode } from "./HandwritingCanvas";
import PenToolbar from "./PenToolbar";
import { ApiError, type WritingInput } from "@/lib/api";
import { usePenStyle } from "@/lib/pen-settings";
import { loadLastRuling, saveLastRuling } from "@/lib/ruling-settings";
import {
  MAX_PAGES,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  RULINGS,
  DEFAULT_RULING,
  firstPageToPngDataUrl,
  usedPageCount,
  type Ruling,
  type Stroke,
} from "@/lib/handwriting";

// backend の MAX_TITLE_LENGTH と同じ
const MAX_TITLE_LENGTH = 100;
// 元に戻せる回数。画のオブジェクトは使い回すので、1回分は配列1つの大きさですむ
const MAX_HISTORY = 500;

// 新規作成のときの元の筆跡（描き直すたびに別の配列にならないよう、1つを使い回す）
const NO_STROKES: Stroke[] = [];

interface Props {
  /** 編集するときの、元のタイトルと筆跡 */
  initialTitle?: string;
  initialStrokes?: Stroke[];
  /** 編集するときの、保存した罫線。新規作成では渡さず、最後に選んだ罫線にする */
  initialRuling?: Ruling;
  /** 保存する。終わったら画面を移すのは呼ぶ側の役目。失敗したら ApiError などを投げる */
  onSave: (input: WritingInput) => Promise<void>;
}

/** タイトルと手書きを入れる画面の本体。新規作成と、詳細（開いたらそのまま編集できる）で使う */
export default function WritingEditor({
  initialTitle = "",
  initialStrokes = NO_STROKES,
  initialRuling,
  onSave,
}: Props) {
  const [title, setTitle] = useState(initialTitle);
  const [strokes, setStrokes] = useState<Stroke[]>(initialStrokes);
  const [ruling, setRuling] = useState<Ruling>(initialRuling ?? DEFAULT_RULING);
  const [original] = useState({ title: initialTitle.trim(), strokes: initialStrokes, ruling: initialRuling });
  // 変える前の筆跡を積んでおき、元に戻すで1つずつ戻す（1画書く・消しゴム・全部消す、のどれも戻せる）
  const [history, setHistory] = useState<Stroke[][]>([]);
  const [mode, setMode] = useState<ToolMode>("pen");
  const [pen, setPen] = usePenStyle();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const usedPages = usedPageCount(strokes, PAGE_HEIGHT);
  // 読み込んだ内容から変えたときだけ保存できる（元に戻すで元の姿に戻れば、変更なしになる）。
  // 親が同じ内容を読み直して別の配列を渡してきても食い違わないよう、最初に受け取ったものと比べる
  const changed =
    title.trim() !== original.title || strokes !== original.strokes || ruling !== original.ruling;

  // 新規作成は、最後に選んだ罫線で始める（サーバーで描いた HTML と食い違わないよう、画面に出てから読む）
  useEffect(() => {
    if (initialRuling === undefined) setRuling(loadLastRuling());
  }, [initialRuling]);

  function changeRuling(next: Ruling) {
    setRuling(next);
    saveLastRuling(next);
  }

  function changeStrokes(next: Stroke[]) {
    setHistory((prev) => [...prev, strokes].slice(-MAX_HISTORY));
    setStrokes(next);
  }

  function undo() {
    const previous = history[history.length - 1];
    if (!previous) return;
    setHistory(history.slice(0, -1));
    setStrokes(previous);
  }

  async function handleSave() {
    setError(null);
    setSaving(true);
    const savingTitle = title.trim();
    const savingStrokes = strokes;
    try {
      await onSave({
        title: savingTitle,
        width: PAGE_WIDTH,
        // 最後の空のページは保存しない
        height: usedPages * PAGE_HEIGHT,
        pageHeight: PAGE_HEIGHT,
        ruling,
        strokes: savingStrokes,
        image: firstPageToPngDataUrl(savingStrokes, PAGE_WIDTH, PAGE_HEIGHT),
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "保存できませんでした");
      setSaving(false);
    }
  }

  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      <TextField
        label="タイトル"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        required
        fullWidth
        disabled={saving}
        slotProps={{ htmlInput: { maxLength: MAX_TITLE_LENGTH } }}
      />
      {/* 長く書いてスクロールしても、ボタンに手が届くよう上に留める */}
      <Paper
        variant="outlined"
        sx={{
          position: "sticky",
          top: 0,
          zIndex: 1,
          p: 1,
          display: "grid",
          gap: 1,
          boxShadow: "0 6px 16px rgba(40, 25, 10, 0.08)",
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
          <Button
            variant="outlined"
            startIcon={<UndoIcon />}
            onClick={undo}
            disabled={history.length === 0 || saving}
          >
            元に戻す
          </Button>
          <Button
            variant="outlined"
            color="warning"
            startIcon={<DeleteSweepIcon />}
            onClick={() => changeStrokes([])}
            disabled={strokes.length === 0 || saving}
          >
            全部消す
          </Button>
          <Typography variant="body2" color="text.secondary" sx={{ ml: 1 }}>
            {strokes.length === 0 ? `最大 ${MAX_PAGES} ページ` : `${usedPages} / ${MAX_PAGES} ページ`}
          </Typography>
          <ToggleButtonGroup
            value={ruling}
            exclusive
            size="small"
            onChange={(_, next: Ruling | null) => next && changeRuling(next)}
            disabled={saving}
            aria-label="罫線"
            sx={{ ml: 1 }}
          >
            {RULINGS.map((r) => (
              <ToggleButton key={r.value} value={r.value} sx={{ px: 1.5 }}>
                {r.label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
          <Box sx={{ flexGrow: 1 }} />
          <Button
            variant="contained"
            startIcon={<SaveIcon />}
            onClick={handleSave}
            disabled={!title.trim() || strokes.length === 0 || !changed || saving}
          >
            保存
          </Button>
        </Box>
        <PenToolbar mode={mode} onModeChange={setMode} pen={pen} onPenChange={setPen} disabled={saving} />
      </Paper>
      {error && <Alert severity="error">{error}</Alert>}
      <Typography variant="caption" color="text.secondary">
        Apple Pencil（パソコンではマウス）で書き、指でスクロールします。消しゴムは、触れた画を丸ごと消します。最後のページに書くと、次のページが増えます。
      </Typography>
      <HandwritingCanvas strokes={strokes} onChange={changeStrokes} mode={mode} pen={pen} ruling={ruling} />
    </Box>
  );
}
