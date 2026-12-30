import { Bar, BarChart, LabelList, ReferenceLine, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";
import { formatMonth, formatMonthLong } from "../../lib/dates";
import type { Dashboard } from "./api";

const axis = { fontFamily: "JetBrains Mono, monospace", fontSize: 13, fill: "var(--ink-muted)" };

function TooltipBox({ active, payload }: TooltipContentProps) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload as { month: string; won: number; lostCount: number };
  return (
    <div className="chart-tip">
      <div className="t">{formatMonthLong(p.month)}</div>
      <div>
        <b className="mono">{p.won}</b> won, <b className="mono">{p.lostCount}</b> lost
      </div>
    </div>
  );
}

/** Deals won above the centre line and lost below, per month (R-DASH-3). */
export function WonLostChart({ monthly }: { monthly: Dashboard["monthly"] }) {
  const data = monthly.map((m) => ({ month: m.month, won: m.won_count, lost: -m.lost_count, lostCount: m.lost_count }));
  const top = Math.max(1, ...monthly.map((m) => Math.max(m.won_count, m.lost_count)));
  return (
    <BarChart
      responsive
      style={{ width: "100%", height: 240 }}
      data={data}
      stackOffset="sign"
      margin={{ top: 22, right: 8, bottom: 0, left: 8 }}
      accessibilityLayer
    >
      <XAxis dataKey="month" tickFormatter={formatMonth} tick={axis} axisLine={false} tickLine={false} />
      <YAxis hide domain={[-top - 0.5, top + 0.5]} />
      <ReferenceLine y={0} stroke="var(--control-line)" />
      <Tooltip content={TooltipBox} cursor={{ fill: "var(--chart-hover)", stroke: "var(--chart-hover-line)" }} />
      <Bar
        dataKey="won"
        name="Won"
        stackId="a"
        fill="var(--sea-green)"
        radius={4}
        maxBarSize={34}
        isAnimationActive={false}
      >
        <LabelList
          dataKey="won"
          position="top"
          formatter={(v: unknown) => (Number(v) > 0 ? String(v) : "")}
          style={{
            fill: "var(--sea-green-ink)",
            fontSize: 13,
            fontWeight: 600,
            fontFamily: "JetBrains Mono, monospace",
          }}
        />
      </Bar>
      <Bar
        dataKey="lost"
        name="Lost"
        stackId="a"
        fill="var(--raspberry)"
        radius={4}
        maxBarSize={34}
        isAnimationActive={false}
      />
    </BarChart>
  );
}
