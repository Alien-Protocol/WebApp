import Image from "next/image";

export function AlienSkeleton() {
  return (
    <div role="status" aria-label="Loading protocol data" className="space-y-5">
      <div aria-hidden="true" className="flex items-center gap-4">
        <div className="relative grid size-12 place-items-center">
          <span className="absolute inset-0 rounded-full border border-white/15 border-t-emerald-200 motion-safe:animate-spin" />
          <Image alt="" src="/Alien-Protocol_2.png" width={30} height={30} />
        </div>
        <div className="alien-skeleton-bar h-6 w-40" />
      </div>
      <div aria-hidden="true" className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map(key => <div key={key} className="space-y-4 border border-white/15 bg-black/60 p-5">
          <div className="alien-skeleton-bar h-2 w-24" />
          <div className="alien-skeleton-bar h-6 w-28" />
        </div>)}
      </div>
      <div aria-hidden="true" className="space-y-5 border border-white/15 bg-black/60 p-5">
        {[0, 1, 2].map(key => <div key={key} className="flex items-center gap-4">
          <div className="alien-skeleton-bar size-8 rounded-full" />
          <div className="alien-skeleton-bar h-3 w-1/3" />
          <div className="alien-skeleton-bar ml-auto h-3 w-1/6" />
        </div>)}
      </div>
    </div>
  );
}
