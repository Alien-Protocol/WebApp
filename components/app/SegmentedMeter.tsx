export function SegmentedMeter({ percent }: { percent: number }) {
  return (
    <div aria-hidden="true" className="mx-2 -skew-x-[36deg] rounded-[2px] bg-linear-to-r from-white to-neutral-500 p-[2px] shadow-[0_0_8px_#ffffff40]">
      <div className="bg-black px-1 py-[3px]">
        <div
          className="h-3.5 bg-neutral-800 [mask-image:repeating-linear-gradient(90deg,black_0_12px,transparent_12px_16px)]"
        >
          <div
            className="utilization-fill relative h-full overflow-hidden bg-linear-to-r from-white to-neutral-300"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
    </div>
  );
}
