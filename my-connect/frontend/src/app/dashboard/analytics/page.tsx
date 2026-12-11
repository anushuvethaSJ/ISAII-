"use client";

import React, { useEffect, useState } from "react";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ApiClient } from "@/lib/api";
import { AnalyticsNavTabs } from "@/components/analytics/AnalyticsNavTabs";
import { DateFilterState, DateRangeFilterBar } from "@/components/analytics/DateRangeFilterBar";
import { Card } from "@/components/ui/Card";
import { ToastBanner } from "@/components/ui/ToastBanner";
import { BarChart3, Loader2 } from "lucide-react";

export default function AnalyticsOverviewPage() {
  const [dateFilter, setDateFilter] = useState<DateFilterState>({ preset: "", start_date: "", end_date: "" });
  const [kpis, setKpis] = useState<Record<string, number> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    ApiClient.getAnalyticsOverview(dateFilter)
      .then((res) => setKpis(res.kpis))
      .catch((err: any) => setError(err.message || "Failed to load analytics overview."))
      .finally(() => setLoading(false));
  }, [dateFilter]);

  const cards = kpis
    ? [
        { label: "Total Leads", value: kpis.total_leads, accent: "text-white" },
        { label: "New Leads", value: kpis.new_leads, accent: "text-slate-300" },
        { label: "Assigned Leads", value: kpis.assigned_leads, accent: "text-blue-400" },
        { label: "Converted Leads", value: kpis.converted_leads, accent: "text-emerald-400" },
        { label: "Lost Leads", value: kpis.lost_leads, accent: "text-rose-400" },
        { label: "Conversion Rate", value: `${kpis.lead_conversion_percentage}%`, accent: "text-teal-400" },
        { label: "Total Calls", value: kpis.total_calls, accent: "text-white" },
        { label: "Connected Calls", value: kpis.connected_calls, accent: "text-emerald-400" },
        { label: "Missed Calls", value: kpis.missed_calls, accent: "text-amber-400" },
        { label: "Pending Follow-ups", value: kpis.pending_follow_ups, accent: "text-amber-300" },
        { label: "Overdue Follow-ups", value: kpis.overdue_follow_ups, accent: "text-rose-400" },
        { label: "Completed Tasks", value: kpis.completed_tasks, accent: "text-emerald-400" },
      ]
    : [];

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <div className="pb-2">
          <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-brand-400" />
            <span>Reports & Analytics Center</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Real-time database-backed KPIs scoped to your authorized organization, branch, or team.
          </p>
        </div>

        <AnalyticsNavTabs />
        <DateRangeFilterBar value={dateFilter} onChange={setDateFilter} />

        {error && <ToastBanner type="error" message={error} onClose={() => setError(null)} />}

        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-slate-400 text-xs">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Computing analytics...</span>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {cards.map((c) => (
              <Card key={c.label} className="p-4 bg-slate-900/60">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                  {c.label}
                </span>
                <p className={`text-2xl font-black mt-2 ${c.accent}`}>{c.value}</p>
              </Card>
            ))}
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
