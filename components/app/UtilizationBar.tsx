import { formatAmount } from "@/lib/format";
import { cn } from "@/lib/cn";
import { SegmentedMeter } from "./SegmentedMeter";

export function UtilizationBar({
  pool,
  className,
}: {
  pool: { totalSupply: number; totalBorrowed: number };
  className?: string;
}) {
  const pct = Math.min(100, Math.max(0, pool.totalSupply > 0 ? 100 * pool.totalBorrowed / pool.totalSupply : 0));
  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-baseline justify-between">
        <span className="font-orbitron text-[11px] font-semibold uppercase tracking-[0.16em] text-white/45">
          Utilization
        </span>
        <span className="text-base tabular-nums text-white">
          {formatAmount(pct)}%
        </span>
      </div>
      <SegmentedMeter percent={pct} />
    </div>
  );
}
