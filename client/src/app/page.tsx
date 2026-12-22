"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import CardContent from "@mui/material/CardContent";
import CardMedia from "@mui/material/CardMedia";
import CircularProgress from "@mui/material/CircularProgress";
import Typography from "@mui/material/Typography";
import EditIcon from "@mui/icons-material/Edit";
import PageLayout from "@/components/PageLayout";
import { ApiError, writingsApi, type WritingSummary } from "@/lib/api";
import { formatDateTime } from "@/lib/format";

function WritingList() {
  const [writings, setWritings] = useState<WritingSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    writingsApi
      .list()
      .then(setWritings)
      .catch((err) => setError(err instanceof ApiError ? err.message : "読み込めませんでした"));
  }, []);

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!writings) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }
  if (writings.length === 0) {
    return (
      <Box sx={{ textAlign: "center", py: 8 }}>
        <Typography color="text.secondary" sx={{ mb: 2 }}>
          まだ何も書いていません
        </Typography>
        <Button variant="contained" component={Link} href="/write" startIcon={<EditIcon />}>
          書いてみる
        </Button>
      </Box>
    );
  }
  return (
    <Box
      sx={{
        display: "grid",
        gap: 2,
        gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
      }}
    >
      {writings.map((writing) => (
        <Card key={writing.id}>
          <CardActionArea component={Link} href={`/writings/${writing.id}`}>
            <CardMedia
              component="img"
              image={writing.imageUrl}
              alt={writing.text ?? "手書き"}
              sx={{ aspectRatio: `${writing.width} / ${writing.height}`, bgcolor: "#ffffff" }}
            />
            <CardContent>
              <Typography
                variant="body2"
                sx={{
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                  minHeight: "2.9em",
                }}
                color={writing.text ? "text.primary" : "text.secondary"}
              >
                {writing.text ?? "（英文なし）"}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {formatDateTime(writing.createdAt)}
              </Typography>
            </CardContent>
          </CardActionArea>
        </Card>
      ))}
    </Box>
  );
}

export default function HomePage() {
  return (
    <PageLayout>
      <Box sx={{ display: "flex", alignItems: "center", mb: 2 }}>
        <Typography variant="h5" component="h1" sx={{ fontWeight: 700, flexGrow: 1 }}>
          書いたもの
        </Typography>
        <Button variant="contained" component={Link} href="/write" startIcon={<EditIcon />}>
          書く
        </Button>
      </Box>
      <WritingList />
    </PageLayout>
  );
}
