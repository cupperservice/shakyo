"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import Typography from "@mui/material/Typography";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import PageLayout from "@/components/PageLayout";
import WritingPages from "@/components/WritingPages";
import { ApiError, writingsApi, type WritingDetail } from "@/lib/api";
import { displayTitle, formatDateTime } from "@/lib/format";

function WritingView({ id }: { id: string }) {
  const router = useRouter();
  const [writing, setWriting] = useState<WritingDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    writingsApi
      .get(id)
      .then(setWriting)
      .catch((err) => setError(err instanceof ApiError ? err.message : "読み込めませんでした"));
  }, [id]);

  async function handleDelete() {
    setDeleting(true);
    try {
      await writingsApi.remove(id);
      router.push("/writings");
    } catch (err) {
      setConfirmOpen(false);
      setDeleting(false);
      setError(err instanceof ApiError ? err.message : "削除できませんでした");
    }
  }

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!writing) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ display: "grid", gap: 1 }}>
      {/* 長く書いたものでもスクロールせずに押せるよう、ボタンはタイトルの横に置く */}
      <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1, flexWrap: "wrap" }}>
        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
          <Typography
            variant="h5"
            component="h1"
            sx={{ fontWeight: 700, overflowWrap: "anywhere" }}
            color={writing.title ? "text.primary" : "text.secondary"}
          >
            {displayTitle(writing.title)}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {formatDateTime(writing.createdAt)}
            {writing.updatedAt && `（更新 ${formatDateTime(writing.updatedAt)}）`}
          </Typography>
        </Box>
        <Button
          variant="contained"
          component={Link}
          href={`/writings/${encodeURIComponent(id)}/edit`}
          startIcon={<EditIcon />}
        >
          編集
        </Button>
        <Button
          variant="outlined"
          color="error"
          startIcon={<DeleteIcon />}
          onClick={() => setConfirmOpen(true)}
        >
          削除
        </Button>
      </Box>
      <Box sx={{ mt: 1 }}>
        <WritingPages
          strokes={writing.strokes}
          width={writing.width}
          height={writing.height}
          pageHeight={writing.pageHeight}
        />
      </Box>
      <Dialog open={confirmOpen} onClose={() => !deleting && setConfirmOpen(false)}>
        <DialogTitle>削除しますか？</DialogTitle>
        <DialogContent>
          <DialogContentText>この手書きを削除します。元に戻せません。</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmOpen(false)} disabled={deleting}>
            やめる
          </Button>
          <Button color="error" onClick={handleDelete} disabled={deleting}>
            削除する
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default function WritingPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <PageLayout>
      <Button component={Link} href="/writings" startIcon={<ArrowBackIcon />} sx={{ mb: 1 }}>
        一覧へ
      </Button>
      <WritingView id={id} />
    </PageLayout>
  );
}
