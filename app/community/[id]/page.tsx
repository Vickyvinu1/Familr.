import type { Metadata } from "next";
import { CommunityPage } from "@/components/community-page";

export const metadata: Metadata = { title: "Community" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <CommunityPage id={(await params).id} />;
}
