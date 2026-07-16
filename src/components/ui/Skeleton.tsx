export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-control bg-gradient-to-r from-gym-surface2 to-gym-surface3 ${className}`}
    />
  );
}
