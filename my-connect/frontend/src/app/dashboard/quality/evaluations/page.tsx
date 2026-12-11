"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ToastBanner } from "@/components/ui/ToastBanner";
import { QualityNavTabs } from "@/components/quality/QualityNavTabs";
import { ApiClient } from "@/lib/api";
import { Eye, GraduationCap, X } from "lucide-react";

interface EvalScore {
  id: number;
  criterion_name: string;
  max_score: number;
  weight: number;
  assigned_score: number;
  remarks: string | null;
}

interface EvaluationItem {
  id: number;
  call_id: number;
  scorecard_version: number;
  total_score: number;
  max_possible_score: number;
  percentage: number;
  status: string;
  is_re_evaluation: boolean;
  general_feedback: string | null;
  improvement_suggestions: string | null;
  evaluated_at: string;
  employee?: { id: number; name: string; employee_code?: string };
  reviewer?: { id: number; name: string };
  scores?: EvalScore[];
}

export default function QualityEvaluationsPage() {
  const [items, setItems] = useState<EvaluationItem[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [detailEval, setDetailEval] = useState<EvaluationItem | null>(null);
  const [coachTarget, setCoachTarget] = useState<EvaluationItem | null>(null);
  const [coachTitle, setCoachTitle] = useState("");
  const [coachAreas, setCoachAreas] = useState("");
  const [coachGoals, setCoachGoals] = useState("");
  const [coachDue, setCoachDue] = useState("");
  const [coachSaving, setCoachSaving] = useState(false);

  const loadEvaluations = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = { page };
      if (statusFilter) params.status = statusFilter;
      const res = await ApiClient.getQualityEvaluations(params);
      const paginator = res.data || res;
      setItems(paginator.data || []);
      setLastPage(paginator.last_page || 1);
    } catch (err: unknown) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to load evaluations",
      });
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    loadEvaluations();
  }, [loadEvaluations]);

  const openCoachModal = (ev: EvaluationItem) => {
    setCoachTarget(ev);
    setCoachTitle(`QA Coaching for Call #${ev.call_id}`);
    setCoachAreas(ev.improvement_suggestions || "");
    setCoachGoals("Achieve >= 75% on next 5 evaluated calls.");
    const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    setCoachDue(nextWeek);
  };

  const handleCreateCoaching = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coachTarget?.employee?.id) return;
    setCoachSaving(true);
    try {
      await ApiClient.createCoachingSession({
        employee_id: coachTarget.employee.id,
        evaluation_id: coachTarget.id,
        title: coachTitle,
        improvement_areas: coachAreas,
        coaching_goals: coachGoals,
        due_at: coachDue,
      });
      setToast({ type: "success", message: "Coaching session assigned and linked to evaluation." });
      setCoachTarget(null);
    } catch (err: unknown) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to assign coaching",
      });
    } finally {
      setCoachSaving(false);
    }
  };

  return (
    <ProtectedRoute allowedRoles={["super_admin", "branch_admin", "team_leader"]}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Quality Evaluations</h1>
            <p className="text-sm text-slate-400 mt-1">
              Audit completed call evaluations, inspect criterion breakdowns, and assign agent coaching.
            </p>
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
            className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200"
          >
            <option value="">All Statuses</option>
            <option value="passed">Passed</option>
            <option value="failed">Failed</option>
          </select>
        </div>

        <QualityNavTabs />
        {toast && <ToastBanner type={toast.type} message={toast.message} onClose={() => setToast(null)} />}

        <Card>
          {loading ? (
            <p className="text-sm text-slate-400 py-8 text-center">Loading evaluations...</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-slate-500 py-10 text-center">No evaluations found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2.5 pr-3">Eval ID</th>
                    <th className="py-2.5 pr-3">Call</th>
                    <th className="py-2.5 pr-3">Employee</th>
                    <th className="py-2.5 pr-3">Reviewer</th>
                    <th className="py-2.5 pr-3">Score</th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5 pr-3">Evaluated At</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {items.map((ev) => (
                    <tr key={ev.id} className="hover:bg-slate-900/40">
                      <td className="py-3 pr-3 font-mono text-slate-300">
                        #{ev.id}{" "}
                        {ev.is_re_evaluation && (
                          <Badge variant="neutral" className="ml-1">
                            Re-eval
                          </Badge>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-slate-300">Call #{ev.call_id}</td>
                      <td className="py-3 pr-3 font-medium text-white">{ev.employee?.name || "—"}</td>
                      <td className="py-3 pr-3 text-slate-300">{ev.reviewer?.name || "—"}</td>
                      <td className="py-3 pr-3 font-semibold text-white">{ev.percentage}%</td>
                      <td className="py-3 pr-3">
                        <Badge variant={ev.status === "passed" ? "success" : "danger"}>
                          {ev.status.toUpperCase()}
                        </Badge>
                      </td>
                      <td className="py-3 pr-3 text-slate-400">
                        {new Date(ev.evaluated_at).toLocaleString()}
                      </td>
                      <td className="py-3 text-right space-x-2">
                        <Button size="sm" variant="outline" onClick={() => setDetailEval(ev)}>
                          <Eye className="w-3.5 h-3.5 mr-1" /> Breakdown
                        </Button>
                        <Button size="sm" onClick={() => openCoachModal(ev)}>
                          <GraduationCap className="w-3.5 h-3.5 mr-1" /> Coach
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {lastPage > 1 && (
            <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-800 text-xs">
              <span className="text-slate-400">
                Page {page} of {lastPage}
              </span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <Button size="sm" variant="outline" disabled={page >= lastPage} onClick={() => setPage((p) => p + 1)}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>

        {detailEval && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-2xl max-h-[85vh] overflow-y-auto p-6 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-lg font-bold text-white">
                    Evaluation #{detailEval.id} Breakdown (Template v{detailEval.scorecard_version})
                  </h2>
                  <p className="text-xs text-slate-400">
                    {detailEval.employee?.name} • Score: {detailEval.percentage}% ({detailEval.status})
                  </p>
                </div>
                <button onClick={() => setDetailEval(null)} className="text-slate-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-2">
                {detailEval.scores?.map((s) => (
                  <div
                    key={s.id}
                    className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-white">{s.criterion_name}</div>
                      {s.remarks && <div className="text-slate-400 mt-0.5">{s.remarks}</div>}
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-bold text-white">
                        {s.assigned_score} / {s.max_score}
                      </span>
                      <div className="text-[11px] text-slate-500">Weight: {s.weight}%</div>
                    </div>
                  </div>
                ))}
              </div>

              {detailEval.general_feedback && (
                <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800 text-xs">
                  <div className="font-semibold text-slate-300 mb-1">General Feedback</div>
                  <p className="text-slate-400">{detailEval.general_feedback}</p>
                </div>
              )}
              {detailEval.improvement_suggestions && (
                <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800 text-xs">
                  <div className="font-semibold text-slate-300 mb-1">Improvement Suggestions</div>
                  <p className="text-slate-400">{detailEval.improvement_suggestions}</p>
                </div>
              )}
            </div>
          </div>
        )}

        {coachTarget && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-lg p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-white">Assign Coaching to {coachTarget.employee?.name}</h2>
                <button onClick={() => setCoachTarget(null)} className="text-slate-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleCreateCoaching} className="space-y-3">
                <Input label="Session Title" value={coachTitle} onChange={(e) => setCoachTitle(e.target.value)} required />
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Improvement Areas</label>
                  <textarea
                    rows={2}
                    required
                    value={coachAreas}
                    onChange={(e) => setCoachAreas(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Coaching Goals</label>
                  <textarea
                    rows={2}
                    required
                    value={coachGoals}
                    onChange={(e) => setCoachGoals(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200"
                  />
                </div>
                <Input label="Due Date" type="date" value={coachDue} onChange={(e) => setCoachDue(e.target.value)} required />
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setCoachTarget(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={coachSaving}>
                    {coachSaving ? "Assigning..." : "Assign Coaching"}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
