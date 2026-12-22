"use client";
import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import Container from "@mui/material/Container";
import Header from "./Header";
import { useRequireAuth } from "@/lib/use-require-auth";

/** ログインが要る画面の共通の枠（ヘッダーと本文） */
export default function PageLayout({ children }: { children: ReactNode }) {
  const ready = useRequireAuth();
  return (
    <>
      <Header />
      <Container maxWidth="lg" sx={{ py: 3 }}>
        {ready ? (
          children
        ) : (
          <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
            <CircularProgress />
          </Box>
        )}
      </Container>
    </>
  );
}
