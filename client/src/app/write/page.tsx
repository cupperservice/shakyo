"use client";
import { useRouter } from "next/navigation";
import PageLayout from "@/components/PageLayout";
import WritingEditor from "@/components/WritingEditor";
import { writingsApi } from "@/lib/api";

export default function WritePage() {
  const router = useRouter();
  return (
    <PageLayout>
      <WritingEditor
        onSave={async (input) => {
          await writingsApi.create(input);
          router.push("/writings");
        }}
      />
    </PageLayout>
  );
}
