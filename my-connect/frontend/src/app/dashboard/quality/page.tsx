"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { ToastBanner } from "@/components/ui/ToastBanner";
import { QualityNavTabs } from "@/components/quality/QualityNavTabs";
import { DateRangeFilterBar, DateFilterState } from "@/components/analytics/DateRangeFilterBar";
import { ApiClient } from "@/lib/api";
import { Award, CheckCircle2, AlertTriangle, Users, MessageSquareWarning, ClipboardCheck } from "lucide-react";

interface QualityOverviewData {
  summary: {
    total_calls_evaluated: number;
    average_quality_score: number;
    passing_percentage: number;
    below_target_evaluations: number;
    coaching_total: number;
    coaching_completion_rate: number;
  };
  criterion_performance: Array<{
    criterion_name: string;
    average_percentage: number;
    samples: number;
  }>;
  common_improvement_areas: Array<{
    criterion_name: string;
    average_percentage: number;
    samples: number;
  }>;
  employee_quality: Array<{
    employee_id: number;
    employee_name: string;
    employee_code: string;
    evaluations_count: number;
    average_quality_score: number;
    passing_percentage: number;
  }>;
  branch_quality: Array<{
    branch_id: number;
    branch_name: string;
    evaluations_count: number;
    average_quality_score: number;
    passing_percentage: number;
  }>;
  dispute_stats: Record<string, number>;
}

