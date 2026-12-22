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
import { CANVAS_HEIGHT, CANVAS_WIDTH, strokesToPngDataUrl, type Stroke } from "@/lib/handwriting";

const MAX_TEXT_LENGTH = 2000;

function WriteForm() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    setError(null);
    setSaving(true);
    try {
      await writingsApi.create({
        text,
        width: CANVAS_WIDTH,
        height: CANVAS_HEIGHT,
        strokes,
        image: strokesToPngDataUrl(strokes, CANVAS_WIDTH, CANVAS_HEIGHT),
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
        label="お手本の英文（任意）"
        placeholder="The quick brown fox jumps over the lazy dog."
        value={text}
        onChange={(e) => setText(e.target.value)}
        multiline
        minRows={2}
        fullWidth
        slotProps={{ htmlInput: { maxLength: MAX_TEXT_LENGTH, lang: "en" } }}
      />
      <Paper sx={{ p: { xs: 1, sm: 2 } }}>
        <HandwritingCanvas strokes={strokes} onChange={setStrokes} />
      </Paper>
      {error && <Alert severity="error">{error}</Alert>}
      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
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
        <Box sx={{ flexGrow: 1 }} />
        <Button
          variant="contained"
          startIcon={<SaveIcon />}
          onClick={handleSave}
          disabled={strokes.length === 0 || saving}
        >
          保存
        </Button>
      </Box>
    </Box>
  );
}

export default function WritePage() {
  return (
    <PageLayout>
      <Typography variant="h5" component="h1" sx={{ fontWeight: 700, mb: 2 }}>
        書く
      </Typography>
      <WriteForm />
    </PageLayout>
  );
}
