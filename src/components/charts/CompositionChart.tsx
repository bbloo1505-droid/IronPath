"use client";

import { useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type ChartPoint = {
  date: string;
  label: string;
  value: number | null;
  secondary?: number | null;
};

type Props = {
  data: ChartPoint[];
  unit: string;
  color?: string;
  secondaryColor?: string;
  secondaryName?: string;
  emptyMessage?: string;
};

export function CompositionChart({
  data,
  unit,
  color = "#1687FF",
  secondaryColor = "#24D0F3",
  secondaryName,
  emptyMessage = "Not enough data yet",
}: Props) {
  const hasValues = useMemo(
    () => data.some((d) => d.value != null && Number.isFinite(d.value)),
    [data],
  );

  if (!hasValues) {
    return (
      <div className="flex h-full min-h-[120px] items-center justify-center text-sm text-gym-muted">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="h-full min-h-[120px] w-full overflow-hidden">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
          <defs>
            <linearGradient id="compFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#1B2B3D" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: "#637286", fontSize: 11 }}
            axisLine={{ stroke: "#1B2B3D" }}
            tickLine={false}
            minTickGap={28}
          />
          <YAxis
            tick={{ fill: "#637286", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={44}
            domain={["auto", "auto"]}
            tickFormatter={(v) => `${v}`}
          />
          <Tooltip
            contentStyle={{
              background: "#09131F",
              border: "1px solid #1B2B3D",
              borderRadius: 10,
              color: "#F7FAFF",
            }}
            labelStyle={{ color: "#91A0B3" }}
            formatter={(value, name) => {
              if (value == null) return ["—", String(name)];
              return [`${Number(value).toFixed(1)} ${unit}`, String(name)];
            }}
          />
          <Area
            type="monotone"
            dataKey="value"
            name="Primary"
            stroke={color}
            fill="url(#compFill)"
            strokeWidth={2}
            dot={{ r: 3, fill: color, strokeWidth: 0 }}
            connectNulls
          />
          {secondaryName && (
            <Area
              type="monotone"
              dataKey="secondary"
              name={secondaryName}
              stroke={secondaryColor}
              fill="transparent"
              strokeWidth={2}
              dot={{ r: 2, fill: secondaryColor, strokeWidth: 0 }}
              connectNulls
            />
          )}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
