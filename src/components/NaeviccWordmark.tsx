import React from "react";

interface NaeviccWordmarkProps {
  className?: string;
  animateV?: boolean;
}

export const NaeviccWordmark: React.FC<NaeviccWordmarkProps> = ({
  className = "",
  animateV = false,
}) => {
  return (
    <span className={className}>
      n
      <em className="italic">æ</em>
      <span className={animateV ? "naevicc-v-cycle" : undefined}>v</span>
      icc
    </span>
  );
};
