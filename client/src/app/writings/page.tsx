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
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import Paper from "@mui/material/Paper";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import EditIcon from "@mui/icons-material/Edit";
import GridViewIcon from "@mui/icons-material/GridView";
import ViewListIcon from "@mui/icons-material/ViewList";
import PageLayout from "@/components/PageLayout";
import { ApiError, writingsApi, type WritingSummary } from "@/lib/api";
import { displayTitle, formatDateTime } from "@/lib/format";
import { useListView, type ListView } from "@/lib/list-view";
import { KINARI } from "@/lib/washi";

// 画像は1ページ目（縦長）なので、書き始めの上の方を横長の枠で見せる
const THUMBNAIL_SX = {
  aspectRatio: "2 / 1",
  objectFit: "cover",
  objectPosition: "top",
  bgcolor: KINARI,
} as const;

/** カードを並べる表示 */
function WritingCards({ writings }: { writings: WritingSummary[] }) {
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
              alt={displayTitle(writing.title)}
              sx={{ ...THUMBNAIL_SX, borderBottom: 1, borderColor: "divider" }}
            />
            <CardContent sx={{ py: 1.5 }}>
              <Typography
                variant="subtitle1"
                noWrap
                sx={{ fontWeight: 600 }}
                color={writing.title ? "text.primary" : "text.secondary"}
              >
                {displayTitle(writing.title)}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {formatDateTime(writing.createdAt)}
              </Typography>
            </CardContent>
          </CardActionArea>
        </Card>
      ))}
    </Box>
  );
}

/** 1行ずつ並べる表示（小さい画像・タイトル・日時） */
function WritingRows({ writings }: { writings: WritingSummary[] }) {
  return (
    <Paper variant="outlined">
      <List disablePadding>
        {writings.map((writing, index) => (
          <ListItemButton
            key={writing.id}
            component={Link}
            href={`/writings/${writing.id}`}
            divider={index < writings.length - 1}
            sx={{ gap: 2, py: 1.5 }}
          >
            <Box
              component="img"
              src={writing.imageUrl}
              alt={displayTitle(writing.title)}
              sx={{
                ...THUMBNAIL_SX,
                width: { xs: 96, sm: 160 },
                flexShrink: 0,
                border: 1,
                borderColor: "divider",
                borderRadius: 1,
              }}
            />
            <ListItemText
              primary={displayTitle(writing.title)}
              secondary={formatDateTime(writing.createdAt)}
              slotProps={{
                primary: {
                  noWrap: true,
                  fontWeight: 600,
                  color: writing.title ? "text.primary" : "text.secondary",
                },
              }}
              sx={{ minWidth: 0 }}
            />
          </ListItemButton>
        ))}
      </List>
    </Paper>
  );
}

function WritingList({ view }: { view: ListView }) {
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
  return view === "list" ? <WritingRows writings={writings} /> : <WritingCards writings={writings} />;
}

export default function HomePage() {
  const [view, setView] = useListView();
  return (
    <PageLayout>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2 }}>
        <Typography variant="h5" component="h1" sx={{ fontWeight: 700, flexGrow: 1 }}>
          書いたもの
        </Typography>
        <ToggleButtonGroup
          value={view}
          exclusive
          size="small"
          onChange={(_, next: ListView | null) => next && setView(next)}
          aria-label="表示の切り替え"
        >
          <ToggleButton value="card" aria-label="カードで表示">
            <GridViewIcon fontSize="small" />
          </ToggleButton>
          <ToggleButton value="list" aria-label="リストで表示">
            <ViewListIcon fontSize="small" />
          </ToggleButton>
        </ToggleButtonGroup>
        <Button variant="contained" component={Link} href="/write" startIcon={<EditIcon />}>
          新規作成
        </Button>
      </Box>
      <WritingList view={view} />
    </PageLayout>
  );
}
