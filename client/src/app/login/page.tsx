"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { ApiError, authApi } from "@/lib/api";
import { SCRIPT } from "@/lib/washi";
import Seal from "@/components/Seal";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await authApi.login(email, password);
      router.replace("/writings");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "ログインできませんでした");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Container maxWidth="xs" sx={{ py: 8 }}>
      <Paper variant="outlined" sx={{ p: 4, boxShadow: "0 12px 30px rgba(60, 40, 20, 0.08)" }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 1 }}>
          <Seal size={40} />
          <Typography component="h1" sx={{ fontFamily: SCRIPT, fontSize: 34, lineHeight: 1 }}>
            shakyo
          </Typography>
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          英文を、一字ずつ手で書き写す。
        </Typography>
        <Box component="form" onSubmit={handleSubmit} sx={{ display: "grid", gap: 2 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField
            label="メールアドレス"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            fullWidth
          />
          <TextField
            label="パスワード"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            fullWidth
          />
          <Button type="submit" variant="contained" size="large" disabled={submitting}>
            ログイン
          </Button>
        </Box>
      </Paper>
      <Box sx={{ textAlign: "center", mt: 2 }}>
        <Button component={Link} href="/" color="inherit" size="small" sx={{ color: "text.secondary" }}>
          トップへ戻る
        </Button>
      </Box>
    </Container>
  );
}
