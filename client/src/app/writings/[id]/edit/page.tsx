"use client";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import PageLayout from "@/components/PageLayout";
import WritingEditor from "@/components/WritingEditor";
import { ApiError, writingsApi, type WritingDetail } from "@/lib/api";

/** 保存したタイトルと手書きを読み込み、新規作成と同じ画面で書き直す */
function EditWriting({ id }: { id: string }) {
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

  const detailPath = `/writings/${encodeURIComponent(id)}`;
  return (
    <WritingEditor
      initialTitle={writing.title ?? ""}
      initialStrokes={writing.strokes}
      onSave={async (input) => {
        await writingsApi.update(id, input);
        router.push(detailPath);
      }}
      onCancel={() => router.push(detailPath)}
    />
  );
}

export default function EditWritingPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <PageLayout>
      <EditWriting id={id} />
    </PageLayout>
  );
}
