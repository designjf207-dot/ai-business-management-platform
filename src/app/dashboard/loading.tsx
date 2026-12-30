import { Skeleton } from "@/components/ui";

export default function DashboardLoading() {
  return (
    <div className="min-h-screen bg-canvas lg:pr-[244px]">
      <div className="fixed inset-y-0 right-0 hidden w-[244px] bg-forest lg:block" />
      <div className="h-[64px] border-b border-line bg-surface" />
      <main className="mx-auto max-w-[1580px] p-4 sm:p-6 lg:p-7">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <Skeleton className="h-8 w-52" />
            <Skeleton className="mt-2.5 h-4 w-72" />
          </div>
          <Skeleton className="h-10 w-32" />
        </div>
        <Skeleton className="mb-5 h-40 w-full rounded-[22px]" />
        <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-36 rounded-[18px]" />
          ))}
        </div>
        <div className="grid gap-5 xl:grid-cols-2">
          <Skeleton className="h-80 rounded-[18px]" />
          <Skeleton className="h-80 rounded-[18px]" />
        </div>
      </main>
    </div>
  );
}
