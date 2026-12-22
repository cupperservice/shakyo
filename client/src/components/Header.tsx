"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Toolbar from "@mui/material/Toolbar";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import DarkModeIcon from "@mui/icons-material/DarkMode";
import LightModeIcon from "@mui/icons-material/LightMode";
import { useColorMode } from "@/context/ColorModeContext";
import { authApi } from "@/lib/api";

export default function Header() {
  const router = useRouter();
  const { mode, toggleColorMode } = useColorMode();

  async function handleLogout() {
    await authApi.logout();
    router.replace("/login");
  }

  return (
    <AppBar position="static" elevation={0}>
      <Toolbar>
        <Typography
          variant="h6"
          component={Link}
          href="/"
          sx={{ color: "inherit", textDecoration: "none", fontWeight: 700 }}
        >
          shakyo
        </Typography>
        <Box sx={{ flexGrow: 1, display: "flex", gap: 1, ml: 3 }}>
          <Button color="inherit" component={Link} href="/">
            一覧
          </Button>
          <Button color="inherit" component={Link} href="/write">
            書く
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
