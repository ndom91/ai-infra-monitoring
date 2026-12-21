import type { FinancialCell, Financials } from "~/domain/financials";
import type { Freshness } from "~/domain/freshness";
import { formatDate, formatDelta, formatValue } from "~/lib/format";
import type { Change } from "~/metrics/changes";
import { ExternalLink } from "./ExternalLink";
import { ProvenanceTip } from "./ProvenanceTip";
import { StaleNotice } from "./StaleNotice";

// Past ten times, "33×" reads better than "+3,154%".
function changeText(change: Change): string {
  if (change.pct !== null && change.pct >= 9) return `${Math.round(change.pct + 1)}×`;
  return formatDelta(change, "USD");
}

function Cell({
  cell,
  label,
  column,
}: {
  cell: FinancialCell | null;
  label: string;
  column: string;
}) {
  if (!cell) {
    return (
      <td className="num muted">
        —<span className="sr-only"> no figure</span>
      </td>
    );
  }
  const { value, source } = cell;
  return (
    <td className="num strong">
      {formatValue(value, "USD")}
      {source ? (
        <ProvenanceTip
          series={label}
          date={column}
          methodology={source.method}
          quote={source.quote}
          note={source.note}
          sourceUrl={source.url}
        />
      ) : null}
    </td>
  );
}

// A company's headline figures for two periods. A table, not a chart, so a
// company with only a prospectus can sit beside one with years of quarters.
export function FinancialsTable({
  title,
  data,
  freshness,
}: {
  title: string;
  data: Financials;
  freshness?: Freshness;
}) {
  const { columns, rows, source } = data;
  const showChange = rows.some((r) => r.change !== undefined);
  return (
    <div className="block">
      <div className="block-head">
        <h3>{title}</h3>
        <span className="muted">{data.caption}</span>
      </div>
      <div className="block-body">
        <StaleNotice state={freshness}>
          The latest quarter we have ends {formatDate(data.end)}.
        </StaleNotice>
        <table className="stats financials-table">
          <thead>
            <tr>
              <th>Figure</th>
              {columns.map((c) => (
                <th key={c} className="num">
                  {c}
                </th>
              ))}
              {showChange ? <th className="num">Change</th> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td>
                  {r.label}
                  {r.method ? (
                    <ProvenanceTip
                      series={r.label}
                      date={columns.at(-1) ?? ""}
                      methodology={r.method}
                      sourceUrl={source.url}
                    />
                  ) : null}
                  {[...r.tags, ...(r.gap ? [r.gap] : [])].map((tag) => (
                    <span key={tag} className="kind">
                      {tag}
                    </span>
                  ))}
                </td>
                {columns.map((c, i) => (
                  <Cell key={c} cell={r.cells[i] ?? null} label={r.label} column={c} />
                ))}
                {showChange ? (
                  <td className="num muted">{r.change ? changeText(r.change) : "—"}</td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="chapter-source">
          Source:{" "}
          <ExternalLink href={source.url} arrow>
            {source.label}
          </ExternalLink>
        </p>
      </div>
    </div>
  );
}
