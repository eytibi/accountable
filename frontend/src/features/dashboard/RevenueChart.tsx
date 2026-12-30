import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import { formatMonth, formatMonthLong } from "../../lib/dates";
import { formatMoney, formatMoneyShort } from "../../lib/money";
import type { Dashboard } from "./api";

interface Point {
  month: string;
  won: number | null;
  expected: number | null;
  /** This month only: the expected revenue of open deals still to close this month. */
  pending: number;
  forecast: boolean;
}

/**
 * The solid line is revenue won. The dashed line starts at this month, where it's
 * expected to finish (won so far plus the open deals still to close this month),
 * then runs through the next months' expected revenue (R-DASH-2).
 */
export function revenuePoints(dashboard: Pick<Dashboard, "monthly" | "forecast">): Point[] {
  const current = dashboard.monthly.at(-1)?.month;
  const rest = dashboard.forecast.find((f) => f.month === current)?.expected_revenue ?? 0;
  const past: Point[] = dashboard.monthly.map((m) => ({
    month: m.month,
    won: m.won_value,
    expected: m.month === current ? m.won_value + rest : null,
    pending: m.month === current ? rest : 0,
    forecast: false,
  }));
  const ahead: Point[] = dashboard.forecast
    .filter((f) => f.month !== current)
    .map((f) => ({ month: f.month, won: null, expected: f.expected_revenue, pending: 0, forecast: true }));
  return [...past, ...ahead];
}

export type LabelPlace = "won" | "finish" | "next";

/**
 * Which figures the chart labels (spec 2.4): this month's revenue won, this month's
 * expected finish when it's higher than that, and next month's expected revenue.
 */
export function labelPlace(
  point: Point,
  key: "won" | "expected",
  current: string,
  next: string | undefined,
): LabelPlace | null {
  if (key === "won") return point.month === current ? "won" : null;
  if (point.forecast) return point.month === next ? "next" : null;
  return point.month === current && point.pending > 0 ? "finish" : null;
}

// This month's won figure sits up and to the left of its point, clear of the "Today" label, as in the
// mockup. The expected finish sits up and to the right of its own point, so the two never overlap.
const PLACES: Record<LabelPlace, { dx: number; dy: number; anchor: "start" | "middle" | "end" }> = {
  won: { dx: -10, dy: -10, anchor: "end" },
  finish: { dx: 10, dy: -10, anchor: "start" },
  next: { dx: 0, dy: -14, anchor: "middle" },
};

// The "Today" label sits at the top of its marker: 6px into the plot, 12px text.
const TOP_MARGIN = 28;
const TODAY_OFFSET = 6;
/** The lowest a label's baseline may be pushed to stay clear of "Today": below its text, plus a line. */
export const BELOW_TODAY = TOP_MARGIN + TODAY_OFFSET + 14 + 14;

const INK = "var(--ink)";
const MUTED = "var(--ink-muted)";
const axis = { fontFamily: "JetBrains Mono, monospace", fontSize: 12, fill: MUTED };

function TooltipBox({ active, payload }: TooltipContentProps) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload as Point;
  const value = point.forecast ? point.expected : point.won;
  return (
    <div className="chart-tip">
      <div className="t">{formatMonthLong(point.month)}</div>
      <div>
        {point.forecast ? "Expected" : "Won"} <b className="mono">{formatMoney(value ?? 0)}</b>
      </div>
      {point.pending > 0 && (
        <div>
          Still expected <b className="mono">{formatMoney(point.pending)}</b>
        </div>
      )}
    </div>
  );
}

/** Revenue won over the last 6 months, carrying on dashed as expected revenue (R-DASH-2). */
export function RevenueChart({ dashboard }: { dashboard: Dashboard }) {
  const data = revenuePoints(dashboard);
  const current = dashboard.monthly.at(-1)!.month;
  const ahead = dashboard.forecast.filter((f) => f.month !== current);
  const next = ahead[0]?.month;
  const last = ahead.at(-1)?.month;
  const label = (key: "won" | "expected", color: string) =>
    function PointLabel(props: { x?: number | string; y?: number | string; index?: number; value?: unknown }) {
      const point = data[props.index ?? -1];
      const place = point ? labelPlace(point, key, current, next) : null;
      if (!place) return null;
      const { dx, dy, anchor } = PLACES[place];
      // The expected finish sits right of the marker, under "Today" when the point is near the top.
      const y = place === "finish" ? Math.max(Number(props.y) + dy, BELOW_TODAY) : Number(props.y) + dy;
      return (
        <text
          x={Number(props.x) + dx}
          y={y}
          textAnchor={anchor}
          fontFamily="JetBrains Mono, monospace"
          fontSize={12}
          fontWeight={600}
          fill={color}
        >
          {formatMoney(Number(props.value))}
        </text>
      );
    };

  return (
    <LineChart
      responsive
      style={{ width: "100%", height: 290 }}
      data={data}
      margin={{ top: TOP_MARGIN, right: 16, bottom: 0, left: 4 }}
      accessibilityLayer
    >
      <CartesianGrid vertical={false} stroke="var(--line)" />
      {next && last && (
        <ReferenceArea x1={next} x2={last} fill="var(--marigold)" fillOpacity={0.1} ifOverflow="extendDomain" />
      )}
      <XAxis
        dataKey="month"
        tickFormatter={formatMonth}
        tick={(props: { x: number | string; y: number | string; payload: { value: unknown } }) => {
          const month = String(props.payload.value);
          return (
            <text
              x={Number(props.x)}
              y={Number(props.y) + 14}
              textAnchor="middle"
              {...axis}
              fill={month === current ? INK : MUTED}
              fontWeight={month === current ? 600 : 400}
            >
              {formatMonth(month)}
            </text>
          );
        }}
        axisLine={{ stroke: "var(--control-line)" }}
        tickLine={false}
        padding={{ left: 20, right: 20 }}
      />
      <YAxis
        tickFormatter={(v: number) => formatMoneyShort(v).short}
        tick={axis}
        axisLine={false}
        tickLine={false}
        width={56}
      />
      <ReferenceLine
        x={current}
        stroke={INK}
        strokeDasharray="3 4"
        strokeOpacity={0.5}
        label={{
          value: "Today",
          position: "insideTopLeft",
          offset: TODAY_OFFSET,
          fill: INK,
          fontSize: 12,
          fontWeight: 600,
          fontFamily: "JetBrains Mono, monospace",
        }}
      />
      <Tooltip content={TooltipBox} cursor={{ stroke: "var(--control-line)" }} />
      <Line
        type="linear"
        dataKey="expected"
        name="Expected"
        stroke="var(--marigold)"
        strokeWidth={3}
        strokeDasharray="7 6"
        dot={{ r: 4, fill: "var(--panel)", stroke: "var(--marigold)", strokeWidth: 2.5 }}
        activeDot={{ r: 5, stroke: "var(--panel)" }}
        connectNulls={false}
        isAnimationActive={false}
        label={label("expected", "var(--marigold-ink)")}
      />
      <Line
        type="linear"
        dataKey="won"
        name="Won"
        stroke="var(--sea-green)"
        strokeWidth={3}
        dot={{ r: 4, fill: "var(--panel)", stroke: "var(--sea-green)", strokeWidth: 2.5 }}
        activeDot={{ r: 5, stroke: "var(--panel)" }}
        connectNulls={false}
        isAnimationActive={false}
        label={label("won", "var(--sea-green-ink)")}
      />
    </LineChart>
  );
}
