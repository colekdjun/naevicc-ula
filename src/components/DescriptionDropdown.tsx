import React, { useState } from "react";
import { ChevronDown } from "lucide-react";

interface DescriptionDropdownProps {
  label?: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
  tone?: "light" | "warm";
  testId?: string;
  className?: string;
}

export const DescriptionDropdown: React.FC<DescriptionDropdownProps> = ({
  label = "Tentang menu",
  children,
  defaultOpen = false,
  tone = "warm",
  testId,
  className = "",
}) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className={className} data-testid={testId}>
      <button
        type="button"
        aria-expanded={open}
        data-testid={testId ? `${testId}-toggle` : undefined}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 text-sm sm:text-xs font-semibold text-[#7A633A] hover:text-[#241F19] transition-colors cursor-pointer min-h-[36px] sm:min-h-[32px] py-1"
      >
        <span>{open ? "Tutup penjelasan" : label}</span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          data-testid={testId ? `${testId}-content` : undefined}
          className={`mt-2 rounded-xl border p-3.5 text-[16px] sm:text-xs leading-relaxed text-[#5C5243] space-y-2 ${
            tone === "light"
              ? "bg-[#FFFFFF] border-[#E6DAC8]"
              : "bg-[#FCF8F2]/80 border-[#E6DAC8]"
          }`}
        >
          {children}
        </div>
      )}
    </div>
  );
};
