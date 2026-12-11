"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ApiClient } from "@/lib/api";
import { AnalyticsNavTabs } from "@/components/analytics/AnalyticsNavTabs";
import { DateFilterState, DateRangeFilterBar } from "@/components/analytics/DateRangeFilterBar";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ToastBanner } from "@/components/ui/ToastBanner";
import { Search, Loader2 } from "lucide-react";

export default function EmployeeAnalyticsPage() {
  const [dateFilter, setDateFilter] = useState<DateFilterState>({ preset: "", start_date: "", end_date: "" });
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("rank");
  const [sortDir, setSortDir] = useState("desc");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<any[]>([]);
  const [meta, setMeta] = useState({ total: 0, last_page: 1 });
  const [criteria, setCriteria] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await ApiClient.getEmployeeAnalytics({
        ...dateFilter,
        search,
        sort_by: sortBy,
        sort_dir: sortDir,
        page,
        per_page: 12,
      });
      setRows(res.data || []);
      setMeta(res.meta || { total: 0, last_page: 1 });
      setCriteria(res.ranking_criteria || "");
    } catch (err: any) {
      setError(err.message || "Failed to load employee analytics.");
    } finally {
      setLoading(false);
    }
  }, [dateFilter, search, sortBy, sortDir, page]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">Employee Performance Reports</h2>
          <p className="text-xs text-slate-400 mt-1">{criteria || "Transparent employee activity & conversion metrics."}</p>
        </div>

        <AnalyticsNavTabs />
        <DateRangeFilterBar
          value={dateFilter}
          onChange={(v) => {
            setPage(1);
            setDateFilter(v);
          }}
        />

        {error && <ToastBanner type="error" message={error} onClose={() => setError(null)} />}

        <Card className="p-4 flex flex-col sm:flex-row gap-3 items-center justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search name or employee code..."
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-100"
            />
          </div>

          <div className="flex gap-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200"
            >
              <option value="rank">Sort: Overall Rank</option>
              <option value="calls">Sort: Total Calls</option>
              <option value="conversions">Sort: Conversions</option>
              <option value="conversion_rate">Sort: Conversion Rate %</option>
            </select>
            <select
              value={sortDir}
              onChange={(e) => setSortDir(e.target.value)}
              className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200"
            >
              <option value="desc">Desc</option>
              <option value="asc">Asc</option>
            </select>
          </div>
        </Card>

        <Card className="p-0 overflow-hidden">
          {loading ? (
            <div className="py-14 flex items-center justify-center gap-2 text-slate-400 text-xs">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading employee performance...</span>
            </div>
          ) : rows.length === 0 ? (
            <div className="py-14 text-center text-xs text-slate-400">No employees found for this scope.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-800/60 text-slate-400 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="p-3.5">Rank</th>
                    <th className="p-3.5">Employee</th>
                    <th className="p-3.5">Calls (Conn/Miss)</th>
                    <th className="p-3.5">Avg Dur</th>
                    <th className="p-3.5">Leads (Conv/Lost)</th>
                    <th className="p-3.5">Conv %</th>
                    <th className="p-3.5">Follow-ups (Done/Overdue)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-slate-300">
                  {rows.map((r) => (
                    <tr key={r.employee_id} className="hover:bg-slate-800/30">
                      <td className="p-3.5 font-bold text-white">{r.rank ? `#${r.rank}` : "—"}</td>
                      <td className="p-3.5">
                        <p className="font-semibold text-white">{r.name}</p>
                        <p className="text-[11px] text-slate-400">
                          <span className="font-mono text-brand-400">{r.employee_code}</span> • {r.branch || "—"}
                        </p>
                      </td>
                      <td className="p-3.5">
                        <span className="font-semibold text-white">{r.total_calls}</span>{" "}
                        <span className="text-[11px] text-emerald-400">({r.connected_calls}</span> /{" "}
                        <span className="text-[11px] text-rose-400">{r.missed_calls})</span>
                      </td>
                      <td className="p-3.5">{r.avg_call_duration_seconds !== null ? `${r.avg_call_duration_seconds}s` : "—"}</td>
                      <td className="p-3.5">
                        <span className="font-semibold text-white">{r.assigned_leads}</span>{" "}
                        <span className="text-[11px] text-emerald-400">({r.converted_leads}</span> /{" "}
                        <span className="text-[11px] text-rose-400">{r.lost_leads})</span>
                      </td>
                      <td className="p-3.5">
                        <Badge variant={r.conversion_percentage > 0 ? "success" : "neutral"}>
                          {r.conversion_percentage}%
                        </Badge>
                      </td>
                      <td className="p-3.5">
                        <span className="text-emerald-400">{r.tasks_completed} done</span> •{" "}
                        <span className="text-rose-400">{r.overdue_follow_ups} overdue</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {meta.last_page > 1 && (
            <div className="p-3.5 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <span>Page {page} of {meta.last_page}</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <Button variant="outline" size="sm" disabled={page >= meta.last_page} onClick={() => setPage((p) => p + 1)}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </ProtectedRoute>
  );
}
