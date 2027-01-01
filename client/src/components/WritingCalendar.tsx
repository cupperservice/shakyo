"use client";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import type { Theme } from "@mui/material/styles";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import Seal from "@/components/Seal";
import { addMonths, dayKey, monthKey, monthOf, monthWeeks, type YearMonth } from "@/lib/calendar";

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

/**
 * 1か月のカレンダー。文章を作った日に朱印を押し、作った件数を出す。
 * 朱印のある日を押すと選び、もう一度押すと選ぶのをやめる
 */
export default function WritingCalendar({
  month,
  onMonthChange,
  counts,
  selectedDay,
  onSelectDay,
}: {
  month: YearMonth;
  onMonthChange: (month: YearMonth) => void;
  /** 日（dayKey）ごとの件数 */
  counts: ReadonlyMap<string, number>;
  selectedDay: string | null;
  onSelectDay: (day: string | null) => void;
}) {
  const wide = useMediaQuery((theme: Theme) => theme.breakpoints.up("sm"));
  const now = new Date();
  const today = dayKey(now);
  const isThisMonth = monthKey(month) === monthKey(monthOf(now));

  return (
    <Paper variant="outlined" sx={{ p: { xs: 1, sm: 2 } }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mb: 1 }}>
        <IconButton aria-label="前の月" onClick={() => onMonthChange(addMonths(month, -1))}>
          <ChevronLeftIcon />
        </IconButton>
        <Typography component="h2" variant="h6" aria-live="polite" sx={{ minWidth: 120, textAlign: "center" }}>
          {month.year}年{month.month}月
        </Typography>
        {/* 先の月にはまだ何もないので、今月より先へは進めない */}
        <IconButton
          aria-label="次の月"
          disabled={monthKey(month) >= monthKey(monthOf(now))}
          onClick={() => onMonthChange(addMonths(month, 1))}
        >
          <ChevronRightIcon />
        </IconButton>
        <Button size="small" disabled={isThisMonth} onClick={() => onMonthChange(monthOf(now))} sx={{ ml: "auto" }}>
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
                const count = counts.get(key) ?? 0;
                const selected = key === selectedDay;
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
                        aria-pressed={selected}
                        onClick={() => onSelectDay(selected ? null : key)}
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
    </Paper>
  );
}
