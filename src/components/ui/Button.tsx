import { ButtonHTMLAttributes, forwardRef } from "react";

type Variant = "primary" | "secondary" | "destructive" | "ghost";

const variants: Record<Variant, string> = {
  primary:
    "bg-gradient-to-b from-[#2494ff] to-gym-blueStrong text-white shadow-blue hover:brightness-110",
  secondary:
    "bg-gym-surface2 text-gym-text border border-gym-border hover:border-gym-borderStrong",
  destructive:
    "bg-transparent text-gym-red border border-gym-red/40 hover:bg-gym-red/10",
  ghost: "bg-transparent text-gym-muted hover:text-gym-text hover:bg-gym-surface2",
};

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: "sm" | "md" | "lg";
};

export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { className = "", variant = "primary", size = "md", type = "button", ...props },
  ref,
) {
  const sizes = {
    sm: "min-h-10 px-3 text-sm",
    md: "min-h-11 px-4 text-[15px]",
    lg: "min-h-12 px-5 text-base",
  };

  return (
    <button
      ref={ref}
      type={type}
      className={`focus-ring inline-flex items-center justify-center gap-2 rounded-control font-medium transition duration-150 ease-iron disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    />
  );
});
