import type { ReactNode } from "react";
import type { Explainer } from "~/domain/explainers";
import type { Freshness } from "~/domain/freshness";
import type { Story } from "~/domain/narrative";
import { formatDate } from "~/lib/format";
import type { Point } from "~/metrics/changes";
import { Disclosure } from "./Disclosure";
import { InfoTip } from "./InfoTip";
import { StaleNotice } from "./StaleNotice";

// One headline finding: headline stating the result, chart, plain-English
// paragraphs, and a small source line. Renders a quiet placeholder when the
// data is too thin to support a headline.
export function StoryChart({
  story,
  dek,
  source,
  info,
  fallbackTitle,
  footer,
  freshness,
  latest,
  children,
}: {
  story: Story | null;
  dek: string;
  source: string;
  info?: Explainer;
  fallbackTitle: string;
  // Shown under the source, in the paragraph's column, so opening the
  // evidence beside it does not push it down.
  footer?: ReactNode;
  // State and last point of the data behind the headline, for the stale notice.
  freshness?: Freshness;
  latest?: Point;
  // A chart, or a function of the headline for charts that need it as a name.
  children: ReactNode | ((title: string) => ReactNode);
}) {
  const title = story?.headline ?? fallbackTitle;
  return (
    // Two children, a head and a body, so charts in a row can share a head row.
    <figure className="story-chart">
      <div className="story-chart-top">
        <div className="story-chart-head">
          <h3>{title}</h3>
          {info && <InfoTip label={title} info={info} />}
        </div>
        <p className="story-dek">{dek}</p>
        {latest ? (
          <StaleNotice state={freshness}>
            The latest figure is from {formatDate(latest.periodEnd)}.
          </StaleNotice>
        ) : null}
      </div>
      <div className="story-chart-body">
        {story ? (
          typeof children === "function" ? (
            children(title)
          ) : (
            children
          )
        ) : (
          <div className="no-data">
            <b>Not enough data yet</b>
            <span>This finding appears once the monitor has enough history to compare.</span>
          </div>
        )}
        {story?.body.length ? (
          // The source sits with the paragraph, so a full-width chart can show
          // paragraph and evidence as two independent columns.
          <div className="story-analysis">
            <div className="story-analysis-main">
              <p className="story-body">{story.body[0]}</p>
              <figcaption className="story-source">{source}</figcaption>
              {footer}
            </div>
            {story.body.length > 1 ? (
              <Disclosure
                className="story-details"
                summary={`Evidence and context (${story.body.length - 1} notes)`}
              >
                {story.body.slice(1).map((para) => (
                  <p key={para} className="story-body">
                    {para}
                  </p>
                ))}
              </Disclosure>
            ) : null}
          </div>
        ) : (
          <>
            <figcaption className="story-source">{source}</figcaption>
            {footer}
          </>
        )}
      </div>
    </figure>
  );
}
