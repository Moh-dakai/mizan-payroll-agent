export function aed(fils: number): string {
  const value = fils / 100;
  return (
    "AED " +
    value.toLocaleString("en-AE", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

export function aedCompact(fils: number): string {
  const value = fils / 100;
  return (
    "AED " +
    value.toLocaleString("en-AE", {
      maximumFractionDigits: 0,
    })
  );
}

export function shortDid(did: string): string {
  if (did.length <= 22) return did;
  return did.slice(0, 14) + "…" + did.slice(-8);
}

export function shortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function shortDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function monthLabelFromOffset(offset: number, ref: Date = new Date()): string {
  const d = new Date(ref.getFullYear(), ref.getMonth() + offset, 1);
  return d.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}
