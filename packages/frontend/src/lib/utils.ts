export function formatUsd(value: number): string {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000)     return `$${(value / 1_000).toFixed(1)}K`;
  return `$${value.toFixed(2)}`;
}

export function formatTime(ts: number): string {
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 60)   return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

export function healthColor(ratio: number): string {
  if (ratio >= 1.8) return "#00C27B";
  if (ratio >= 1.3) return "#E8A020";
  return "#E84040";
}

export function healthLabel(ratio: number): "safe" | "warning" | "danger" {
  if (ratio >= 1.8) return "safe";
  if (ratio >= 1.3) return "warning";
  return "danger";
}
