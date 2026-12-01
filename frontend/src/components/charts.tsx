import { useId } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Empty } from "./ui";
import { number } from "../lib/dates";
const colors = [
  "var(--primary)",
  "var(--chart-teal)",
  "var(--chart-purple)",
  "var(--chart-amber)",
];
function Tip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: readonly { value?: unknown; name?: unknown }[];
  label?: unknown;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <strong>
        {typeof label === "string" || typeof label === "number"
          ? label
          : "Detalle"}
      </strong>
      {payload.map((p, i) => (
        <span key={i}>
          {String(p.name || "Total")}{" "}
          <b>
            {typeof p.value === "number"
              ? number(p.value)
              : String(p.value ?? "—")}
          </b>
        </span>
      ))}
    </div>
  );
}
export function TrendChart({
  data,
}: {
  data: { label: string; total: number }[];
}) {
  const id = useId().replace(/:/g, "");
  return (
    <div
      className="chart-container"
      role="img"
      aria-label={`Solicitudes por día: ${data.map((d) => `${d.label}: ${d.total}`).join(", ")}`}
    >
      <ResponsiveContainer width="100%" height={245}>
        <AreaChart
          data={data}
          margin={{ top: 15, right: 12, bottom: 0, left: -25 }}
          accessibilityLayer
        >
          <defs>
            <linearGradient id={`area${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.3} />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid
            vertical={false}
            stroke="var(--border)"
            strokeDasharray="3 5"
          />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
            dy={10}
          />
          <YAxis
            allowDecimals={false}
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
          />
          <Tooltip
            content={(p) => <Tip {...p} />}
            cursor={{ stroke: "var(--muted)", strokeDasharray: "4 4" }}
          />
          <Area
            type="monotone"
            dataKey="total"
            name="Solicitudes"
            stroke="var(--primary)"
            strokeWidth={2.5}
            fill={`url(#area${id})`}
            activeDot={{
              r: 5,
              fill: "var(--primary)",
              stroke: "var(--surface)",
              strokeWidth: 3,
            }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
export function StatusChart({
  data,
}: {
  data: { name: string; value: number }[];
}) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (!total)
    return (
      <Empty
        title="Sin solicitudes en el periodo"
        description="La distribución aparecerá cuando se creen solicitudes."
      />
    );
  return (
    <div className="status-chart">
      <div className="donut-wrap">
        <ResponsiveContainer width="100%" height={185}>
          <PieChart accessibilityLayer>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius={62}
              outerRadius={80}
              paddingAngle={4}
              cornerRadius={5}
              stroke="none"
              isAnimationActive={false}
            >
              {data.map((_, i) => (
                <Cell key={i} fill={colors[i % colors.length]} />
              ))}
            </Pie>
            <Tooltip content={(p) => <Tip {...p} />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-center">
          <strong>{number(total)}</strong>
          <span>solicitudes</span>
        </div>
      </div>
      <div className="chart-legend">
        {data.map((d, i) => (
          <div key={d.name}>
            <i style={{ background: colors[i % colors.length] }} />
            <span>{d.name}</span>
            <strong>{number(d.value)}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}
export function HoursChart({
  data,
}: {
  data: { name: string; horas: number }[];
}) {
  if (!data.length)
    return (
      <Empty
        title="Sin reservas en este periodo"
        description="Las horas reservadas se mostrarán agrupadas por espacio."
      />
    );
  return (
    <div
      role="img"
      aria-label={`Horas reservadas: ${data.map((d) => `${d.name}: ${number(d.horas)}`).join(", ")}`}
      className="chart-container"
    >
      <ResponsiveContainer
        width="100%"
        height={Math.max(190, Math.min(420, data.length * 45))}
      >
        <BarChart
          data={data}
          layout="vertical"
          margin={{ left: 10, right: 35 }}
          accessibilityLayer
        >
          <CartesianGrid
            horizontal={false}
            stroke="var(--border)"
            strokeDasharray="3 5"
          />
          <XAxis
            type="number"
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={130}
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
          />
          <Tooltip
            content={(p) => <Tip {...p} />}
            cursor={{ fill: "var(--surface-hover)" }}
          />
          <Bar
            dataKey="horas"
            name="Horas"
            fill="var(--primary)"
            radius={[0, 5, 5, 0]}
            maxBarSize={15}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
