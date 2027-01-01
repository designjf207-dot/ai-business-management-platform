import { notFound, redirect } from "next/navigation";
import { DashboardApp } from "@/components/dashboard/dashboard-app";
import { WorkspaceProvider } from "@/components/dashboard/workspace-context";
import { getWorkspaceData } from "@/lib/workspace";
import type { Section } from "@/lib/types";

export const dynamic = "force-dynamic";

const sections: Section[] = [
  "my-day",
  "inbox",
  "clients",
  "pipeline",
  "orders",
  "billing",
  "finance",
  "calendar",
  "tasks",
  "reports",
  "intelligence",
  "automation",
  "tools",
  "settings",
];

export default async function DashboardSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section: value } = await params;
  if (!sections.includes(value as Section)) notFound();
  const section = value as Section;
  const data = await getWorkspaceData();
  if (!data) redirect("/login");
  return <WorkspaceProvider initialData={data}><DashboardApp section={section} /></WorkspaceProvider>;
}
