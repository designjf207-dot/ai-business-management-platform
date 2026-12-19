import { redirect } from "next/navigation";
import { DashboardApp } from "@/components/dashboard/dashboard-app";
import { WorkspaceProvider } from "@/components/dashboard/workspace-context";
import { getWorkspaceData } from "@/lib/workspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "نظرة اليوم" };

export default async function DashboardPage() {
  const data = await getWorkspaceData();
  if (!data) redirect("/login");
  return <WorkspaceProvider initialData={data}><DashboardApp section="overview" /></WorkspaceProvider>;
}
