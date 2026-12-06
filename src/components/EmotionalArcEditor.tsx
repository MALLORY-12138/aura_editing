import { useRef } from 'react';
import type { ArcPreset, ArcState } from '../types';
import { computeIntensityPct, formatMMSS, getArcPresetCoordinates } from '../data/initialProject';

interface EmotionalArcEditorProps {
  arc: ArcState;
  targetDuration: number;
  variant: 'compact' | 'wide';
  onChange: (next: ArcState) => void;
}

export function EmotionalArcEditor({
  arc,
  targetDuration,
  variant,
  onChange,
}: EmotionalArcEditorProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);

  const width = variant === 'wide' ? 960 : 359;
  const height = variant === 'wide' ? 220 : 162;

  const peakX = Math.round(Math.max(width * 0.1, Math.min(width * 0.9, arc.peakXNorm * width)));
  const peakY = Math.round(Math.max(height * 0.11, Math.min(height * 0.82, arc.peakYNorm * height)));

  const startY = Math.round(height * 0.77);
  const endY = Math.round(height * 0.72);
  const midY = Math.round(height * 0.5);

  const mainPathD = `M 0 ${startY} C ${Math.round(peakX * 0.45)} ${startY}, ${Math.round(peakX * 0.72)} ${peakY}, ${peakX} ${peakY} C ${Math.round(
    peakX + (width - peakX) * 0.28
  )} ${peakY}, ${Math.round(peakX + (width - peakX) * 0.6)} ${endY}, ${width} ${endY}`;

  const clipPathD = `${mainPathD} L ${width} ${height} L 0 ${height} Z`;

  const baselineD =
    variant === 'wide'
      ? `M 0 176 C 240 174, 420 120, 640 134 C 780 144, 880 156, 960 162`
      : `M 0 128 C 90 126, 160 88, 240 98 C 295 106, 330 114, 359 118`;

  const peakSec = Math.round(arc.peakXNorm * targetDuration);
  const intensityPct = computeIntensityPct(arc.peakYNorm);
  const midTimeSec = Math.round(targetDuration / 2);

  const updateFromClient = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const normX = Math.max(0.1, Math.min(0.9, (clientX - rect.left) / rect.width));
    const normY = Math.max(0.11, Math.min(0.82, (clientY - rect.top) / rect.height));
    onChange({
      preset: arc.preset,
      peakXNorm: normX,
      peakYNorm: normY,
    });
  };

  const handlePresetClick = (preset: ArcPreset) => {
    const coords = getArcPresetCoordinates(preset);
    onChange({
      preset,
      ...coords,
    });
  };

  const patternId = `hatchPattern-${variant}`;
  const clipId = `arcAreaClip-${variant}`;

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-[18px] border border-white/[0.065] bg-[#141419] pt-[18px] ${
        variant === 'wide' ? 'h-full flex-1 gap-[10px]' : 'h-[290px] shrink-0 gap-[10px]'
      }`}
    >
      <div className="flex flex-col gap-2 px-[18px]">
        {variant === 'wide' ? (
          <div className="flex items-center justify-between">
            <div className="flex items-baseline gap-3">
              <span className="text-[20px] font-normal text-[#f4f4f8]">Emotional arc</span>
              <span className="text-[12px] font-medium text-[#a78bfa]">Target intensity</span>
            </div>
            <span className="tabular-nums text-[12px] text-[#c4c4d4]">
              Peak {formatMMSS(peakSec)} · {intensityPct}%
            </span>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-medium text-[#a78bfa]">Target intensity</span>
              <span className="tabular-nums text-[11.5px] text-[#b4b4c4]">
                Peak {formatMMSS(peakSec)} · {intensityPct}%
              </span>
            </div>
            <span className="text-[20px] font-normal text-[#f4f4f8]">Emotional arc</span>
          </>
        )}

        <div
          className={`flex items-center border-b border-white/[0.06] pb-[9px] text-[12.5px] text-[#9e9eac] ${
            variant === 'wide' ? 'justify-start gap-7' : 'justify-between'
          }`}
        >
          {(
            [
              { id: 'gentle', label: 'Gentle rise' },
              { id: 'midpoint', label: 'Midpoint peak' },
              { id: 'release', label: 'Slow release' },
            ] as const
          ).map((tab) => {
            const isActive = arc.preset === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handlePresetClick(tab.id)}
                className={`relative cursor-pointer whitespace-nowrap transition-colors ${
                  isActive ? 'text-white' : 'text-[#9e9eac] hover:text-[#e2e2ee]'
                }`}
              >
                {tab.label}
                {isActive && (
                  <span className="absolute right-0 -bottom-[10px] left-0 h-[2px] rounded-[2px] bg-[#9f7aea]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative flex-1 w-full min-h-0">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="block h-full w-full cursor-crosshair touch-none select-none"
          onPointerDown={(e) => {
            draggingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateFromClient(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            updateFromClient(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            draggingRef.current = false;
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          }}
          onPointerCancel={() => {
            draggingRef.current = false;
          }}
        >
          <defs>
            <pattern
              id={patternId}
              width="8"
              height="8"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line x1="0" y1="0" x2="0" y2="8" stroke="#7d64a8" strokeWidth="1.3" strokeOpacity="0.55" />
            </pattern>
            <clipPath id={clipId}>
              <path d={clipPathD} />
            </clipPath>
          </defs>

          <line x1="0" y1={midY} x2={width} y2={midY} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
          <line x1={width / 2} y1="0" x2={width / 2} y2={height} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />

          <rect x="0" y="0" width={peakX} height={height} fill={`url(#${patternId})`} clipPath={`url(#${clipId})`} />

          <path d={baselineD} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="1.2" />

          <path d={mainPathD} fill="none" stroke="#a68bf0" strokeWidth={variant === 'wide' ? 2.4 : 2.2} />

          <line x1={peakX} y1="0" x2={peakX} y2={height} stroke="rgba(255,255,255,0.28)" strokeWidth="1" />

          <circle
            cx={peakX}
            cy={peakY}
            r={variant === 'wide' ? 6 : 5.5}
            fill="#ffffff"
            stroke="#6d28d9"
            strokeWidth={variant === 'wide' ? 2.2 : 2}
          />
        </svg>

        <span
          className={`pointer-events-none absolute text-[#c8c8d8] ${
            variant === 'wide' ? 'left-[14px] top-2 text-[11px]' : 'left-[10px] top-[6px] text-[10.5px]'
          }`}
        >
          Intense
        </span>
        <span
          className={`pointer-events-none absolute text-[#c8c8d8] ${
            variant === 'wide' ? 'bottom-6 left-[14px] text-[11px]' : 'bottom-5 left-[10px] text-[10.5px]'
          }`}
        >
          Subtle
        </span>
        <div
          className={`pointer-events-none absolute flex justify-between tabular-nums text-[#c8c8d8] ${
            variant === 'wide'
              ? 'right-[14px] bottom-[6px] left-[14px] text-[11px]'
              : 'right-[10px] bottom-1 left-[10px] text-[10.5px]'
          }`}
        >
          <span>00:00</span>
          <span>{formatMMSS(midTimeSec)}</span>
          <span>{formatMMSS(targetDuration)}</span>
        </div>
      </div>
    </div>
  );
}
