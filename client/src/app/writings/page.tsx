"use client";
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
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
import Portal from "@mui/material/Portal";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import ArticleOutlinedIcon from "@mui/icons-material/ArticleOutlined";
import CalendarMonthIcon from "@mui/icons-material/CalendarMonth";
import DeleteIcon from "@mui/icons-material/Delete";
import DriveFileRenameOutlineIcon from "@mui/icons-material/DriveFileRenameOutline";
import EditIcon from "@mui/icons-material/Edit";
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined";
import GridViewIcon from "@mui/icons-material/GridView";
import ViewListIcon from "@mui/icons-material/ViewList";
import GroupTree, { ALL, UNGROUPED } from "@/components/GroupTree";
import PageLayout from "@/components/PageLayout";
import WritingCalendar from "@/components/WritingCalendar";
import { ApiError, groupsApi, writingsApi, type Group, type WritingSummary } from "@/lib/api";
import { dayKey, monthKey } from "@/lib/calendar";
import { displayTitle, formatDateTime } from "@/lib/format";
import { NO_TOUCH_CALLOUT_SX, useItemMenu } from "@/lib/item-menu";
import {
  clearCalendarPosition,
  useCalendarPosition,
  useGroupFilter,
  useListMode,
  useListView,
  type ListMode,
  type ListView,
} from "@/lib/list-view";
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
const WritingCards = memo(function WritingCards({
  writings,
  bind,
  selectedId,
}: { writings: WritingSummary[] } & ItemMenuProps) {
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
});

/** 1行ずつ並べる表示（小さい画像・タイトル・日時） */
const WritingRows = memo(function WritingRows({
  writings,
  bind,
  selectedId,
}: { writings: WritingSummary[] } & ItemMenuProps) {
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
});

/** 引きずっている文章の札。指・ポインターの右下について動く */
function DragGhost({ writing, x, y }: { writing: WritingSummary; x: number; y: number }) {
  return (
    <Portal>
      <Paper
        elevation={6}
        sx={{
          position: "fixed",
          left: x + 12,
          top: y + 12,
          zIndex: (theme) => theme.zIndex.tooltip,
          pointerEvents: "none",
          display: "flex",
          alignItems: "center",
          gap: 1,
          px: 1.5,
          py: 0.75,
          maxWidth: 260,
          borderColor: "secondary.main",
        }}
      >
        <ArticleOutlinedIcon fontSize="small" color="secondary" />
        <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
          {displayTitle(writing.title)}
        </Typography>
      </Paper>
    </Portal>
  );
}

/** 新規作成の行き先。グループを選んでいれば、そのグループに入れて作る。カレンダーではグループが見えないので未分類にする */
function writeHref(mode: ListMode, filter: string): string {
  return mode === "calendar" || filter === ALL || filter === UNGROUPED ? "/write" : `/write?group=${encodeURIComponent(filter)}`;
}

/**
 * カレンダーの表示。作った日に朱印と件数を出し、下に文章を並べる（日を選んでいなければ、その月の全部）。
 * グループに関わらず、すべての文章を数える
 */
function CalendarBrowser({
  writings,
  renderItems,
}: {
  writings: WritingSummary[];
  renderItems: (writings: WritingSummary[]) => ReactNode;
}) {
  const [{ month, day }, setPosition] = useCalendarPosition();
  const byDay = useMemo(() => {
    const map = new Map<string, WritingSummary[]>();
    for (const writing of writings) {
      const key = dayKey(new Date(writing.createdAt));
      const list = map.get(key);
      if (list) list.push(writing);
      else map.set(key, [writing]);
    }
    return map;
  }, [writings]);
  const counts = useMemo(() => new Map([...byDay].map(([key, list]) => [key, list.length])), [byDay]);

  // 選んでいた日の文章をすべて消したら、月全体に戻す
  const selectedDay = day !== null && byDay.has(day) ? day : null;
  const shown = useMemo(() => {
    if (selectedDay !== null) return byDay.get(selectedDay) ?? [];
    const prefix = `${monthKey(month)}-`;
    return writings.filter((w) => dayKey(new Date(w.createdAt)).startsWith(prefix));
  }, [writings, byDay, selectedDay, month]);
  const period = selectedDay === null ? `${month.month}月` : `${month.month}月${Number(selectedDay.slice(-2))}日`;

  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      <WritingCalendar
        month={month}
        onMonthChange={(next) => setPosition({ month: next, day: null })}
        counts={counts}
        selectedDay={selectedDay}
        onSelectDay={(next) => setPosition({ month, day: next })}
      />
      {writings.length > 0 && (
        <Typography component="h3" variant="subtitle1" aria-live="polite" sx={{ fontWeight: 600 }}>
          {shown.length === 0 ? `${period}に書いた文章はありません` : `${period}に書いた文章 ${shown.length}件`}
        </Typography>
      )}
      {shown.length > 0 && renderItems(shown)}
    </Box>
  );
}

