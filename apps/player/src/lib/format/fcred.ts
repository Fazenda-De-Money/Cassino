const MINOR_PER_CREDIT = 100n;

/**
 * Formats integer minor units into FCRED using BigInt arithmetic (never floating point).
 */
export function formatFcredMinor(minorUnits: number | bigint): string {
  const value = typeof minorUnits === "bigint" ? minorUnits : BigInt(Math.trunc(minorUnits));
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const whole = abs / MINOR_PER_CREDIT;
  const cents = (abs % MINOR_PER_CREDIT).toString().padStart(2, "0");
  const wholeFormatted = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${negative ? "-" : ""}${wholeFormatted},${cents} FCRED`;
}

export function formatMinorUnitsLabel(minorUnits: number | bigint): string {
  const value = typeof minorUnits === "bigint" ? minorUnits : BigInt(Math.trunc(minorUnits));
  return `${value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")} minor units`;
}

export function formatDateTimePtBr(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "medium",
  });
}
