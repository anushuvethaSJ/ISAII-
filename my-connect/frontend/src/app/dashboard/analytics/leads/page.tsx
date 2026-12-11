"use client";

import React, { useEffect, useState } from "react";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ApiClient } from "@/lib/api";
import { AnalyticsNavTabs } from "@/components/analytics/AnalyticsNavTabs";
import { DateFilterState, DateRangeFilterBar } from "@/components/analytics/DateRangeFilterBar";
import { Card } from "@/components/ui/Card";
import { ToastBanner } from "@/components/ui/ToastBanner";
import { Loader2 } from "lucide-react";

export default function LeadConversionAnalyticsPage() {
  const [dateFilter, setDateFilter] = useState<DateFilterState>({ preset: "", start_date: "", end_date: "" });
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    ApiClient.getLeadAnalytics(dateFilter)
      .then(setData)
      .catch((err: any) => setError(err.message || "Failed to load lead analytics."))
      .finally(() => setLoading(false));
  }, [dateFilter]);

  const maxStatus = Math.max(1, ...(data?.status_distribution || []).map((s: any) => s.count));

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">Lead Conversion Analytics</h2>
          <p className="text-xs text-slate-400 mt-1">Conversion funnel, lead sources, assignment status, and daily trends.</p>
        </div>

        <AnalyticsNavTabs />
        <DateRangeFilterBar value={dateFilter} onChange={setDateFilter} />

        {error && <ToastBanner type="error" message={error} onClose={() => setError(null)} />}

        {loading ? (
          <div className="py-14 flex items-center justify-center gap-2 text-slate-400 text-xs">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading lead analytics...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="space-y-4">
              <h3 className="text-sm font-bold text-white">Lead Status Funnel</h3>
              {(data?.status_distribution || []).length === 0 ? (
                <p className="text-xs text-slate-400">No leads in selected period.</p>
              ) : (
                <div className="space-y-2.5">
                  {data.status_distribution.map((s: any) => (
                    <div key={s.status} className="space-y-1 text-xs">
                      <div className="flex justify-between text-slate-300">
                        <span className="capitalize">{String(s.status).replace("_", " ")}</span>
                        <span className="font-bold text-white">{s.count}</span>
                      </div>
                      <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-brand-500 rounded-full"
                          style={{ width: `${Math.round((s.count / maxStatus) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="space-y-4">
              <h3 className="text-sm font-bold text-white">Lead Source Effectiveness</h3>
              {(data?.source_analysis || []).length === 0 ? (
                <p className="text-xs text-slate-400">No lead source data available.</p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-800/60 text-slate-400 uppercase text-[10px]">
                    <tr>
                      <th className="p-2.5">Source</th>
                      <th className="p-2.5">Total</th>
                      <th className="p-2.5">Converted</th>
                      <th className="p-2.5">Conv %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-slate-300">
                    {data.source_analysis.map((src: any) => (
                      <tr key={src.source}>
                        <td className="p-2.5 capitalize text-white">{String(src.source).replace("_", " ")}</td>
                        <td className="p-2.5">{src.total}</td>
                        <td className="p-2.5 text-emerald-400">{src.converted}</td>
                        <td className="p-2.5">{src.conversion_percentage}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>

            <Card className="space-y-3">
              <h3 className="text-sm font-bold text-white">Converted vs Lost & Assignment</h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-slate-800/40 rounded-lg">
                  <span className="text-slate-400 block">Converted</span>
                  <span className="text-xl font-black text-emerald-400">{data?.converted_vs_lost?.converted ?? 0}</span>
                </div>
                <div className="p-3 bg-slate-800/40 rounded-lg">
                  <span className="text-slate-400 block">Lost</span>
                  <span className="text-xl font-black text-rose-400">{data?.converted_vs_lost?.lost ?? 0}</span>
                </div>
                <div className="p-3 bg-slate-800/40 rounded-lg">
                  <span className="text-slate-400 block">Assigned</span>
                  <span className="text-xl font-black text-white">{data?.assignment_summary?.assigned ?? 0}</span>
                </div>
                <div className="p-3 bg-slate-800/40 rounded-lg">
                  <span className="text-slate-400 block">Unassigned</span>
                  <span className="text-xl font-black text-amber-400">{data?.assignment_summary?.unassigned ?? 0}</span>
                </div>
              </div>
            </Card>

            <Card className="space-y-3">
              <h3 className="text-sm font-bold text-white">Date-Wise Conversion Trend</h3>
              {(data?.date_trends || []).length === 0 ? (
                <p className="text-xs text-slate-400">No date trend records available.</p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto text-xs">
                  {data.date_trends.map((d: any) => (
                    <div key={d.date} className="flex justify-between p-2 rounded bg-slate-800/40">
                      <span className="text-slate-300">{d.date}</span>
                      <span>
                        <strong className="text-white">{d.total_leads}</strong> leads •{" "}
                        <strong className="text-emerald-400">{d.converted_leads}</strong> converted
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
