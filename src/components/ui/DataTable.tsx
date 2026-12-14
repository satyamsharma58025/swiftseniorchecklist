"use client";

import { useMemo, useState, type ReactNode } from "react";

export type DataTableColumn = {
  key: string;
  label: string;
  sortable?: boolean;
};

export type DataTableRow = {
  id: string;
  cells: ReactNode[];
  searchText: string;
  sortValues?: Record<string, string | number>;
  filterValues?: Record<string, string>;
};

export function DataTable({
  columns,
  rows,
  empty,
  searchPlaceholder = "Search",
  filters = [],
  pageSize = 10,
  loading = false,
  selectable = false,
  selectionToolbar,
  initialFilters = {},
}: {
  columns: DataTableColumn[];
  rows: DataTableRow[];
  empty: ReactNode;
  searchPlaceholder?: string;
  filters?: Array<{ key: string; label: string; options: string[] }>;
  pageSize?: number;
  loading?: boolean;
  selectable?: boolean;
  selectionToolbar?: (selectedIds: readonly string[]) => ReactNode;
  initialFilters?: Record<string, string>;
}) {
  const [query, setQuery] = useState("");
  const [activeFilters, setActiveFilters] = useState<Record<string, string>>(initialFilters);
  const [sort, setSort] = useState<{ key: string; direction: "asc" | "desc" } | null>(null);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = rows.filter((row) =>
      (!needle || row.searchText.toLowerCase().includes(needle)) &&
      filters.every(({ key }) => !activeFilters[key] || row.filterValues?.[key] === activeFilters[key]),
    );
    if (!sort) return filtered;
    return [...filtered].sort((left, right) => {
      const a = left.sortValues?.[sort.key] ?? "";
      const b = right.sortValues?.[sort.key] ?? "";
      const compared = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b));
      return sort.direction === "asc" ? compared : -compared;
    });
  }, [activeFilters, filters, query, rows, sort]);

  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const paged = visible.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  function toggleSort(key: string) {
    setSort((current) => ({ key, direction: current?.key === key && current.direction === "asc" ? "desc" : "asc" }));
  }

  function toggleSelected(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        <input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder={searchPlaceholder} className="neo-border min-h-11 min-w-0 flex-1 bg-white px-3 text-sm text-ink" />
        {filters.map((filter) => (
          <select key={filter.key} aria-label={filter.label} value={activeFilters[filter.key] ?? ""} onChange={(event) => { setActiveFilters((current) => ({ ...current, [filter.key]: event.target.value })); setPage(1); }} className="neo-border min-h-11 bg-white px-3 text-sm text-ink">
            <option value="">All {filter.label}</option>
            {filter.options.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        ))}
      </div>
      {selectable && selected.size > 0 && selectionToolbar ? (
        <div className="neo-border bg-cyber-cyan p-3">
          {selectionToolbar([...selected])}
        </div>
      ) : null}
      <section className="overflow-hidden border-[3px] border-ink bg-white neo-shadow-sm">
        <div data-table-scroll className="overflow-x-auto">
          <table data-responsive-table="true" className="min-w-full border-collapse text-left text-sm">
            <thead className="bg-ink text-paper">
              <tr>
                {selectable ? <th className="border-[3px] border-ink px-4 py-3"><span className="sr-only">Select</span></th> : null}
                {columns.map((column) => (
                  <th key={column.key} className="border-[3px] border-ink px-4 py-3 text-[10px] font-black uppercase tracking-[0.2em]">
                    {column.sortable ? <button type="button" onClick={() => toggleSort(column.key)}>{column.label}</button> : column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={columns.length + (selectable ? 1 : 0)} className="border-[3px] border-ink p-6">Loading…</td></tr>
              ) : paged.length === 0 ? (
                <tr><td colSpan={columns.length + (selectable ? 1 : 0)} className="border-[3px] border-ink p-4">{empty}</td></tr>
              ) : paged.map((row, index) => (
                <tr key={row.id} className={index % 2 === 0 ? "bg-white" : "bg-paper"}>
                  {selectable ? <td className="border-[3px] border-ink px-4 py-3"><input type="checkbox" checked={selected.has(row.id)} onChange={() => toggleSelected(row.id)} /></td> : null}
                  {row.cells.map((cell, cellIndex) => (
                    <td key={columns[cellIndex]?.key ?? cellIndex} data-label={columns[cellIndex]?.label} className="border-[3px] border-ink px-4 py-3 text-ink">{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className="flex items-center justify-between gap-3 text-sm">
        <span>{visible.length} rows</span>
        <div className="flex gap-2">
          <button type="button" disabled={currentPage === 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className="neo-border bg-white px-3 py-2 disabled:opacity-40">Previous</button>
          <span className="px-2 py-2">Page {currentPage} / {pageCount}</span>
          <button type="button" disabled={currentPage === pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))} className="neo-border bg-white px-3 py-2 disabled:opacity-40">Next</button>
        </div>
      </div>
    </div>
  );
}
