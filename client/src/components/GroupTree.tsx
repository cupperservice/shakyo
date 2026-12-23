"use client";
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Collapse from "@mui/material/Collapse";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import AddIcon from "@mui/icons-material/Add";
import ArticleOutlinedIcon from "@mui/icons-material/ArticleOutlined";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import CollectionsBookmarkOutlinedIcon from "@mui/icons-material/CollectionsBookmarkOutlined";
import FolderOpenOutlinedIcon from "@mui/icons-material/FolderOpenOutlined";
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined";
import InboxOutlinedIcon from "@mui/icons-material/InboxOutlined";
import type { Group, WritingSummary } from "@/lib/api";
import { displayTitle } from "@/lib/format";
import { DROP_TARGET_ATTR, NO_TOUCH_CALLOUT_SX, type useItemMenu } from "@/lib/item-menu";

/** ツリーで選べるもの。すべて・未分類・グループの ID */
export const ALL = "all";
export const UNGROUPED = "none";
export type GroupFilter = string;

type Bind<T> = ReturnType<typeof useItemMenu<T>>["bind"];

/** 名前を入れる欄。Enter で決める、Esc でやめる。日本語の変換中の Enter では決めない */
function GroupNameField({
  initial,
  onSubmit,
  onCancel,
}: {
  initial: string;
  onSubmit: (name: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial);
  const done = useRef(false);
  function finish(submit: boolean) {
    if (done.current) return;
    done.current = true;
    const trimmed = name.trim();
    if (submit && trimmed && trimmed !== initial) onSubmit(trimmed);
    else onCancel();
  }
  function handleKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "Enter") finish(true);
    if (event.key === "Escape") finish(false);
  }
  return (
    <TextField
      value={name}
      onChange={(e) => setName(e.target.value)}
      onKeyDown={handleKeyDown}
      onBlur={() => finish(true)}
      autoFocus
      size="small"
      fullWidth
      placeholder="グループの名前"
      slotProps={{ htmlInput: { maxLength: 50, "aria-label": "グループの名前" } }}
      sx={{ px: 1, py: 0.5 }}
    />
  );
}

/** ツリーの1行（すべて・未分類・グループ） */
function TreeNode({
  icon,
  label,
  count,
  selected,
  dropTarget,
  over,
  expander,
  onSelect,
  extra,
}: {
  icon: ReactNode;
  label: string;
  count: number;
  selected: boolean;
  /** 文章を置ける場所なら、その値 */
  dropTarget?: string;
  /** 文章を引きずってこの上に来ている */
  over: boolean;
  expander?: ReactNode;
  onSelect: () => void;
  extra?: object;
}) {
  return (
    <ListItemButton
      selected={selected}
      onClick={onSelect}
      {...(dropTarget !== undefined && { [DROP_TARGET_ATTR]: dropTarget })}
      {...extra}
      sx={{
        pl: expander ? 0.5 : 1.5,
        pr: 1,
        py: 0.5,
        borderRadius: 1,
        outline: over ? 2 : 0,
        outlineStyle: "dashed",
        outlineColor: "secondary.main",
        outlineOffset: -2,
        ...(over && { bgcolor: "action.hover" }),
        ...NO_TOUCH_CALLOUT_SX,
      }}
    >
      {expander}
      <ListItemIcon sx={{ minWidth: 32 }}>{icon}</ListItemIcon>
      <ListItemText
        primary={label}
        slotProps={{ primary: { noWrap: true, fontWeight: selected ? 600 : 400 } }}
        sx={{ minWidth: 0, my: 0 }}
      />
      <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
        {count}
      </Typography>
    </ListItemButton>
  );
}

/** グループの中の文章（ツリーの子） */
function WritingLeaves({
  writings,
  writingBind,
  activeWritingId,
}: {
  writings: WritingSummary[];
  writingBind: Bind<WritingSummary>;
  activeWritingId: string | null;
}) {
  if (writings.length === 0) {
    return (
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", pl: 7, py: 0.5 }}>
        文章はありません
      </Typography>
    );
  }
  return (
    <List disablePadding dense>
      {writings.map((writing) => (
        <ListItemButton
          key={writing.id}
          component={Link}
          href={`/writings/${writing.id}`}
          draggable={false}
          selected={activeWritingId === writing.id}
          {...writingBind(writing)}
          sx={{ pl: 5, pr: 1, py: 0.25, borderRadius: 1, ...NO_TOUCH_CALLOUT_SX }}
        >
          <ListItemIcon sx={{ minWidth: 26 }}>
            <ArticleOutlinedIcon sx={{ fontSize: 18 }} />
          </ListItemIcon>
          <ListItemText
            primary={displayTitle(writing.title)}
            slotProps={{
              primary: {
                noWrap: true,
                variant: "body2",
                color: writing.title ? "text.primary" : "text.secondary",
              },
            }}
            sx={{ minWidth: 0, my: 0 }}
          />
        </ListItemButton>
      ))}
    </List>
  );
}

