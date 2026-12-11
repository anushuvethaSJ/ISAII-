"use client";

import React, { useEffect, useState } from "react";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ApiClient } from "@/lib/api";
import { AnalyticsNavTabs } from "@/components/analytics/AnalyticsNavTabs";
import { DateFilterState, DateRangeFilterBar } from "@/components/analytics/DateRangeFilterBar";
import { Card } from "@/components/ui/Card";
import { ToastBanner } from "@/components/ui/ToastBanner";
import { Loader2 } from "lucide-react";

export default function CallAnalyticsPage() {
  const [dateFilter, setDateFilter] = useState<DateFilterState>({ preset: "", start_date: "", end_date: "" });
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    ApiClient.getCallAnalytics(dateFilter)
      .then(setData)
      .catch((err: any) => setError(err.message || "Failed to load call analytics."))
      .finally(() => setLoading(false));
  }, [dateFilter]);

  const s = data?.summary;

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">Call Analytics</h2>
          <p className="text-xs text-slate-400 mt-1">Inbound/outbound call volume, duration trends, and disposition breakdown.</p>
        </div>

        <AnalyticsNavTabs />
        <DateRangeFilterBar value={dateFilter} onChange={setDateFilter} />

        {error && <ToastBanner type="error" message={error} onClose={() => setError(null)} />}

        {loading ? (
          <div className="py-14 flex items-center justify-center gap-2 text-slate-400 text-xs">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading call analytics...</span>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {[
                { label: "Total Calls", value: s?.total_calls ?? 0 },
                { label: "Outbound", value: s?.outbound_calls ?? 0 },
                { label: "Inbound", value: s?.inbound_calls ?? 0 },
                { label: "Connected", value: s?.connected_calls ?? 0 },
                { label: "Missed", value: s?.missed_calls ?? 0 },
                { label: "Failed", value: s?.failed_calls ?? 0 },
                { label: "Avg Duration", value: s?.avg_duration_seconds !== null && s?.avg_duration_seconds !== undefined ? `${s.avg_duration_seconds}s` : "—" },
              ].map((item) => (
                <Card key={item.label} className="p-3.5 bg-slate-900/60">
                  <span className="text-[10px] font-semibold uppercase text-slate-400 block">{item.label}</span>
                  <p className="text-xl font-black text-white mt-1.5">{item.value}</p>
                </Card>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="space-y-3">
                <h3 className="text-sm font-bold text-white">Date-Wise Call Volume</h3>
                {(data?.date_volume || []).length === 0 ? (
                  <p className="text-xs text-slate-400">No calls in selected period.</p>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
                    {data.date_volume.map((d: any) => (
                      <div key={d.date} className="flex justify-between p-2.5 rounded bg-slate-800/40">
                        <span className="text-slate-300">{d.date}</span>
                        <span>
                          <strong className="text-white">{d.total_calls}</strong> total •{" "}
                          <strong className="text-emerald-400">{d.connected_calls}</strong> connected •{" "}
                          <span className="text-slate-400">{d.avg_duration_seconds}s avg</span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card className="space-y-3">
                <h3 className="text-sm font-bold text-white">Disposition Distribution</h3>
                {(data?.disposition_distribution || []).length === 0 ? (
                  <p className="text-xs text-slate-400">No dispositions logged in selected period.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {data.disposition_distribution.map((disp: any) => (
                      <div key={disp.disposition} className="flex justify-between p-2.5 rounded bg-slate-800/40">
                        <span className="capitalize text-slate-200">{String(disp.disposition).replace(/_/g, " ")}</span>
                        <span className="font-bold text-brand-400">{disp.count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </>
        )}
      </div>
    </ProtectedRoute>
  );
}
