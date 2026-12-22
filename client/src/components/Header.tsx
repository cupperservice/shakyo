"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Toolbar from "@mui/material/Toolbar";
import Tooltip from "@mui/material/Tooltip";
import DarkModeIcon from "@mui/icons-material/DarkMode";
import LightModeIcon from "@mui/icons-material/LightMode";
import { useColorMode } from "@/context/ColorModeContext";
import { authApi } from "@/lib/api";
import { SCRIPT } from "@/lib/washi";
import Seal from "./Seal";

export default function Header() {
  const router = useRouter();
  const { mode, toggleColorMode } = useColorMode();

  async function handleLogout() {
    await authApi.logout();
    router.replace("/");
  }

  return (
    <AppBar position="static" elevation={0}>
      <Toolbar>
        {/* ロゴ：朱印の「写」と筆記体の shakyo */}
        <Box
          component={Link}
          href="/writings"
          aria-label="shakyo"
          sx={{ display: "flex", alignItems: "center", gap: 1.25, color: "inherit", textDecoration: "none" }}
        >
          <Seal size={32} />
          <Box component="span" sx={{ fontFamily: SCRIPT, fontSize: 26, lineHeight: 1 }}>
            shakyo
          </Box>
        </Box>
        <Box sx={{ flexGrow: 1, display: "flex", gap: 1, ml: 3 }}>
          <Button color="inherit" component={Link} href="/writings">
            一覧
          </Button>
        </Box>
        <Tooltip title={mode === "light" ? "ダークモードにする" : "ライトモードにする"}>
          <IconButton color="inherit" onClick={toggleColorMode}>
            {mode === "light" ? <DarkModeIcon /> : <LightModeIcon />}
          </IconButton>
        </Tooltip>
        <Button color="inherit" onClick={handleLogout}>
          ログアウト
        </Button>
      </Toolbar>
    </AppBar>
  );
}
