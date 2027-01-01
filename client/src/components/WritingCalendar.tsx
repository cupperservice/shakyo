"use client";
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import Link from "next/link";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import ClickAwayListener from "@mui/material/ClickAwayListener";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import Paper from "@mui/material/Paper";
import Popper from "@mui/material/Popper";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import type { Theme } from "@mui/material/styles";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import Seal from "@/components/Seal";
import type { WritingSummary } from "@/lib/api";
import { addMonths, dayKey, monthKey, monthOf, monthWeeks } from "@/lib/calendar";
import { displayTitle, formatTime } from "@/lib/format";
import { useCalendarMonth } from "@/lib/list-view";

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

// 通り過ぎただけの日では開かず、日から一覧へカーソルを移す間は閉じない
const HOVER_OPEN_MS = 120;
const HOVER_CLOSE_MS = 250;

/** 文章の一覧を開いている日 */
interface OpenDay {
  key: string;
  anchor: HTMLElement;
  /** 押して開いた。カーソルが離れても閉じない */
  pinned: boolean;
}

/**
 * 1か月のカレンダー。文章を作った日に朱印を押し、作った件数を出す。グループに関わらず、すべての文章を数える。
 * 朱印のある日にカーソルを当てるか、日を押すと、その日の文章の一覧を出す（iPad は押して出す）
 */
export default function WritingCalendar({ writings }: { writings: WritingSummary[] }) {
  const [month, setMonth] = useCalendarMonth();
  const [openDay, setOpenDay] = useState<OpenDay | null>(null);
  const hoverTimer = useRef<number | undefined>(undefined);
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

  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);

  function show(next: OpenDay | null) {
    window.clearTimeout(hoverTimer.current);
    setOpenDay(next);
  }

  // カーソルで開け閉めするのはマウスだけ。指とペンは、押したときの click で開け閉めする
  function enterDay(event: PointerEvent<HTMLElement>, key: string) {
    if (event.pointerType !== "mouse") return;
    const anchor = event.currentTarget;
    window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(
      () => setOpenDay((prev) => (prev?.pinned || prev?.key === key ? prev : { key, anchor, pinned: false })),
      HOVER_OPEN_MS
    );
  }

  function leave(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== "mouse") return;
    window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => setOpenDay((prev) => (prev?.pinned ? prev : null)), HOVER_CLOSE_MS);
  }

  function changeMonth(next: typeof month) {
    show(null);
    setMonth(next);
  }

  useEffect(() => {
    if (!openDay) return;
    const { anchor } = openDay;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      window.clearTimeout(hoverTimer.current);
      setOpenDay(null);
      anchor.focus();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [openDay]);

  const wide = useMediaQuery((theme: Theme) => theme.breakpoints.up("sm"));
  const now = new Date();
  const today = dayKey(now);
  const isThisMonth = monthKey(month) === monthKey(monthOf(now));

  return (
    <Paper variant="outlined" sx={{ p: { xs: 1, sm: 2 } }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mb: 1 }}>
        <IconButton aria-label="前の月" onClick={() => changeMonth(addMonths(month, -1))}>
          <ChevronLeftIcon />
        </IconButton>
        <Typography component="h2" variant="h6" aria-live="polite" sx={{ minWidth: 120, textAlign: "center" }}>
          {month.year}年{month.month}月
        </Typography>
        {/* 先の月にはまだ何もないので、今月より先へは進めない */}
        <IconButton
          aria-label="次の月"
          disabled={monthKey(month) >= monthKey(monthOf(now))}
          onClick={() => changeMonth(addMonths(month, 1))}
        >
          <ChevronRightIcon />
        </IconButton>
        <Button size="small" disabled={isThisMonth} onClick={() => changeMonth(monthOf(now))} sx={{ ml: "auto" }}>
          今月
        </Button>
      </Box>
      <Box
        component="table"
        aria-label={`${month.year}年${month.month}月のカレンダー`}
        sx={{
          width: "100%",
          tableLayout: "fixed",
          borderCollapse: "collapse",
          "& th": { py: 0.5, fontSize: 12, fontWeight: 400, color: "text.secondary" },
          "& td": { height: { xs: 72, sm: 92 }, p: 0, border: 1, borderColor: "divider" },
        }}
      >
        <thead>
          <tr>
            {WEEKDAYS.map((name) => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthWeeks(month).map((week, i) => (
            <tr key={i}>
              {week.map((day, j) => {
                if (day === null) return <td key={j} />;
                const key = `${monthKey(month)}-${String(day).padStart(2, "0")}`;
                const count = byDay.get(key)?.length ?? 0;
                const selected = key === openDay?.key;
                const dayNumber = (
                  <Box
                    component="span"
                    sx={{
                      fontSize: 13,
                      lineHeight: "20px",
                      ...(key === today
                        ? { px: 0.75, borderRadius: 1, bgcolor: "text.primary", color: "background.paper" }
                        : { color: count > 0 ? "text.primary" : "text.secondary" }),
                    }}
                  >
                    {day}
                  </Box>
                );
                const cellSx = {
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "flex-start",
                  gap: 0.25,
                  width: "100%",
                  height: "100%",
                  pt: 0.5,
                } as const;
                return (
                  <Box component="td" key={j} aria-current={key === today ? "date" : undefined}>
                    {count === 0 ? (
                      <Box sx={cellSx}>{dayNumber}</Box>
                    ) : (
                      <ButtonBase
                        aria-label={`${month.month}月${day}日 ${count}件`}
                        aria-haspopup="dialog"
                        aria-expanded={selected}
                        data-calendar-day={key}
                        onPointerEnter={(event) => enterDay(event, key)}
                        onPointerLeave={leave}
                        onClick={(event) =>
                          show(selected && openDay?.pinned ? null : { key, anchor: event.currentTarget, pinned: true })
                        }
                        focusRipple
                        sx={{
                          ...cellSx,
                          fontFamily: "inherit",
                          outline: selected ? 2 : 0,
                          outlineStyle: "solid",
                          outlineColor: "secondary.main",
                          outlineOffset: -2,
                          bgcolor: selected ? "action.selected" : "transparent",
                          "&:hover": { bgcolor: "action.hover" },
                          "&.Mui-focusVisible": { bgcolor: "action.focus" },
                        }}
                      >
                        {dayNumber}
                        <Seal size={wide ? 34 : 24} />
                        <Typography component="span" variant="caption" sx={{ lineHeight: 1.3 }}>
                          {count}件
                        </Typography>
                      </ButtonBase>
                    )}
                  </Box>
                );
              })}
            </tr>
          ))}
        </tbody>
      </Box>
      {openDay && (
        <DayPopup
          key={openDay.key}
          openDay={openDay}
          writings={byDay.get(openDay.key) ?? []}
          onPointerEnter={() => window.clearTimeout(hoverTimer.current)}
          onPointerLeave={leave}
          onClose={() => show(null)}
        />
      )}
    </Paper>
  );
}

