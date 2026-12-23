"use client";
import { useState } from "react";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import RulingIcon from "./RulingIcon";
import { RULINGS, type Ruling } from "@/lib/handwriting";

interface Props {
  value: Ruling;
  onChange: (ruling: Ruling) => void;
  disabled?: boolean;
}

/** 今の罫線のアイコン。押すと罫線の模様を一覧で出し、選べる */
export default function RulingPicker({ value, onChange, disabled }: Props) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const current = RULINGS.find((r) => r.value === value);

  return (
    <>
      <Tooltip title={`罫線（${current?.label ?? ""}）`}>
        <span>
          <IconButton
            onClick={(e) => setAnchor(e.currentTarget)}
            disabled={disabled}
            aria-label="罫線を選ぶ"
            aria-haspopup="menu"
            aria-expanded={anchor !== null}
            sx={{ border: 1, borderColor: "divider", borderRadius: 1 }}
          >
            <RulingIcon ruling={value} />
          </IconButton>
        </span>
      </Tooltip>
      <Menu
        anchorEl={anchor}
        open={anchor !== null}
        onClose={() => setAnchor(null)}
        slotProps={{ list: { sx: { display: "flex", gap: 1, px: 1 }, "aria-label": "罫線" } }}
      >
        {RULINGS.map((r) => (
          <MenuItem
            key={r.value}
            selected={r.value === value}
            onClick={() => {
              onChange(r.value);
              setAnchor(null);
            }}
            sx={{ flexDirection: "column", gap: 0.5, px: 1.5, py: 1, borderRadius: 1 }}
          >
            <Box sx={{ color: r.value === value ? "secondary.main" : "text.primary", display: "grid" }}>
              <RulingIcon ruling={r.value} sx={{ fontSize: 48 }} />
            </Box>
            <Typography variant="caption">{r.label}</Typography>
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
