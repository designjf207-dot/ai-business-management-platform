import { notFound, redirect } from "next/navigation";
import { DashboardApp } from "@/components/dashboard/dashboard-app";
import { WorkspaceProvider } from "@/components/dashboard/workspace-context";
import { getWorkspaceData } from "@/lib/workspace";
import type { Section } from "@/lib/types";

export const dynamic = "force-dynamic";

const sections: Section[] = ["inbox", "clients", "orders", "billing", "calendar", "tasks", "reports", "settings"];

export default async function DashboardSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section: value } = await params;
  if (!sections.includes(value as Section)) notFound();
  const section = value as Section;
  const data = await getWorkspaceData();
  if (!data) redirect("/login");
  return <WorkspaceProvider initialData={data}><DashboardApp section={section} /></WorkspaceProvider>;
}
