"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import DeleteSweepIcon from "@mui/icons-material/DeleteSweep";
import SaveIcon from "@mui/icons-material/Save";
import UndoIcon from "@mui/icons-material/Undo";
import HandwritingCanvas from "@/components/HandwritingCanvas";
import PageLayout from "@/components/PageLayout";
import { ApiError, writingsApi } from "@/lib/api";
import {
  MAX_PAGES,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  firstPageToPngDataUrl,
  usedPageCount,
  type Stroke,
} from "@/lib/handwriting";

// backend の MAX_TITLE_LENGTH と同じ
const MAX_TITLE_LENGTH = 100;

function WriteForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const usedPages = usedPageCount(strokes, PAGE_HEIGHT);

  async function handleSave() {
    setError(null);
    setSaving(true);
    try {
      await writingsApi.create({
        title: title.trim(),
        width: PAGE_WIDTH,
        // 最後の空のページは保存しない
        height: usedPages * PAGE_HEIGHT,
        pageHeight: PAGE_HEIGHT,
        strokes,
        image: firstPageToPngDataUrl(strokes, PAGE_WIDTH, PAGE_HEIGHT),
      });
      router.push("/");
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
        elevation={2}
        sx={{
          position: "sticky",
          top: 0,
          zIndex: 1,
          p: 1,
          display: "flex",
          alignItems: "center",
          gap: 1,
          flexWrap: "wrap",
        }}
      >
        <Button
          variant="outlined"
          startIcon={<UndoIcon />}
          onClick={() => setStrokes((prev) => prev.slice(0, -1))}
          disabled={strokes.length === 0 || saving}
        >
          元に戻す
        </Button>
        <Button
          variant="outlined"
          color="warning"
          startIcon={<DeleteSweepIcon />}
          onClick={() => setStrokes([])}
          disabled={strokes.length === 0 || saving}
        >
          全部消す
        </Button>
        <Typography variant="body2" color="text.secondary" sx={{ ml: 1 }}>
          {strokes.length === 0 ? `最大 ${MAX_PAGES} ページ` : `${usedPages} / ${MAX_PAGES} ページ`}
        </Typography>
        <Box sx={{ flexGrow: 1 }} />
        <Button
          variant="contained"
          startIcon={<SaveIcon />}
          onClick={handleSave}
          disabled={!title.trim() || strokes.length === 0 || saving}
        >
          保存
        </Button>
      </Paper>
      {error && <Alert severity="error">{error}</Alert>}
      <Typography variant="caption" color="text.secondary">
        Apple Pencil（パソコンではマウス）で書き、指でスクロールします。最後のページに書くと、次のページが増えます。
      </Typography>
      <HandwritingCanvas strokes={strokes} onChange={setStrokes} />
    </Box>
  );
}

export default function WritePage() {
  return (
    <PageLayout>
      <WriteForm />
    </PageLayout>
  );
}
