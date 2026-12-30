"use client";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Divider from "@mui/material/Divider";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import CreateIcon from "@mui/icons-material/Create";
import PaletteIcon from "@mui/icons-material/Palette";
import TouchAppIcon from "@mui/icons-material/TouchApp";
import type { FingerDrawing } from "@/lib/finger-setting";
import { PEN_COLORS, PEN_WIDTHS, type PenStyle } from "@/lib/handwriting";
import EraserIcon from "./EraserIcon";
import type { ToolMode } from "./HandwritingCanvas";

interface Props {
  mode: ToolMode;
  onModeChange: (mode: ToolMode) => void;
  pen: PenStyle;
  onPenChange: (pen: PenStyle) => void;
  finger: FingerDrawing;
  disabled?: boolean;
}

// iPad で指やペンで押しやすい大きさ
const SWATCH_SIZE = 36;

function swatchSx(selected: boolean) {
  return {
    width: SWATCH_SIZE,
    height: SWATCH_SIZE,
    borderRadius: "50%",
    flexShrink: 0,
    // 選んでいる色は、外側に輪を出す
    boxShadow: (theme: { palette: { primary: { main: string } } }) =>
      selected ? `0 0 0 2px #ffffff, 0 0 0 4px ${theme.palette.primary.main}` : "none",
    border: "1px solid rgba(0, 0, 0, 0.2)",
  } as const;
}

/** ペンと消しゴムの切り替え、「指で書く」の切り替え（タッチが使える端末だけ）、ペンの色と太さ。色か太さを選ぶとペンに戻る */
export default function PenToolbar({ mode, onModeChange, pen, onPenChange, finger, disabled = false }: Props) {
  const isPresetColor = PEN_COLORS.some((c) => c.value === pen.color);

  function choose(next: PenStyle) {
    onPenChange(next);
    onModeChange("pen");
  }

  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
      <ToggleButtonGroup
        value={mode}
        exclusive
        size="small"
        disabled={disabled}
        onChange={(_, next: ToolMode | null) => next && onModeChange(next)}
        aria-label="道具"
      >
        <Tooltip title="ペン">
          <ToggleButton value="pen" aria-label="ペン" sx={{ px: 1.5 }}>
            <CreateIcon />
          </ToggleButton>
        </Tooltip>
        <Tooltip title="消しゴム">
          <ToggleButton value="eraser" aria-label="消しゴム" sx={{ px: 1.5 }}>
            <EraserIcon />
          </ToggleButton>
        </Tooltip>
      </ToggleButtonGroup>

      {finger.available && (
        <ToggleButton
          value="finger"
          selected={finger.enabled}
          onChange={() => finger.choose(!finger.enabled)}
          size="small"
          disabled={disabled}
          sx={{ gap: 0.5, px: 1.5 }}
        >
          <TouchAppIcon />
          指で書く
        </ToggleButton>
      )}

      <Divider orientation="vertical" flexItem />

      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }} role="group" aria-label="色">
        {PEN_COLORS.map((color) => (
          <Tooltip key={color.value} title={color.label}>
            <ButtonBase
              aria-label={color.label}
              aria-pressed={mode === "pen" && pen.color === color.value}
              disabled={disabled}
              onClick={() => choose({ ...pen, color: color.value })}
              sx={{ ...swatchSx(mode === "pen" && pen.color === color.value), bgcolor: color.value }}
            />
          </Tooltip>
        ))}
        {/* 決まった色にない色は、カラーピッカーで選ぶ */}
        <Tooltip title="ほかの色">
          <ButtonBase
            component="label"
            aria-label="ほかの色"
            disabled={disabled}
            sx={{
              ...swatchSx(mode === "pen" && !isPresetColor),
              position: "relative",
              bgcolor: isPresetColor ? "background.paper" : pen.color,
              color: isPresetColor ? "text.secondary" : "#ffffff",
            }}
          >
            <PaletteIcon fontSize="small" />
            <Box
              component="input"
              type="color"
              value={pen.color}
              disabled={disabled}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                choose({ ...pen, color: e.target.value.toLowerCase() })
              }
              sx={{ position: "absolute", inset: 0, opacity: 0, cursor: "pointer", width: "100%", height: "100%" }}
            />
          </ButtonBase>
        </Tooltip>
      </Box>

      <Divider orientation="vertical" flexItem />

      <ToggleButtonGroup
        value={mode === "pen" ? pen.width : null}
        exclusive
        size="small"
        disabled={disabled}
        onChange={(_, next: number | null) => next !== null && choose({ ...pen, width: next })}
        aria-label="太さ"
      >
        {PEN_WIDTHS.map((width) => (
          <ToggleButton key={width.value} value={width.value} aria-label={width.label} sx={{ gap: 1, px: 1.5 }}>
            <Box
              sx={{
                width: width.value * 2 + 2,
                height: width.value * 2 + 2,
                borderRadius: "50%",
                bgcolor: pen.color,
              }}
            />
            {width.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </Box>
  );
}
