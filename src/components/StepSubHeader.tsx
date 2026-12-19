import React from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";

interface StepSubHeaderProps {
  title: string;
  prevLabel: string;
  onPrev: () => void;
  prevAriaLabel?: string;
  nextLabel: string;
  onNext: () => void;
  nextAriaLabel?: string;
  testId?: string;
  children?: React.ReactNode;
}

export const StepSubHeader: React.FC<StepSubHeaderProps> = ({
  title,
  prevLabel,
  onPrev,
  prevAriaLabel,
  nextLabel,
  onNext,
  nextAriaLabel,
  testId,
  children,
}) => {
  return (
    <div
      data-testid={testId}
      className={`sticky top-[57px] sm:top-[65px] z-20 -mx-4 sm:-mx-6 px-4 sm:px-6 py-2.5 sm:py-3 bg-[#FCF8F2]/95 backdrop-blur-sm border-b border-[#E6DAC8] shadow-xs ${
        children ? "space-y-2.5" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-2.5 sm:gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-xl sm:text-2xl text-[#241F19] truncate">
            {title}
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            aria-label={prevAriaLabel ?? `Kembali ke ${prevLabel}`}
            onClick={onPrev}
            className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl border border-[#E6DAC8] bg-[#FFFFFF] hover:bg-[#F4EBDD] text-sm font-semibold text-[#241F19] min-h-[44px] sm:min-h-[40px] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{prevLabel}</span>
          </button>
          <button
            type="button"
            aria-label={nextAriaLabel ?? `Lanjut ke ${nextLabel}`}
            onClick={onNext}
            className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-[#241F19] hover:bg-[#383028] text-[#FCF8F2] text-sm font-semibold min-h-[44px] sm:min-h-[40px] cursor-pointer whitespace-nowrap shrink-0 shadow-xs transition-colors"
          >
            <span>{nextLabel}</span>
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </div>

      {children}
    </div>
  );
};
