import { formatMoney } from "../../lib/money";
import { stage as stageMeta } from "../../lib/stages";
import type { Dashboard } from "./api";

const MIN_WIDTH = 30; // percent, so the narrowest band still has room for its name

/**
 * A vertical funnel of the value that reached each stage (R-DASH-4, concern 4).
 * Each band is as wide at the top as the value that reached its stage.
 */
export function Funnel({ funnel }: { funnel: Dashboard["funnel"] }) {
  const top = funnel[0]?.value || 1;
  const width = (value: number) => Math.max(MIN_WIDTH, (value / top) * 100);
  return (
    <div className="vfunnel" role="list" aria-label="Value that reached each stage">
      {funnel.map((f, i) => {
        const meta = stageMeta(f.stage);
        const w1 = width(f.value);
        const w2 = i < funnel.length - 1 ? width(funnel[i + 1].value) : w1;
        const clip = `polygon(${50 - w1 / 2}% 0, ${50 + w1 / 2}% 0, ${50 + w2 / 2}% 100%, ${50 - w2 / 2}% 100%)`;
        return (
          <div className="vf-row" role="listitem" key={f.stage} data-stage={f.stage}>
            <div className="vf-shape" style={{ background: meta.fill, color: meta.textColor, clipPath: clip }}>
              <b>{meta.name}</b>
            </div>
            <div className="vf-fig">
              <span className="money">{formatMoney(f.value)}</span>
              <small>
                {i === 0 ? "100%" : `${f.pct_of_new}% of New`}, {f.count} {f.count === 1 ? "deal" : "deals"}
              </small>
            </div>
          </div>
        );
      })}
    </div>
  );
}