function WritingList({
  mode,
  view,
  filter,
  setFilter,
}: {
  mode: ListMode;
  view: ListView;
  filter: string;
  setFilter: (filter: string) => void;
}) {
  const [writings, setWritings] = useState<WritingSummary[] | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [error, setError] = useState<string | null>(null);
  // 削除・移動などに失敗しても一覧は出したままにし、上にエラーを出す
  const [actionError, setActionError] = useState<string | null>(null);
  const router = useRouter();

  const writingMenu = useItemMenu<WritingSummary>(
    // カレンダーには置ける場所（グループ）がないので、引きずれないようにする
    mode === "group" ? { onDrop: (writing, target) => moveWriting(writing, target) } : undefined
  );
  const groupMenu = useItemMenu<Group>();
  const [deleteTarget, setDeleteTarget] = useState<WritingSummary | null>(null);
  const [deleteGroupTarget, setDeleteGroupTarget] = useState<Group | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const pendingRename = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);

  function fail(err: unknown, fallback: string) {
    setActionError(err instanceof ApiError ? err.message : fallback);
  }

  async function moveWriting(writing: WritingSummary, target: string) {
    const groupId = target === UNGROUPED ? null : target;
    if ((writing.groupId ?? null) === groupId) return;
    // 先に画面を変え、失敗したら戻す
    const setGroup = (value: string | null) =>
      setWritings((prev) => prev?.map((w) => (w.id === writing.id ? { ...w, groupId: value } : w)) ?? prev);
    setGroup(groupId);
    setActionError(null);
    try {
      await writingsApi.move(writing.id, groupId);
    } catch (err) {
      setGroup(writing.groupId);
      fail(err, "移せませんでした");
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    setActionError(null);
    try {
      await writingsApi.remove(deleteTarget.id);
      setWritings((prev) => prev?.filter((w) => w.id !== deleteTarget.id) ?? prev);
    } catch (err) {
      fail(err, "削除できませんでした");
    } finally {
      setDeleteTarget(null);
      setBusy(false);
    }
  }

  async function handleCreateGroup(name: string) {
    setActionError(null);
    try {
      const group = await groupsApi.create(name);
      setGroups((prev) => sortGroups([...prev, group]));
    } catch (err) {
      fail(err, "グループを作れませんでした");
    }
  }

  async function handleRenameGroup(group: Group, name: string) {
    setRenamingId(null);
    setActionError(null);
    try {
      const renamed = await groupsApi.rename(group.id, name);
      setGroups((prev) => sortGroups(prev.map((g) => (g.id === group.id ? renamed : g))));
    } catch (err) {
      fail(err, "名前を変えられませんでした");
    }
  }

  async function handleDeleteGroup() {
    const group = deleteGroupTarget;
    if (!group) return;
    setBusy(true);
    setActionError(null);
    try {
      await groupsApi.remove(group.id);
      setGroups((prev) => prev.filter((g) => g.id !== group.id));
      // 中の文章は未分類に戻る
      setWritings((prev) => prev?.map((w) => (w.groupId === group.id ? { ...w, groupId: null } : w)) ?? prev);
      if (filter === group.id) setFilter(ALL);
    } catch (err) {
      fail(err, "グループを削除できませんでした");
    } finally {
      setDeleteGroupTarget(null);
      setBusy(false);
    }
  }

  useEffect(() => {
    Promise.all([writingsApi.list(), groupsApi.list()])
      .then(([w, g]) => {
        setWritings(w);
        setGroups(g);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "読み込めませんでした"));
  }, []);

  // 選んでいたグループがもうなければ、すべてを出す
  const activeFilter =
    filter === ALL || filter === UNGROUPED || groups.some((g) => g.id === filter) ? filter : ALL;
  // 引きずっている間（指を動かすたび）に一覧を描き直さないよう、同じ配列を使い回す
  const shown = useMemo(() => {
    if (!writings || activeFilter === ALL) return writings ?? [];
    const groupIds = new Set(groups.map((g) => g.id));
    return writings.filter(
      (w) => (w.groupId && groupIds.has(w.groupId) ? w.groupId : UNGROUPED) === activeFilter
    );
  }, [writings, groups, activeFilter]);

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!writings) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  const writingDrag = writingMenu.drag;
  const activeWritingId = writingMenu.menu?.item.id ?? writingDrag?.item.id ?? deleteTarget?.id ?? null;
  const activeGroupId = groupMenu.menu?.item.id ?? deleteGroupTarget?.id ?? null;

  const renderItems = (items: WritingSummary[]) =>
    view === "list" ? (
      <WritingRows writings={items} bind={writingMenu.bind} selectedId={activeWritingId} />
    ) : (
      <WritingCards writings={items} bind={writingMenu.bind} selectedId={activeWritingId} />
    );
  const empty = (
    <Box sx={{ textAlign: "center", py: 8 }}>
      <Typography color="text.secondary" sx={{ mb: 2 }}>
        まだ何も書いていません
      </Typography>
      <Button
        variant="contained"
        component={Link}
        href={writeHref(mode, activeFilter)}
        onClick={clearCalendarPosition}
        startIcon={<EditIcon />}
      >
        書いてみる
      </Button>
    </Box>
  );

  return (
    <>
      {actionError && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setActionError(null)}>
          {actionError}
        </Alert>
      )}
      {mode === "calendar" ? (
        <>
          <CalendarBrowser writings={writings} renderItems={renderItems} />
          {writings.length === 0 && empty}
        </>
      ) : (
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", sm: "row" },
            alignItems: { xs: "stretch", sm: "flex-start" },
            gap: 3,
          }}
        >
          <Box
            component="nav"
            aria-label="グループ"
            sx={{
              width: { sm: 220, md: 250 },
              flexShrink: 0,
              position: { sm: "sticky" },
              top: { sm: 16 },
            }}
          >
            <GroupTree
              groups={groups}
              writings={writings}
              filter={activeFilter}
              onFilterChange={setFilter}
              dropOver={writingDrag?.phase === "dragging" ? writingDrag.over : null}
              writingBind={writingMenu.bind}
              groupBind={groupMenu.bind}
              activeWritingId={activeWritingId}
              activeGroupId={activeGroupId}
              renamingId={renamingId}
              onRename={handleRenameGroup}
              onRenameEnd={() => setRenamingId(null)}
              onCreate={handleCreateGroup}
            />
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            {writings.length === 0 ? (
              empty
            ) : shown.length === 0 ? (
              <Typography color="text.secondary" sx={{ textAlign: "center", py: 8 }}>
                {activeFilter === UNGROUPED ? "未分類の文章はありません" : "このグループにはまだ文章がありません"}
              </Typography>
            ) : (
              renderItems(shown)
            )}
          </Box>
        </Box>
      )}
      {writingDrag && <DragGhost writing={writingDrag.item} x={writingDrag.x} y={writingDrag.y} />}

      <Menu
        open={writingMenu.menu !== null}
        onClose={writingMenu.close}
        anchorReference="anchorPosition"
        anchorPosition={writingMenu.menu ? { top: writingMenu.menu.top, left: writingMenu.menu.left } : undefined}
      >
        <MenuItem
          onClick={() => {
            const target = writingMenu.menu?.item;
            writingMenu.close();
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
            setDeleteTarget(writingMenu.menu?.item ?? null);
            writingMenu.close();
          }}
          sx={{ color: "error.main" }}
        >
          <ListItemIcon sx={{ color: "inherit" }}>
            <DeleteIcon fontSize="small" />
          </ListItemIcon>
          削除
        </MenuItem>
      </Menu>

      <Menu
        open={groupMenu.menu !== null}
        onClose={groupMenu.close}
        // メニューが開いている間はフォーカスがメニューに閉じ込められるので、名前を入れる欄は閉じ終わってから出す
        disableRestoreFocus
        slotProps={{
          transition: {
            onExited: () => {
              if (pendingRename.current) setRenamingId(pendingRename.current);
              pendingRename.current = null;
            },
          },
        }}
        anchorReference="anchorPosition"
        anchorPosition={groupMenu.menu ? { top: groupMenu.menu.top, left: groupMenu.menu.left } : undefined}
      >
        <MenuItem
          onClick={() => {
            const target = groupMenu.menu?.item;
            groupMenu.close();
            if (target) router.push(writeHref("group", target.id));
          }}
        >
          <ListItemIcon>
            <EditIcon fontSize="small" />
          </ListItemIcon>
          新規作成
        </MenuItem>
        <MenuItem
          onClick={() => {
            pendingRename.current = groupMenu.menu?.item.id ?? null;
            groupMenu.close();
          }}
        >
          <ListItemIcon>
            <DriveFileRenameOutlineIcon fontSize="small" />
          </ListItemIcon>
          名前を変える
        </MenuItem>
        <MenuItem
          onClick={() => {
            setDeleteGroupTarget(groupMenu.menu?.item ?? null);
            groupMenu.close();
          }}
          sx={{ color: "error.main" }}
        >
          <ListItemIcon sx={{ color: "inherit" }}>
            <DeleteIcon fontSize="small" />
          </ListItemIcon>
          削除
        </MenuItem>
      </Menu>

      <Dialog open={deleteTarget !== null} onClose={() => !busy && setDeleteTarget(null)}>
        <DialogTitle>削除しますか？</DialogTitle>
        <DialogContent>
          <DialogContentText>
            「{displayTitle(deleteTarget?.title ?? null)}」を削除します。元に戻せません。
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)} disabled={busy}>
            やめる
          </Button>
          <Button color="error" onClick={handleDelete} disabled={busy}>
            削除する
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={deleteGroupTarget !== null} onClose={() => !busy && setDeleteGroupTarget(null)}>
        <DialogTitle>グループを削除しますか？</DialogTitle>
        <DialogContent>
          <DialogContentText>
            グループ「{deleteGroupTarget?.name}」を削除します。中の文章は削除せず、未分類に戻します。
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteGroupTarget(null)} disabled={busy}>
            やめる
          </Button>
          <Button color="error" onClick={handleDeleteGroup} disabled={busy}>
            削除する
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

