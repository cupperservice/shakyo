"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import CardContent from "@mui/material/CardContent";
import CardMedia from "@mui/material/CardMedia";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import GridViewIcon from "@mui/icons-material/GridView";
import ViewListIcon from "@mui/icons-material/ViewList";
import PageLayout from "@/components/PageLayout";
import { ApiError, writingsApi, type WritingSummary } from "@/lib/api";
import { displayTitle, formatDateTime } from "@/lib/format";
import { NO_TOUCH_CALLOUT_SX, useItemMenu } from "@/lib/item-menu";
import { useListView, type ListView } from "@/lib/list-view";
import { KINARI } from "@/lib/washi";

// 画像は1ページ目（縦長）なので、書き始めの上の方を横長の枠で見せる
const THUMBNAIL_SX = {
  aspectRatio: "2 / 1",
  objectFit: "cover",
  objectPosition: "top",
  bgcolor: KINARI,
} as const;

/** 1件にメニューを開く操作を付ける関数と、メニューを開いている1件の ID */
interface ItemMenuProps {
  bind: ReturnType<typeof useItemMenu<WritingSummary>>["bind"];
  selectedId: string | null;
}

/** カードを並べる表示 */
function WritingCards({ writings, bind, selectedId }: { writings: WritingSummary[] } & ItemMenuProps) {
  return (
    <Box
      sx={{
        display: "grid",
        gap: 2,
        gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
      }}
    >
      {writings.map((writing) => (
        <Card
          key={writing.id}
          {...bind(writing)}
          // メニューを開いている1件は、枠を朱にして選んでいることを見せる
          sx={{ ...NO_TOUCH_CALLOUT_SX, ...(selectedId === writing.id && { borderColor: "secondary.main" }) }}
        >
          <CardActionArea component={Link} href={`/writings/${writing.id}`} draggable={false}>
            <CardMedia
              component="img"
              image={writing.imageUrl}
              alt={displayTitle(writing.title)}
              draggable={false}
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
function WritingRows({ writings, bind, selectedId }: { writings: WritingSummary[] } & ItemMenuProps) {
  return (
    <Paper variant="outlined">
      <List disablePadding>
        {writings.map((writing, index) => (
          <ListItemButton
            key={writing.id}
            component={Link}
            href={`/writings/${writing.id}`}
            divider={index < writings.length - 1}
            selected={selectedId === writing.id}
            draggable={false}
            {...bind(writing)}
            sx={{ gap: 2, py: 1.5, ...NO_TOUCH_CALLOUT_SX }}
          >
            <Box
              component="img"
              src={writing.imageUrl}
              alt={displayTitle(writing.title)}
              draggable={false}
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
  const router = useRouter();
  const { menu, bind, close } = useItemMenu<WritingSummary>();
  const [deleteTarget, setDeleteTarget] = useState<WritingSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  // 削除に失敗しても一覧は出したままにし、上にエラーを出す
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await writingsApi.remove(deleteTarget.id);
      setWritings((prev) => prev?.filter((w) => w.id !== deleteTarget.id) ?? prev);
      setDeleteTarget(null);
    } catch (err) {
      setDeleteTarget(null);
      setDeleteError(err instanceof ApiError ? err.message : "削除できませんでした");
    } finally {
      setDeleting(false);
    }
  }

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
  const selectedId = menu?.item.id ?? deleteTarget?.id ?? null;
  return (
    <>
      {deleteError && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setDeleteError(null)}>
          {deleteError}
        </Alert>
      )}
      {view === "list" ? (
        <WritingRows writings={writings} bind={bind} selectedId={selectedId} />
      ) : (
        <WritingCards writings={writings} bind={bind} selectedId={selectedId} />
      )}
      <Menu
        open={menu !== null}
        onClose={close}
        anchorReference="anchorPosition"
        anchorPosition={menu ? { top: menu.top, left: menu.left } : undefined}
      >
        <MenuItem
          onClick={() => {
            const target = menu?.item;
            close();
            if (target) router.push(`/writings/${encodeURIComponent(target.id)}`);
          }}
        >
          <ListItemIcon>
            <EditIcon fontSize="small" />
          </ListItemIcon>
          編集
        </MenuItem>
        <MenuItem
          onClick={() => {
            setDeleteTarget(menu?.item ?? null);
            close();
          }}
          sx={{ color: "error.main" }}
        >
          <ListItemIcon sx={{ color: "inherit" }}>
            <DeleteIcon fontSize="small" />
          </ListItemIcon>
          削除
        </MenuItem>
      </Menu>
      <Dialog open={deleteTarget !== null} onClose={() => !deleting && setDeleteTarget(null)}>
        <DialogTitle>削除しますか？</DialogTitle>
        <DialogContent>
          <DialogContentText>
            「{displayTitle(deleteTarget?.title ?? null)}」を削除します。元に戻せません。
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)} disabled={deleting}>
            やめる
          </Button>
          <Button color="error" onClick={handleDelete} disabled={deleting}>
            削除する
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

export default function HomePage() {
  const [view, setView] = useListView();
  return (
    <PageLayout>
      {/* 見出しは置かず、表示の切り替えと新規作成のボタンを右に寄せる */}
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 1, mb: 2 }}>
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