export interface GroupTreeProps {
  groups: Group[];
  writings: WritingSummary[];
  filter: GroupFilter;
  onFilterChange: (filter: GroupFilter) => void;
  /** 文章を引きずっているときの、指・ポインターの下の置ける場所 */
  dropOver: string | null;
  writingBind: Bind<WritingSummary>;
  groupBind: Bind<Group>;
  /** メニューを開いている・引きずっている文章とグループ */
  activeWritingId: string | null;
  activeGroupId: string | null;
  /** 名前を変えているグループ */
  renamingId: string | null;
  onRename: (group: Group, name: string) => void;
  onRenameEnd: () => void;
  onCreate: (name: string) => void;
}

/**
 * 一覧の左に出すツリー。すべて・未分類・グループ（名前順）を並べ、選んだものの文章だけを右に出す。
 * グループと未分類は開くと中の文章が見え、文章をグループや未分類の上に引きずって移せる
 */
export default function GroupTree({
  groups,
  writings,
  filter,
  onFilterChange,
  dropOver,
  writingBind,
  groupBind,
  activeWritingId,
  activeGroupId,
  renamingId,
  onRename,
  onRenameEnd,
  onCreate,
}: GroupTreeProps) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [creating, setCreating] = useState(false);

  const groupIds = new Set(groups.map((g) => g.id));
  // 消えたグループを指しているものは未分類として扱う
  const groupOf = (w: WritingSummary) => (w.groupId && groupIds.has(w.groupId) ? w.groupId : UNGROUPED);
  const byGroup = new Map<string, WritingSummary[]>();
  for (const w of writings) {
    const key = groupOf(w);
    byGroup.set(key, [...(byGroup.get(key) ?? []), w]);
  }

  function toggle(key: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function expander(key: string, label: string) {
    const open = expanded.has(key);
    return (
      <IconButton
        size="small"
        aria-label={open ? `${label}を閉じる` : `${label}を開く`}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          toggle(key);
        }}
        // 開け閉めのボタンを押しても、行を選んだり長押しのメニューを開いたりしない
        onPointerDown={(e) => e.stopPropagation()}
        sx={{ p: 0.25, mr: 0.25 }}
      >
        <ChevronRightIcon
          fontSize="small"
          sx={{ transition: "transform 150ms", transform: open ? "rotate(90deg)" : "none" }}
        />
      </IconButton>
    );
  }

  const leaves = (key: string) => (
    <Collapse in={expanded.has(key)} unmountOnExit>
      <WritingLeaves
        writings={byGroup.get(key) ?? []}
        writingBind={writingBind}
        activeWritingId={activeWritingId}
      />
    </Collapse>
  );

  return (
    <Box>
      <List disablePadding dense aria-label="グループ">
        <TreeNode
          icon={<CollectionsBookmarkOutlinedIcon fontSize="small" />}
          label="すべて"
          count={writings.length}
          selected={filter === ALL}
          over={false}
          onSelect={() => onFilterChange(ALL)}
        />
        <TreeNode
          icon={<InboxOutlinedIcon fontSize="small" />}
          label="未分類"
          count={byGroup.get(UNGROUPED)?.length ?? 0}
          selected={filter === UNGROUPED}
          dropTarget={UNGROUPED}
          over={dropOver === UNGROUPED}
          expander={expander(UNGROUPED, "未分類")}
          onSelect={() => onFilterChange(UNGROUPED)}
        />
        {leaves(UNGROUPED)}
        {groups.map((group) =>
          renamingId === group.id ? (
            <GroupNameField
              key={group.id}
              initial={group.name}
              onSubmit={(name) => onRename(group, name)}
              onCancel={onRenameEnd}
            />
          ) : (
            <Box key={group.id}>
              <TreeNode
                icon={
                  expanded.has(group.id) ? (
                    <FolderOpenOutlinedIcon fontSize="small" />
                  ) : (
                    <FolderOutlinedIcon fontSize="small" />
                  )
                }
                label={group.name}
                count={byGroup.get(group.id)?.length ?? 0}
                selected={filter === group.id || activeGroupId === group.id}
                dropTarget={group.id}
                over={dropOver === group.id}
                expander={expander(group.id, group.name)}
                onSelect={() => onFilterChange(group.id)}
                extra={groupBind(group)}
              />
              {leaves(group.id)}
            </Box>
          )
        )}
      </List>
      {creating ? (
        <GroupNameField
          initial=""
          onSubmit={(name) => {
            setCreating(false);
            onCreate(name);
          }}
          onCancel={() => setCreating(false)}
        />
      ) : (
        <Button
          size="small"
          startIcon={<AddIcon />}
          onClick={() => setCreating(true)}
          sx={{ mt: 1, ml: 0.5 }}
        >
          グループを作る
        </Button>
      )}
    </Box>
  );
}
