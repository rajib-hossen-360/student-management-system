"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/shared/state-views";
import { useLanguage } from "@/providers/language-provider";
import type { AttendanceChartPoint, RevenueChartPoint } from "@/types";

export function AttendanceOverviewChart({
  data,
  title,
  description,
}: {
  data: AttendanceChartPoint[];
  title?: string;
  description?: string;
}) {
  const { t } = useLanguage();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title ?? t.dashboard.attendanceOverview}</CardTitle>
        <CardDescription>
          {description ?? t.dashboard.attendanceOverviewDesc}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <EmptyState
            title={t.dashboard.noAttendanceRecordsTitle}
            description={t.dashboard.noAttendanceRecordsDesc}
          />
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data}
                margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: "10px",
                    border: "1px solid #e2e8f0",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar
                  dataKey="present"
                  name={t.dashboard.chartPresent}
                  stackId="att"
                  fill="#10b981"
                  radius={[0, 0, 0, 0]}
                />
                <Bar
                  dataKey="late"
                  name={t.dashboard.chartLate}
                  stackId="att"
                  fill="#f59e0b"
                  radius={[0, 0, 0, 0]}
                />
                <Bar
                  dataKey="absent"
                  name={t.dashboard.chartAbsent}
                  stackId="att"
                  fill="#f43f5e"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function RevenueOverviewChart({
  data,
}: {
  data: RevenueChartPoint[];
}) {
  const { t, fmtCurrency, fmtNumber } = useLanguage();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.dashboard.monthlyRevenueOverview}</CardTitle>
        <CardDescription>
          {t.dashboard.monthlyRevenueOverviewDesc}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <EmptyState
            title={t.dashboard.noFeeRecordsTitle}
            description={t.dashboard.noFeeRecordsDesc}
          />
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data}
                margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) =>
                    `৳${fmtNumber(Math.round(v / 1000))}k`
                  }
                />
                <Tooltip
                  formatter={(value: number) => fmtCurrency(Number(value))}
                  contentStyle={{
                    borderRadius: "10px",
                    border: "1px solid #e2e8f0",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar
                  dataKey="billed"
                  name={t.dashboard.chartNetBilled}
                  fill="#6366f1"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="collected"
                  name={t.dashboard.chartCollected}
                  fill="#10b981"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="due"
                  name={t.dashboard.chartDue}
                  fill="#f43f5e"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
