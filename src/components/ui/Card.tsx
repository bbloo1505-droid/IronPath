import { HTMLAttributes, forwardRef } from "react";

type Props = HTMLAttributes<HTMLDivElement> & {
  glow?: boolean;
  padding?: boolean;
};

export const Card = forwardRef<HTMLDivElement, Props>(function Card(
  { className = "", glow = false, padding = true, ...props },
  ref,
) {
  return (
    <div
      ref={ref}
      className={`rounded-card border border-gym-border bg-gym-surface shadow-card ${
        glow ? "shadow-blue border-gym-blue/40" : ""
      } ${padding ? "p-4 sm:p-5" : ""} ${className}`}
      {...props}
    />
  );
});
