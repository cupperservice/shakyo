"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Typography from "@mui/material/Typography";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import PageLayout from "@/components/PageLayout";
import WritingEditor from "@/components/WritingEditor";
import { ApiError, writingsApi, type WritingDetail } from "@/lib/api";
import { formatDateTime } from "@/lib/format";

/** 保存した手書き。開いたらそのまま、書き足し・消しゴム・タイトルの変更ができる（削除は一覧のメニューで行う） */
function WritingView({ id }: { id: string }) {
  const router = useRouter();
  const [writing, setWriting] = useState<WritingDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    writingsApi
      .get(id)
      .then(setWriting)
      .catch((err) => setError(err instanceof ApiError ? err.message : "読み込めませんでした"));
  }, [id]);

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!writing) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      <Typography variant="body2" color="text.secondary">
        {formatDateTime(writing.createdAt)}
        {writing.updatedAt && `（更新 ${formatDateTime(writing.updatedAt)}）`}
      </Typography>
      <WritingEditor
        initialTitle={writing.title ?? ""}
        initialStrokes={writing.strokes}
        initialRuling={writing.ruling}
        onSave={async (input) => {
          await writingsApi.update(id, input);
          router.push("/writings");
        }}
      />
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
