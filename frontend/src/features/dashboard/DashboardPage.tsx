import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/Button";
import { Panel } from "../../components/Panel";
import { QueryState } from "../../components/QueryState";
import { formatLongDay } from "../../lib/dates";
import { DealForm } from "../deals/DealForm";
import { useDashboard } from "./api";
import { Funnel } from "./Funnel";
import { KpiPanel } from "./KpiPanel";
import { RevenueChart } from "./RevenueChart";
import { TodayPanel } from "./TodayPanel";
import { WonLostChart } from "./WonLostChart";
import "./dashboard.css";

function Legend({ items }: { items: [string, string][] }) {
  return (
    <div className="legend">
      {items.map(([label, color]) => (
        <span key={label}>
          <i style={{ background: color }} aria-hidden />
          {label}
        </span>
      ))}
    </div>
  );
}

export function DashboardPage() {
  const query = useDashboard();
  const [adding, setAdding] = useState(false);
  const d = query.data;

  return (
    <div className="dash">
      <main className="center">
        <div className="lead">
          <div>
            <div className="greeting">{d ? formatLongDay(d.today) : " "}</div>
            <h1>Dashboard</h1>
          </div>
          <Button variant="primary" icon={<Plus size={16} aria-hidden />} onClick={() => setAdding(true)}>
            Add deal
          </Button>
        </div>
        <QueryState isPending={query.isPending} error={query.error} retry={() => query.refetch()}>
          {() =>
            d && (
              <>
                <KpiPanel kpis={d.kpis} />
                <Panel
                  title="Revenue won, and what's expected next"
                  labelledBy="revenue-title"
                  actions={
                    <Legend
                      items={[
                        ["Won", "var(--sea-green)"],
                        ["Expected, by close month", "var(--marigold)"],
                      ]}
                    />
                  }
                >
                  <div
                    role="img"
                    aria-label="Line chart of revenue won per month for the last 6 months, then expected revenue for the rest of this month and the next 3"
                    data-testid="revenue-chart"
                  >
                    <RevenueChart dashboard={d} />
                  </div>
                </Panel>
                <div className="two">
                  <Panel
                    title="Deals won and lost"
                    labelledBy="wonlost-title"
                    actions={
                      <Legend
                        items={[
                          ["Won", "var(--sea-green)"],
                          ["Lost", "var(--raspberry)"],
                        ]}
                      />
                    }
                  >
                    <div
                      role="img"
                      aria-label="Bar chart of deals won above the line and lost below, per month"
                      data-testid="wonlost-chart"
                    >
                      <WonLostChart monthly={d.monthly} />
                    </div>
                    <p className="chart-foot mono">
                      {d.monthly.reduce((s, m) => s + m.won_count, 0)} won,{" "}
                      {d.monthly.reduce((s, m) => s + m.lost_count, 0)} lost
                    </p>
                  </Panel>
                  <Panel title="Pipeline funnel" hint="Value that reached each stage" labelledBy="funnel-title">
                    <Funnel funnel={d.funnel} />
                  </Panel>
                </div>
              </>
            )
          }
        </QueryState>
      </main>
      {d && <TodayPanel dashboard={d} />}
      <DealForm open={adding} onOpenChange={setAdding} />
    </div>
  );
}