function sortGroups(groups: Group[]): Group[] {
  return [...groups].sort((a, b) => a.name.localeCompare(b.name, "ja"));
}

export default function HomePage() {
  const [mode, setMode] = useListMode();
  const [view, setView] = useListView();
  const [filter, setFilter] = useGroupFilter();
  return (
    <PageLayout>
      {/* 見出しは置かず、表示の切り替えと新規作成のボタンを右に寄せる */}
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 1, mb: 2 }}>
        <ToggleButtonGroup
          value={mode}
          exclusive
          size="small"
          onChange={(_, next: ListMode | null) => next && setMode(next)}
          aria-label="分け方の切り替え"
        >
          <ToggleButton value="group" aria-label="グループで表示" title="グループで表示">
            <FolderOutlinedIcon fontSize="small" />
          </ToggleButton>
          <ToggleButton value="calendar" aria-label="カレンダーで表示" title="カレンダーで表示">
            <CalendarMonthIcon fontSize="small" />
          </ToggleButton>
        </ToggleButtonGroup>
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
        <Button
          variant="contained"
          component={Link}
          href={writeHref(mode, filter)}
          onClick={clearCalendarPosition}
          startIcon={<EditIcon />}
        >
          新規作成
        </Button>
      </Box>
      <WritingList mode={mode} view={view} filter={filter} setFilter={setFilter} />
    </PageLayout>
  );
}
