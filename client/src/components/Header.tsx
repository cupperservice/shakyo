"use client";
import { useEffect, useState } from "react";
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

/** guest は、ログインが要らない画面（お手本）のヘッダー */
export default function Header({ guest = false }: { guest?: boolean }) {
  const router = useRouter();
  const { mode, toggleColorMode } = useColorMode();

  // お手本の画面はログインしていても開ける。確かめるまでは、どちらのボタンも出さない
  const [loggedIn, setLoggedIn] = useState<boolean | null>(guest ? null : true);

  useEffect(() => {
    if (!guest) return;
    let active = true;
    void authApi.hasSession().then((result) => active && setLoggedIn(result));
    return () => {
      active = false;
    };
  }, [guest]);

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
          href={guest ? "/" : "/writings"}
          aria-label="shakyo"
          sx={{ display: "flex", alignItems: "center", gap: 1.25, color: "inherit", textDecoration: "none" }}
        >
          <Seal size={32} />
          <Box component="span" sx={{ fontFamily: SCRIPT, fontSize: 26, lineHeight: 1 }}>
            shakyo
          </Box>
        </Box>
        <Box sx={{ flexGrow: 1, display: "flex", gap: 1, ml: 3 }}>
          {guest && (
            <Button color="inherit" component={Link} href="/texts">
              お手本
            </Button>
          )}
          {loggedIn && (
            <Button color="inherit" component={Link} href="/writings">
              一覧
            </Button>
          )}
        </Box>
        <Tooltip title={mode === "light" ? "ダークモードにする" : "ライトモードにする"}>
          <IconButton color="inherit" onClick={toggleColorMode}>
            {mode === "light" ? <DarkModeIcon /> : <LightModeIcon />}
          </IconButton>
        </Tooltip>
        {guest && loggedIn === false && (
          <Button color="inherit" component={Link} href="/login">
            ログイン
          </Button>
        )}
        {!guest && (
          <Button color="inherit" onClick={handleLogout}>
            ログアウト
          </Button>
        )}
      </Toolbar>
    </AppBar>
  );
}
