import { Skeleton } from "@/components/ui";

export default function DashboardLoading() {
  return <div className="min-h-screen bg-canvas lg:pr-[252px]"><div className="fixed inset-y-0 right-0 hidden w-[252px] bg-forest lg:block" /><div className="h-[74px] border-b border-line bg-white" /><main className="p-4 sm:p-8"><div className="mb-7 flex items-end justify-between"><div><Skeleton className="h-8 w-52" /><Skeleton className="mt-3 h-4 w-72" /></div><Skeleton className="h-10 w-32" /></div><Skeleton className="mb-5 h-44 w-full rounded-[24px]" /><div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">{Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-40 rounded-[20px]" />)}</div><div className="grid gap-5 xl:grid-cols-2"><Skeleton className="h-80 rounded-[20px]" /><Skeleton className="h-80 rounded-[20px]" /></div></main></div>;
}
