"use client";

import React, { useEffect, useState } from "react";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ApiClient } from "@/lib/api";
import { AnalyticsNavTabs } from "@/components/analytics/AnalyticsNavTabs";
import { DateFilterState, DateRangeFilterBar } from "@/components/analytics/DateRangeFilterBar";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { ToastBanner } from "@/components/ui/ToastBanner";
import { Loader2 } from "lucide-react";

export default function BranchOrgAnalyticsPage() {
  const [dateFilter, setDateFilter] = useState<DateFilterState>({ preset: "", start_date: "", end_date: "" });
  const [data, setData] = useState<{ organizations: any[]; branches: any[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    ApiClient.getBranchAnalytics(dateFilter)
      .then(setData)
      .catch((err: any) => setError(err.message || "Failed to load branch analytics."))
      .finally(() => setLoading(false));
  }, [dateFilter]);

  return (
    <ProtectedRoute allowedRoles={["super_admin", "branch_admin", "team_leader"]}>
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">Branch & Organization Analytics</h2>
          <p className="text-xs text-slate-400 mt-1">Organization rollups and branch-by-branch comparison.</p>
        </div>

        <AnalyticsNavTabs />
        <DateRangeFilterBar value={dateFilter} onChange={setDateFilter} />

        {error && <ToastBanner type="error" message={error} onClose={() => setError(null)} />}

        {loading ? (
          <div className="py-14 flex items-center justify-center gap-2 text-slate-400 text-xs">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading branch & organization analytics...</span>
          </div>
        ) : (
          <>
            <Card className="p-0 overflow-hidden">
              <div className="p-4 border-b border-slate-800">
                <h3 className="text-sm font-bold text-white">Organization Performance</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-800/60 text-slate-400 uppercase text-[10px]">
                    <tr>
                      <th className="p-3.5">Organization</th>
                      <th className="p-3.5">Branches</th>
                      <th className="p-3.5">Employees</th>
                      <th className="p-3.5">Leads (Conv)</th>
                      <th className="p-3.5">Conv %</th>
                      <th className="p-3.5">Calls (Conn)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-slate-300">
                    {(data?.organizations || []).map((o) => (
                      <tr key={o.organization_id}>
                        <td className="p-3.5 font-semibold text-white">{o.organization_name} ({o.organization_code})</td>
                        <td className="p-3.5">{o.branches_count}</td>
                        <td className="p-3.5">{o.employees_count}</td>
                        <td className="p-3.5">{o.total_leads} ({o.converted_leads})</td>
                        <td className="p-3.5"><Badge variant="success">{o.conversion_percentage}%</Badge></td>
                        <td className="p-3.5">{o.total_calls} ({o.connected_calls})</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card className="p-0 overflow-hidden">
              <div className="p-4 border-b border-slate-800">
                <h3 className="text-sm font-bold text-white">Branch Comparison</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-800/60 text-slate-400 uppercase text-[10px]">
                    <tr>
                      <th className="p-3.5">Branch</th>
                      <th className="p-3.5">Organization</th>
                      <th className="p-3.5">Employees</th>
                      <th className="p-3.5">Leads (Conv)</th>
                      <th className="p-3.5">Conv %</th>
                      <th className="p-3.5">Calls (Conn)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-slate-300">
                    {(data?.branches || []).map((b) => (
                      <tr key={b.branch_id}>
                        <td className="p-3.5 font-semibold text-white">{b.branch_name} ({b.branch_code})</td>
                        <td className="p-3.5">{b.organization_name || "—"}</td>
                        <td className="p-3.5">{b.employees_count}</td>
                        <td className="p-3.5">{b.total_leads} ({b.converted_leads})</td>
                        <td className="p-3.5"><Badge variant="success">{b.conversion_percentage}%</Badge></td>
                        <td className="p-3.5">{b.total_calls} ({b.connected_calls})</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        )}
      </div>
    </ProtectedRoute>
  );
}
