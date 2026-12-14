import { useId } from "react";
import { formatHf } from "@/lib/format";
import { healthBand, healthLabel } from "@/lib/protocol/math";

export function HealthFactorGauge({ hf, message }: { hf: number | "inf" | null; message?: string }) {
  const segmentsId = useId();
  const percent = hf === null ? null : hf === "inf" ? 100 : (Math.min(2.2, Math.max(0, hf)) / 2.2) * 100;

  return (
    <div data-health-band={hf === null ? "unknown" : healthBand(hf)} className="flex items-center gap-4">
      <div className="relative grid size-20 shrink-0 place-items-center">
        <svg aria-hidden="true" viewBox="0 0 80 80" className="absolute inset-0 size-full">
          <defs>
            <mask id={segmentsId}>
              {Array.from({ length: 16 }, (_, index) => (
                <path
                  key={index}
                  transform={`rotate(${index * 22.5} 40 40)`}
                  d="M40 5 A35 35 0 0 1 50.2 6.5 L45.7 12.6 A28 28 0 0 0 37.5 12.1 Z"
                  fill="white"
                />
              ))}
            </mask>
          </defs>
          <circle cx="40" cy="40" r="37.5" fill="#020d1b" stroke="currentColor" strokeWidth="1.5"
            className="[filter:drop-shadow(0_0_1px_currentColor)]" />
          <g mask={`url(#${segmentsId})`} fill="none" stroke="currentColor" strokeWidth="12">
            <circle cx="40" cy="40" r="32" opacity=".2" />
            {percent !== null && <circle cx="40" cy="40" r="32" pathLength="100" transform="rotate(-90 40 40)"
              className="health-ring-fill" strokeDasharray="100 100" strokeDashoffset={100 - percent} />}
          </g>
        </svg>
        <span className="relative text-base font-semibold tabular-nums">{hf === null ? "N/A" : formatHf(hf)}</span>
      </div>
      <div className="space-y-1">
        <p className="font-orbitron text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">Health factor</p>
        <p className="font-medium">{hf === null ? "Awaiting data" : healthLabel(hf)}</p>
        <p className="text-sm leading-relaxed text-white/45">
          {message ?? (hf === "inf" ? "You have no outstanding debt." : "Below 1.00, your collateral may be liquidated.")}
        </p>
      </div>
    </div>
  );
}
