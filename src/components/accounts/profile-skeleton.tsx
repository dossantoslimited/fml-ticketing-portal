import { Card, Skeleton } from "@/components/ui/primitives";

/** Placeholder while a passenger or customer profile loads. */
export function ProfileSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-5">
      <span className="sr-only">Loading profile</span>
      <div className="flex flex-col gap-3" aria-hidden="true">
        <Skeleton className="w-32" />
        <Skeleton className="h-7 w-64" />
      </div>
      <div className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr))]" aria-hidden="true">
        {[0, 1].map((i) => (
          <Card key={i} className="flex flex-col gap-4 p-4.5">
            <Skeleton className="w-1/3" />
            <Skeleton className="w-3/4" />
            <Skeleton className="w-2/3" />
            <Skeleton className="w-1/2" />
          </Card>
        ))}
      </div>
    </div>
  );
}