export default function QualityOverviewPage() {
  const [dateFilter, setDateFilter] = useState<DateFilterState>({
    preset: "last_30_days",
    start_date: "",
    end_date: "",
  });
  const [data, setData] = useState<QualityOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params: Record<string, string> = {};
      if (dateFilter.preset) params.preset = dateFilter.preset;
      if (dateFilter.start_date) params.start_date = dateFilter.start_date;
      if (dateFilter.end_date) params.end_date = dateFilter.end_date;

      const res = await ApiClient.getQualityOverview(params);
      setData(res.data || res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load quality overview");
    } finally {
      setLoading(false);
    }
  }, [dateFilter]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const summary = data?.summary || {
    total_calls_evaluated: 0,
    average_quality_score: 0,
    passing_percentage: 0,
    below_target_evaluations: 0,
    coaching_total: 0,
    coaching_completion_rate: 0,
  };

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Call Quality Assurance</h1>
            <p className="text-sm text-slate-400 mt-1">
              Evaluate call quality, monitor scorecard criteria, and track coaching effectiveness.
            </p>
          </div>
        </div>

        <QualityNavTabs />
        <DateRangeFilterBar value={dateFilter} onChange={setDateFilter} />

        {error && <ToastBanner type="error" message={error} onClose={() => setError("")} />}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-28 rounded-xl bg-slate-900/50 border border-slate-800 animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
              <Card>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400">Calls Evaluated</span>
                  <ClipboardCheck className="w-4 h-4 text-brand-400" />
                </div>
                <p className="text-2xl font-bold text-white mt-2">{summary.total_calls_evaluated}</p>
              </Card>
              <Card>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400">Avg Quality Score</span>
                  <Award className="w-4 h-4 text-emerald-400" />
                </div>
                <p className="text-2xl font-bold text-white mt-2">
                  {summary.average_quality_score !== null && summary.average_quality_score !== undefined
                    ? `${summary.average_quality_score}%`
                    : "—"}
                </p>
              </Card>
              <Card>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400">Passing Rate</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                </div>
                <p className="text-2xl font-bold text-white mt-2">{summary.passing_percentage}%</p>
              </Card>
              <Card>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400">Below Target</span>
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                </div>
                <p className="text-2xl font-bold text-white mt-2">{summary.below_target_evaluations}</p>
              </Card>
              <Card>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400">Coaching Sessions</span>
                  <Users className="w-4 h-4 text-sky-400" />
                </div>
                <p className="text-2xl font-bold text-white mt-2">{summary.coaching_total}</p>
              </Card>
              <Card>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400">Coaching Completion</span>
                  <CheckCircle2 className="w-4 h-4 text-brand-400" />
                </div>
                <p className="text-2xl font-bold text-white mt-2">{summary.coaching_completion_rate}%</p>
              </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <Card className="lg:col-span-2">
                <h2 className="text-base font-semibold text-white mb-4">Criterion-Wise Performance</h2>
                {!data?.criterion_performance?.length ? (
                  <p className="text-sm text-slate-500 py-8 text-center">No evaluation scores recorded in this period.</p>
                ) : (
                  <div className="space-y-3">
                    {data.criterion_performance.map((c) => (
                      <div key={c.criterion_name} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-200 font-medium">{c.criterion_name}</span>
                          <span className="text-slate-400">
                            {c.average_percentage}% ({c.samples} samples)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              c.average_percentage >= 70
                                ? "bg-emerald-500"
                                : c.average_percentage >= 50
                                ? "bg-amber-500"
                                : "bg-rose-500"
                            }`}
                            style={{ width: `${Math.min(100, Math.max(0, c.average_percentage))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <div className="space-y-6">
                <Card>
                  <h2 className="text-base font-semibold text-white mb-3">Common Improvement Areas</h2>
                  {!data?.common_improvement_areas?.length ? (
                    <p className="text-xs text-slate-500 py-4">No improvement areas flagged yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {data.common_improvement_areas.map((item) => (
                        <div
                          key={item.criterion_name}
                          className="p-2.5 rounded-lg bg-slate-950/60 border border-slate-800 flex items-center justify-between"
                        >
                          <span className="text-xs text-slate-200">{item.criterion_name}</span>
                          <Badge variant={item.average_percentage < 70 ? "warning" : "neutral"}>
                            {item.average_percentage}%
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                <Card>
                  <div className="flex items-center gap-2 mb-3">
                    <MessageSquareWarning className="w-4 h-4 text-amber-400" />
                    <h2 className="text-base font-semibold text-white">Dispute Statistics</h2>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {["pending", "accepted", "rejected", "resolved"].map((st) => (
                      <div key={st} className="p-2.5 rounded-lg bg-slate-950/60 border border-slate-800 flex justify-between">
                        <span className="capitalize text-slate-400">{st}</span>
                        <span className="font-semibold text-white">{data?.dispute_stats?.[st] ?? 0}</span>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <h2 className="text-base font-semibold text-white mb-4">Employee Quality Scores</h2>
                {!data?.employee_quality?.length ? (
                  <p className="text-sm text-slate-500 py-6 text-center">No employee quality records found.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400">
                          <th className="py-2 pr-3">Employee</th>
                          <th className="py-2 pr-3">Evaluations</th>
                          <th className="py-2 pr-3">Avg Score</th>
                          <th className="py-2">Pass Rate</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {data.employee_quality.map((emp) => (
                          <tr key={emp.employee_id}>
                            <td className="py-2.5 pr-3">
                              <div className="font-medium text-white">{emp.employee_name}</div>
                              <div className="text-slate-500">{emp.employee_code}</div>
                            </td>
                            <td className="py-2.5 pr-3 text-slate-300">{emp.evaluations_count}</td>
                            <td className="py-2.5 pr-3 font-semibold text-white">{emp.average_quality_score}%</td>
                            <td className="py-2.5">
                              <Badge variant={emp.passing_percentage >= 70 ? "success" : "warning"}>
                                {emp.passing_percentage}%
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>

              <Card>
                <h2 className="text-base font-semibold text-white mb-4">Branch Quality Scores</h2>
                {!data?.branch_quality?.length ? (
                  <p className="text-sm text-slate-500 py-6 text-center">No branch quality records found.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400">
                          <th className="py-2 pr-3">Branch</th>
                          <th className="py-2 pr-3">Evaluations</th>
                          <th className="py-2 pr-3">Avg Score</th>
                          <th className="py-2">Pass Rate</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {data.branch_quality.map((b) => (
                          <tr key={b.branch_id}>
                            <td className="py-2.5 pr-3 font-medium text-white">{b.branch_name}</td>
                            <td className="py-2.5 pr-3 text-slate-300">{b.evaluations_count}</td>
                            <td className="py-2.5 pr-3 font-semibold text-white">{b.average_quality_score}%</td>
                            <td className="py-2.5">
                              <Badge variant={b.passing_percentage >= 70 ? "success" : "warning"}>
                                {b.passing_percentage}%
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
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
