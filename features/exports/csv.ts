/** RFC4180-style CSV helpers for admin exports with spreadsheet formula neutralization. */

function neutralizeFormula(text: string): string {
  if (!text) return text;
  // Allow plain negative numbers like -12.34, but neutralize formula triggers.
  if (/^[=+\-@\t\r]/.test(text) && !/^-\d+(\.\d+)?$/.test(text)) {
    return `'${text}`;
  }
  return text;
}

export function toCsv(
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
): string {
  const escape = (value: string | number | null | undefined) => {
    const raw = value == null ? "" : String(value);
    const text = neutralizeFormula(raw);
    if (/[",\n\r]/.test(text)) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  };

  return [headers.map(escape).join(","), ...rows.map((row) => row.map(escape).join(","))].join(
    "\r\n",
  );
}
