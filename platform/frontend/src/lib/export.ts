import { api } from "@/lib/api";

export type ExportColumn<T> = { header: string; value: (row: T) => string | number | boolean | null | undefined; money?: boolean };

/** Saves rows as a formatted .xlsx. The backend writes the file, so every export looks the same. */
export async function exportRows<T>(title: string, columns: ExportColumn<T>[], rows: T[]): Promise<void> {
  const blob = await api.postBlob("/exports/xlsx", {
    title,
    columns: columns.map((c) => ({ header: c.header, money: !!c.money })),
    rows: rows.map((r) => columns.map((c) => c.value(r) ?? null)),
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "export"}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}
