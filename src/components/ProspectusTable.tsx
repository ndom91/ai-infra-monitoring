import { PROSPECTUS_COLUMNS, type ProspectusColumn, type ProspectusRow } from "~/domain/prospectus";
import { formatDate, formatPeriod, formatValue } from "~/lib/format";
import type { SeriesView } from "~/server/data";
import { ExternalLink } from "./ExternalLink";
import { ProvenanceTip } from "./ProvenanceTip";

type Row = ProspectusRow<SeriesView>;

function columnTitle(column: ProspectusColumn, periodEnd: string): string {
  if (column === "fy") return formatPeriod(periodEnd, "annual");
  return `9 months to ${formatDate(periodEnd)}`;
}

function Cell({ s, label, period }: { s: SeriesView | undefined; label: string; period: string }) {
  if (!s?.latest) {
    return (
      <td className="num muted">
        —<span className="sr-only"> not entered</span>
      </td>
    );
  }
  const { latest } = s;
  return (
    <td className="num strong">
      {formatValue(latest.value, s.unit)}
      <ProvenanceTip
        series={label}
        date={period}
        methodology={s.methodology}
        quote={latest.quote}
        note={latest.note}
        sourceUrl={latest.sourceUrl ?? s.sourceUrl}
      />
    </td>
  );
}

// A company's headline figures from its IPO prospectus. A table, not a chart:
// a full year and nine months are different lengths of time.
export function ProspectusTable({ title, rows }: { title: string; rows: Row[] }) {
  const columns = PROSPECTUS_COLUMNS.flatMap((column) => {
    const latest = rows.map((r) => r.cells[column]?.latest).find((p) => p != null);
    return latest ? [{ column, title: columnTitle(column, latest.periodEnd) }] : [];
  });
  const source = rows.flatMap((r) => Object.values(r.cells)).find((s) => s?.latest);
  return (
    <div className="block">
      <div className="block-head">
        <h3>{title}</h3>
        <span className="muted">
          Entered by hand from the IPO prospectus · the columns cover different lengths of time
        </span>
      </div>
      <div className="block-body">
        <table className="stats prospectus-table">
          <thead>
            <tr>
              <th>Figure</th>
              {columns.map((c) => (
                <th key={c.column} className="num">
                  {c.title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const calculated = columns.some(
                (c) => r.cells[c.column]?.latest?.kind === "calculated",
              );
              return (
                <tr key={r.key}>
                  <td>
                    {r.label}
                    {r.balance ? <span className="kind">at period end</span> : null}
                    {calculated ? <span className="kind">calculated</span> : null}
                  </td>
                  {columns.map((c) => (
                    <Cell key={c.column} s={r.cells[c.column]} label={r.label} period={c.title} />
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
        {source?.latest ? (
          <p className="chapter-source">
            Source:{" "}
            <ExternalLink href={source.latest.sourceUrl ?? source.sourceUrl} arrow>
              {source.source}
            </ExternalLink>
          </p>
        ) : null}
      </div>
    </div>
  );
}
