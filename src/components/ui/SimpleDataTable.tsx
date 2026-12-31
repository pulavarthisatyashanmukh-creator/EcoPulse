interface SimpleDataTableProps {
  caption: string;
  headers: string[];
  rows: Array<Array<string | number>>;
}

export function SimpleDataTable({ caption, headers, rows }: SimpleDataTableProps) {
  return (
    <table className="w-full border-collapse text-left text-[11.5px]">
      <caption className="sr-only">{caption}</caption>
      <thead className="sticky top-0 bg-[var(--bg-surface-subtle)] text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
        <tr>
          {headers.map((h, i) => (
            <th
              key={h}
              className={`border-b border-[var(--border-subtle)] px-3 py-2 ${i === 0 ? 'text-left' : 'text-right'}`}
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-[var(--border-subtle)]">
        {rows.map((row, rIdx) => (
          <tr key={rIdx} className="hover:bg-[var(--bg-surface-subtle)]/40">
            {row.map((cell, cIdx) => (
              <td
                key={cIdx}
                className={`px-3 py-1.5 tabular-nums ${
                  cIdx === 0
                    ? 'font-medium text-[var(--text-primary)]'
                    : 'text-right text-[var(--text-secondary)]'
                }`}
              >
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
