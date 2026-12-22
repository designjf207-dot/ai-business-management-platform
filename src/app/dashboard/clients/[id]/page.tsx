import { redirect } from "next/navigation";
import { DashboardApp } from "@/components/dashboard/dashboard-app";
import { WorkspaceProvider } from "@/components/dashboard/workspace-context";
import { ClientProfile } from "@/components/dashboard/client-profile";
import { getWorkspaceData } from "@/lib/workspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "ملف العميل" };

export default async function ClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await getWorkspaceData();
  if (!data) redirect("/login");
  return (
    <WorkspaceProvider initialData={data}>
      <DashboardApp section="clients">
        <ClientProfile clientId={id} />
      </DashboardApp>
    </WorkspaceProvider>
  );
}
