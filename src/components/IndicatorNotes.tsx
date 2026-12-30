import { CLASSIFICATION_TIMING, type IndicatorDef } from "~/domain/indicators";
import { Disclosure } from "./Disclosure";
import { ExternalLink } from "./ExternalLink";

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

// What an indicator measures, its warning signs, caveats and sources, from
// src/domain/indicators.ts. The notes cover a whole chapter: with one chart
// they are that card's footer (ChartBlock `footer`), with several they are a
// slim card closing the group, so they never seem to belong to one of them.
export function IndicatorNotes({
  def,
  placement,
}: {
  def: IndicatorDef;
  placement: "card" | "group";
}) {
  return (
    <Disclosure
      className={`readme notes-row notes-row-${placement}`}
      summary={
        <>
          <span>Notes and sources</span>{" "}
          <span className="notes-row-hint">
            Warning signs, {count(def.caveats.length, "caveat")},{" "}
            {count(def.sources.length, "source")}
          </span>
        </>
      }
    >
      <p className="readme-measures">{CLASSIFICATION_TIMING[def.classification]}</p>
      <p className="readme-measures">{def.measures}</p>
      <div className="readme-body">
        <div>
          <h4>Warning signs</h4>
          <p>{def.deterioration}</p>
        </div>
        <div>
          <h4>Keep in mind</h4>
          <ul>
            {def.caveats.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
        <div>
          <h4>Sources</h4>
          <ul>
            {def.sources.map((s) => (
              <li key={s.url}>
                <ExternalLink href={s.url} arrow>
                  {s.label}
                </ExternalLink>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Disclosure>
  );
}
