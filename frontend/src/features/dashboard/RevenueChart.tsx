import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";
import { formatMonth, formatMonthLong } from "../../lib/dates";
import { formatMoney, formatMoneyShort } from "../../lib/money";
import type { Dashboard } from "./api";

interface Point {
  month: string;
  won: number | null;
  expected: number | null;
  forecast: boolean;
}

export function revenuePoints(dashboard: Pick<Dashboard, "monthly" | "forecast">): Point[] {
  const past: Point[] = dashboard.monthly.map((m, i) => ({
    month: m.month,
    won: m.won_value,
    // The dashed line starts at this month's point, so the two lines meet.
    expected: i === dashboard.monthly.length - 1 ? m.won_value : null,
    forecast: false,
  }));
  const ahead: Point[] = dashboard.forecast.map((f) => ({ month: f.month, won: null, expected: f.expected_revenue, forecast: true }));
  return [...past, ...ahead];
}

const INK = "#073B4C";
const MUTED = "#4D737F";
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
    </div>
  );
}

/** Revenue won over the last 6 months, carrying on dashed as expected revenue (R-DASH-2). */
export function RevenueChart({ dashboard }: { dashboard: Dashboard }) {
  const data = revenuePoints(dashboard);
  const current = dashboard.monthly.at(-1)!.month;
  const next = dashboard.forecast[0]?.month;
  const first = dashboard.forecast[0]?.month;
  const last = dashboard.forecast.at(-1)?.month;
  const label = (key: "won" | "expected", month: string | undefined, color: string) =>
    function PointLabel(props: { x?: number | string; y?: number | string; index?: number; value?: unknown }) {
      const point = data[props.index ?? -1];
      if (!point || point.month !== month || (key === "expected" && !point.forecast)) return null;
      // This month's figure sits up and to the left of its point, clear of the "Today" label, as in the mockup.
      const won = key === "won";
      return (
        <text
          x={Number(props.x) - (won ? 10 : 0)}
          y={Number(props.y) - (won ? 10 : 14)}
          textAnchor={won ? "end" : "middle"}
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
    <LineChart responsive style={{ width: "100%", height: 290 }} data={data} margin={{ top: 28, right: 16, bottom: 0, left: 4 }} accessibilityLayer>
      <CartesianGrid vertical={false} stroke="rgb(205 216 219 / 60%)" />
      {first && last && <ReferenceArea x1={first} x2={last} fill="#FFC145" fillOpacity={0.1} ifOverflow="extendDomain" />}
      <XAxis
        dataKey="month"
        tickFormatter={formatMonth}
        tick={(props: { x: number | string; y: number | string; payload: { value: unknown } }) => {
          const month = String(props.payload.value);
          return (
            <text x={Number(props.x)} y={Number(props.y) + 14} textAnchor="middle" {...axis} fill={month === current ? INK : MUTED} fontWeight={month === current ? 600 : 400}>
              {formatMonth(month)}
            </text>
          );
        }}
        axisLine={{ stroke: "#CDD8DB" }}
        tickLine={false}
        padding={{ left: 20, right: 20 }}
      />
      <YAxis tickFormatter={(v: number) => formatMoneyShort(v).short} tick={axis} axisLine={false} tickLine={false} width={56} />
      <ReferenceLine
        x={current}
        stroke={INK}
        strokeDasharray="3 4"
        strokeOpacity={0.5}
        label={{ value: "Today", position: "insideTopLeft", offset: 6, fill: INK, fontSize: 12, fontWeight: 600, fontFamily: "JetBrains Mono, monospace" }}
      />
      <Tooltip content={TooltipBox} cursor={{ stroke: "#CDD8DB" }} />
      <Line
        type="linear"
        dataKey="expected"
        name="Expected"
        stroke="#FFC145"
        strokeWidth={3}
        strokeDasharray="7 6"
        dot={{ r: 4, fill: "#fff", stroke: "#FFC145", strokeWidth: 2.5 }}
        activeDot={{ r: 5 }}
        connectNulls={false}
        isAnimationActive={false}
        label={label("expected", next, "#8A5D00")}
      />
      <Line
        type="linear"
        dataKey="won"
        name="Won"
        stroke="#06D6A0"
        strokeWidth={3}
        dot={{ r: 4, fill: "#fff", stroke: "#06D6A0", strokeWidth: 2.5 }}
        activeDot={{ r: 5 }}
        connectNulls={false}
        isAnimationActive={false}
        label={label("won", current, "#047A5C")}
      />
    </LineChart>
  );
}
