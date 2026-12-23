import { formatMonthLong } from "../../lib/dates";
import { formatMoney, formatMoneyShort } from "../../lib/money";
import type { Dashboard } from "./api";

function Money({ value }: { value: number }) {
  if (Math.abs(value) < 1_000_000) return <>{formatMoney(value)}</>;
  const { short, full } = formatMoneyShort(value);
  return (
    <span title={full} aria-label={full}>
      {short}
    </span>
  );
}

/** One panel, four figures (R-DASH-1). */
export function KpiPanel({ kpis }: { kpis: Dashboard["kpis"] }) {
  const lastMonth = formatMonthLong(kpis.last_month).split(" ")[0];
  const change = kpis.won_change_pct;
  return (
    <section className="figs" aria-label="Key figures">
      <div data-testid="kpi-open">
        <div className="l">Open pipeline</div>
        <div className="v">
          <Money value={kpis.open_value} />
        </div>
        <div className="s">
          {kpis.open_count} {kpis.open_count === 1 ? "deal" : "deals"}, {kpis.late_count} late
        </div>
      </div>
      <div data-testid="kpi-expected">
        <div className="l">Expected revenue</div>
        <div className="v">
          <Money value={kpis.expected_revenue} />
        </div>
        <div className="s">Value × probability</div>
      </div>
      <div data-testid="kpi-won">
        <div className="l">Won this month</div>
        <div className="v">
          <Money value={kpis.won_this_month_value} />
        </div>
        <div className="s">
          {change === null ? (
            <>Nothing won in {lastMonth}</>
          ) : (
            <>
              <span className={change >= 0 ? "up" : "down"}>
                {change >= 0 ? "+" : ""}
                {change}%
              </span>{" "}
              vs {lastMonth}
            </>
          )}
        </div>
      </div>
      <div data-testid="kpi-winrate">
        <div className="l">Win rate</div>
        <div className="v">{kpis.win_rate === null ? "—" : `${kpis.win_rate}%`}</div>
        <div className="s">
          Last 6 months
        </div>
      </div>
    </section>
  );
}