/** その日に作った文章の一覧。選ぶと編集できる画面へ移る */
function DayPopup({
  openDay,
  writings,
  onPointerEnter,
  onPointerLeave,
  onClose,
}: {
  openDay: OpenDay;
  writings: WritingSummary[];
  onPointerEnter: () => void;
  onPointerLeave: (event: PointerEvent<HTMLElement>) => void;
  onClose: () => void;
}) {
  const [, month, day] = openDay.key.split("-").map(Number);
  const title = `${month}月${day}日に書いた文章`;
  return (
    <ClickAwayListener
      // 日を押したときの開け閉めは、日のボタンに任せる
      onClickAway={(event) => {
        if (!(event.target instanceof Element && event.target.closest("[data-calendar-day]"))) onClose();
      }}
    >
      {/* カレンダーの中に置き、日のボタンから Tab で移れるようにする */}
      <Popper
        open
        disablePortal
        anchorEl={openDay.anchor}
        placement="bottom"
        modifiers={[{ name: "preventOverflow", options: { padding: 8 } }]}
        role="dialog"
        aria-label={title}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        sx={{ zIndex: "tooltip", width: 280, maxWidth: "calc(100vw - 16px)" }}
      >
        <Paper elevation={6} sx={{ overflow: "hidden", border: 1, borderColor: "divider" }}>
          <Typography variant="caption" component="p" color="text.secondary" sx={{ px: 2, pt: 1 }}>
            {title}
          </Typography>
          <List dense disablePadding sx={{ maxHeight: 300, overflowY: "auto", pb: 0.5 }}>
            {writings.map((writing) => (
              <ListItemButton key={writing.id} component={Link} href={`/writings/${writing.id}`} sx={{ gap: 1.5, py: 1 }}>
                <ListItemText
                  primary={displayTitle(writing.title)}
                  slotProps={{
                    primary: { noWrap: true, fontWeight: 600, color: writing.title ? "text.primary" : "text.secondary" },
                  }}
                  sx={{ minWidth: 0 }}
                />
                <Typography variant="body2" color="text.secondary">
                  {formatTime(writing.createdAt)}
                </Typography>
              </ListItemButton>
            ))}
          </List>
        </Paper>
      </Popper>
    </ClickAwayListener>
  );
}
