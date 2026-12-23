"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined";
import PageLayout from "@/components/PageLayout";
import WritingEditor from "@/components/WritingEditor";
import { groupsApi, writingsApi, type Group } from "@/lib/api";

export default function WritePage() {
  const router = useRouter();
  // 一覧でグループを選んで「新規作成」を押したときは ?group= にその ID が付く。そのグループに入れて保存する
  const [group, setGroup] = useState<Group | null>(null);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("group");
    if (!id) return;
    groupsApi
      .list()
      .then((groups) => setGroup(groups.find((g) => g.id === id) ?? null))
      // グループが読めなくても書けるようにし、未分類で保存する
      .catch(() => setGroup(null));
  }, []);

  return (
    <PageLayout>
      {group && (
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 1.5, color: "text.secondary" }}>
          <FolderOutlinedIcon fontSize="small" />
          <Typography variant="body2">
            グループ「{group.name}」に保存します
          </Typography>
        </Box>
      )}
      <WritingEditor
        onSave={async (input) => {
          await writingsApi.create({ ...input, groupId: group?.id ?? null });
          router.push("/writings");
        }}
      />
    </PageLayout>
  );
}
