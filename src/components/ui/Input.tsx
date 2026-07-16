import { InputHTMLAttributes, forwardRef } from "react";

type Props = InputHTMLAttributes<HTMLInputElement>;

export const Input = forwardRef<HTMLInputElement, Props>(function Input(
  { className = "", ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      className={`focus-ring w-full rounded-control border border-gym-border bg-gym-surface2 px-3 py-2.5 text-gym-text placeholder:text-gym-dim outline-none transition hover:border-gym-borderStrong ${className}`}
      {...props}
    />
  );
});
