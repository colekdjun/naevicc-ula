import React, { useCallback, useRef, useState } from "react";

export interface ThumbSliderProps {
  id?: string;
  name?: string;
  min?: number | string;
  max?: number | string;
  step?: number | string;
  value: number;
  onChange: (e: { target: { value: string } }) => void;
  disabled?: boolean;
  className?: string;
  "data-testid"?: string;
  "aria-label"?: string;
}

function roundToStep(val: number, min: number, max: number, step: number): number {
  if (step <= 0) return Math.min(max, Math.max(min, val));
  const stepDecimals = (step.toString().split(".")[1] || "").length;
  const steps = Math.round((val - min) / step);
  const rounded = min + steps * step;
  const clamped = Math.min(max, Math.max(min, rounded));
  return Number(clamped.toFixed(stepDecimals));
}

/**
 * ThumbSlider: Drag-only range slider that does NOT jump on track tap/click.
 * Prevents accidental score modification when scrolling vertically on mobile touchscreens.
 * Only dragging the circular thumb modifies the value.
 */
export const ThumbSlider: React.FC<ThumbSliderProps> = ({
  id,
  name,
  min = 0,
  max = 100,
  step = 1,
  value,
  onChange,
  disabled = false,
  className = "",
  "data-testid": dataTestId,
  "aria-label": ariaLabel,
}) => {
  const numMin = Number(min);
  const numMax = Number(max);
  const numStep = Number(step) || 1;
  const numValue = Number.isFinite(value) ? value : numMin;

  const trackRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef<boolean>(false);
  const dragPointerIdRef = useRef<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  const range = numMax - numMin;
  const pct =
    range > 0
      ? Math.max(0, Math.min(100, ((numValue - numMin) / range) * 100))
      : 50;

  const zeroPct =
    numMin < 0 && numMax > 0 && range > 0
      ? Math.max(0, Math.min(100, ((0 - numMin) / range) * 100))
      : 0;

  const updateFromClientX = useCallback(
    (clientX: number) => {
      const track = trackRef.current;
      if (!track || disabled) return;
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const rawVal = numMin + ratio * (numMax - numMin);
      const nextVal = roundToStep(rawVal, numMin, numMax, numStep);
      if (nextVal !== numValue) {
        onChange({ target: { value: String(nextVal) } });
      }
    },
    [disabled, numMin, numMax, numStep, numValue, onChange]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    isDraggingRef.current = true;
    dragPointerIdRef.current = e.pointerId;
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current || e.pointerId !== dragPointerIdRef.current) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDraggingRef.current && e.pointerId === dragPointerIdRef.current) {
      isDraggingRef.current = false;
      dragPointerIdRef.current = null;
      setIsDragging(false);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  return (
    <div
      className={`relative flex items-center select-none py-2 touch-pan-y ${
        disabled ? "opacity-50 cursor-not-allowed" : ""
      } ${className}`}
    >
      {/* Hidden native input for keyboard accessibility (arrows) and test runner compatibility */}
      <input
        type="range"
        id={id}
        name={name}
        min={numMin}
        max={numMax}
        step={numStep}
        value={numValue}
        disabled={disabled}
        data-testid={dataTestId}
        aria-label={ariaLabel}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        onChange={onChange}
        className="sr-only"
        tabIndex={disabled ? -1 : 0}
      />

      {/* Visual track line (does NOT change value on click, allows vertical touch-scrolling) */}
      <div
        ref={trackRef}
        aria-hidden="true"
        className="relative w-full h-1.5 rounded-full bg-[#E6DAC8] overflow-hidden pointer-events-none"
      >
        {/* Zero mark for signed ranges (-9 to +9) */}
        {numMin < 0 && numMax > 0 && (
          <span
            className="absolute top-0 bottom-0 w-0.5 bg-[#786D5C]/30 -translate-x-1/2"
            style={{ left: `${zeroPct}%` }}
          />
        )}
        {/* Subtle filled indicator */}
        <div
          className="absolute top-0 bottom-0 bg-[#C4AC82] rounded-full"
          style={
            numMin < 0 && numMax > 0
              ? pct >= zeroPct
                ? { left: `${zeroPct}%`, width: `${pct - zeroPct}%` }
                : { left: `${pct}%`, width: `${zeroPct - pct}%` }
              : { left: 0, width: `${pct}%` }
          }
        />
      </div>

      {/* Draggable Thumb (circle) with generous touch hit target (44x44px) */}
      <div
        role="presentation"
        aria-hidden="true"
        className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center touch-none select-none z-10 ${
          disabled ? "cursor-not-allowed" : "cursor-grab active:cursor-grabbing"
        }`}
        style={{ left: `${pct}%` }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <div
          className={`w-[22px] h-[22px] rounded-full bg-[#C4AC82] border-2 border-[#FFFFFF] shadow-[0_1px_4px_rgba(36,31,25,0.25)] transition-transform duration-150 ${
            isDragging ? "scale-115 shadow-md" : "hover:scale-110"
          } ${isFocused ? "ring-2 ring-[#7A633A] ring-offset-2" : ""}`}
        />
      </div>
    </div>
  );
};
