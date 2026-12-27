import { useRef, useState } from 'react';
import type { CropRegion } from '../types/situation';

interface RegionSelectorProps {
  active: boolean;
  region: CropRegion | null;
  onChange: (region: CropRegion | null) => void;
  onDone: () => void;
}

export function RegionSelector({ active, region, onChange, onDone }: RegionSelectorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [draft, setDraft] = useState<CropRegion | null>(null);

  const toNormalized = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  const displayBox = draft ?? region;

  if (!active && !region) return null;

  return (
    <div
      ref={containerRef}
      className={`absolute inset-0 z-10 select-none ${
        active ? 'cursor-crosshair bg-black/35' : 'pointer-events-none'
      }`}
      onPointerDown={(e) => {
        if (!active) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const pt = toNormalized(e.clientX, e.clientY);
        setDragStart(pt);
        setDraft({ x: pt.x, y: pt.y, w: 0, h: 0 });
      }}
      onPointerMove={(e) => {
        if (!active || !dragStart) return;
        const pt = toNormalized(e.clientX, e.clientY);
        const x = Math.min(dragStart.x, pt.x);
        const y = Math.min(dragStart.y, pt.y);
        const w = Math.abs(pt.x - dragStart.x);
        const h = Math.abs(pt.y - dragStart.y);
        setDraft({ x, y, w, h });
      }}
      onPointerUp={() => {
        if (!active || !draft) {
          setDragStart(null);
          return;
        }
        setDragStart(null);
        if (draft.w >= 0.08 && draft.h >= 0.08) {
          onChange(draft);
        }
        setDraft(null);
        onDone();
      }}
    >
      {active && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-md bg-[#141312]/92 border border-[#e5a23a]/50 text-xs font-medium text-[#f2ede4] pointer-events-none whitespace-nowrap">
          Click and drag around the part of your screen to watch
        </div>
      )}

      {displayBox && displayBox.w > 0.01 && displayBox.h > 0.01 && (
        <div
          className="absolute border-2 border-[#e5a23a] bg-[#e5a23a]/10 rounded-sm"
          style={{
            left: `${displayBox.x * 100}%`,
            top: `${displayBox.y * 100}%`,
            width: `${displayBox.w * 100}%`,
            height: `${displayBox.h * 100}%`,
          }}
        >
          <span className="absolute -top-6 left-0 font-mono text-[10px] font-medium text-[#e5a23a] bg-[#141312]/92 px-1.5 py-0.5 rounded">
            Crop {Math.round(displayBox.w * 100)}% × {Math.round(displayBox.h * 100)}%
          </span>
        </div>
      )}
    </div>
  );
}
