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
import { PhoneCall, Volume2, VolumeX, ClipboardCheck, X, Search } from "lucide-react";

interface CallReviewItem {
  id: number;
  direction: string;
  status: string;
  duration_seconds: number | null;
  recording_status: string | null;
  created_at: string;
  evaluations_count: number;
  employee?: { id: number; name: string; employee_code?: string };
  customer?: { id: number; name: string; phone?: string };
  lead?: { id: number; title: string; status?: string };
}

interface CriterionItem {
  id: number;
  name: string;
  description?: string;
  max_score: number;
  weight: number;
}

interface ScorecardItem {
  id: number;
  name: string;
  version: number;
  passing_percentage: number;
  is_default: boolean;
  criteria: CriterionItem[];
}

export default function QualityReviewsPage() {
  const [calls, setCalls] = useState<CallReviewItem[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [evalFilter, setEvalFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [scorecards, setScorecards] = useState<ScorecardItem[]>([]);
  const [selectedCall, setSelectedCall] = useState<CallReviewItem | null>(null);
  const [selectedScorecardId, setSelectedScorecardId] = useState<number | null>(null);
  const [scoresInput, setScoresInput] = useState<Record<number, { score: string; remarks: string }>>({});
  const [generalFeedback, setGeneralFeedback] = useState("");
  const [improvementSuggestions, setImprovementSuggestions] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioUnavailable, setAudioUnavailable] = useState(false);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = { page };
      if (search.trim()) params.search = search.trim();
      if (evalFilter) params.evaluation_status = evalFilter;
      if (startDate) params.start_date = startDate;
      if (endDate) params.end_date = endDate;

      const res = await ApiClient.getQualityReviews(params);
      const paginator = res.data || res;
      setCalls(paginator.data || []);
      setLastPage(paginator.last_page || 1);
    } catch (err: unknown) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to load calls for review",
      });
    } finally {
      setLoading(false);
    }
  }, [page, search, evalFilter, startDate, endDate]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  useEffect(() => {
    ApiClient.getScorecards(true)
      .then((res) => {
        const list: ScorecardItem[] = res || [];
        setScorecards(list);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const initScorecardInputs = (card: ScorecardItem) => {
    const next: Record<number, { score: string; remarks: string }> = {};
    card.criteria.forEach((c) => {
      next[c.id] = { score: String(c.max_score), remarks: "" };
    });
    setScoresInput(next);
  };

  const openEvaluateModal = async (call: CallReviewItem) => {
    setSelectedCall(call);
    setGeneralFeedback("");
    setImprovementSuggestions("");
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
    setAudioUnavailable(false);

    const defaultCard = scorecards.find((s) => s.is_default) || scorecards[0];
    if (defaultCard) {
      setSelectedScorecardId(defaultCard.id);
      initScorecardInputs(defaultCard);
    }

    if (call.recording_status === "available") {
      setAudioLoading(true);
      try {
        const blobUrl = await ApiClient.fetchRecordingBlobUrl(call.id);
        setAudioUrl(blobUrl);
      } catch {
        setAudioUnavailable(true);
      } finally {
        setAudioLoading(false);
      }
    } else {
      setAudioUnavailable(true);
    }
  };

  const activeScorecard = scorecards.find((s) => s.id === selectedScorecardId) || null;

  const computePreview = () => {
    if (!activeScorecard || !activeScorecard.criteria.length) return { pct: 0, passed: false };
    let weightedScore = 0;
    let weightedMax = 0;
    activeScorecard.criteria.forEach((c) => {
      const val = Number(scoresInput[c.id]?.score ?? 0);
      const bounded = Math.min(c.max_score, Math.max(0, isNaN(val) ? 0 : val));
      weightedScore += bounded * c.weight;
      weightedMax += c.max_score * c.weight;
    });
    const pct = weightedMax > 0 ? Math.round((weightedScore / weightedMax) * 10000) / 100 : 0;
    return { pct, passed: pct >= activeScorecard.passing_percentage };
  };

  const handleSubmitEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCall || !activeScorecard) return;

    setSubmitting(true);
    try {
      await ApiClient.createEvaluation({
        call_id: selectedCall.id,
        scorecard_id: activeScorecard.id,
        is_re_evaluation: selectedCall.evaluations_count > 0,
        general_feedback: generalFeedback || undefined,
        improvement_suggestions: improvementSuggestions || undefined,
        scores: activeScorecard.criteria.map((c) => ({
          criterion_id: c.id,
          assigned_score: Number(scoresInput[c.id]?.score ?? 0),
          remarks: scoresInput[c.id]?.remarks || undefined,
        })),
      });
      setToast({ type: "success", message: "Call quality evaluation saved successfully." });
      setSelectedCall(null);
      loadReviews();
    } catch (err: unknown) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to save evaluation",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const preview = computePreview();

  return (
    <ProtectedRoute allowedRoles={["super_admin", "branch_admin", "team_leader"]}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Call Review Workspace</h1>
          <p className="text-sm text-slate-400 mt-1">
            Review eligible completed calls, listen to authorized recordings, and score against QA scorecards.
          </p>
        </div>

        <QualityNavTabs />

        {toast && <ToastBanner type={toast.type} message={toast.message} onClose={() => setToast(null)} />}

        <Card>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setPage(1);
                  setSearch(e.target.value);
                }}
                placeholder="Search employee name or code..."
                className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200"
              />
            </div>
            <select
              value={evalFilter}
              onChange={(e) => {
                setPage(1);
                setEvalFilter(e.target.value);
              }}
              className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200"
            >
              <option value="">All Evaluation Statuses</option>
              <option value="pending_review">Pending Review</option>
              <option value="evaluated">Evaluated</option>
            </select>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setPage(1);
                setStartDate(e.target.value);
              }}
              className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setPage(1);
                setEndDate(e.target.value);
              }}
              className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200"
            />
          </div>
        </Card>

        <Card>
          {loading ? (
            <p className="text-sm text-slate-400 py-8 text-center">Loading eligible calls...</p>
          ) : calls.length === 0 ? (
            <div className="py-12 text-center">
              <PhoneCall className="w-8 h-8 text-slate-600 mx-auto mb-2" />
              <p className="text-sm text-slate-400">No eligible completed calls found matching your filters.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2.5 pr-3">Call ID</th>
                    <th className="py-2.5 pr-3">Employee</th>
                    <th className="py-2.5 pr-3">Customer / Lead</th>
                    <th className="py-2.5 pr-3">Duration</th>
                    <th className="py-2.5 pr-3">Audio</th>
                    <th className="py-2.5 pr-3">QA Status</th>
                    <th className="py-2.5 pr-3">Date</th>
                    <th className="py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {calls.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-900/40">
                      <td className="py-3 pr-3 font-mono text-slate-300">#{c.id}</td>
                      <td className="py-3 pr-3">
                        <div className="font-medium text-white">{c.employee?.name || "Unknown"}</div>
                        <div className="text-slate-500">{c.employee?.employee_code || ""}</div>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="text-slate-200">{c.customer?.name || "N/A"}</div>
                        <div className="text-slate-500">{c.lead?.title || "No linked lead"}</div>
                      </td>
                      <td className="py-3 pr-3 text-slate-300">
                        {c.duration_seconds !== null ? `${c.duration_seconds}s` : "—"}
                      </td>
                      <td className="py-3 pr-3">
                        {c.recording_status === "available" ? (
                          <Badge variant="success">Available</Badge>
                        ) : (
                          <Badge variant="neutral">Metadata Only</Badge>
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        {c.evaluations_count > 0 ? (
                          <Badge variant="success">Evaluated ({c.evaluations_count})</Badge>
                        ) : (
                          <Badge variant="warning">Pending Review</Badge>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-slate-400">
                        {new Date(c.created_at).toLocaleDateString()}
                      </td>
                      <td className="py-3 text-right">
                        <Button size="sm" onClick={() => openEvaluateModal(c)}>
                          <ClipboardCheck className="w-3.5 h-3.5 mr-1.5" />
                          {c.evaluations_count > 0 ? "Re-evaluate" : "Evaluate"}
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
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= lastPage}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>

        {selectedCall && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 space-y-5">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-lg font-bold text-white">
                    {selectedCall.evaluations_count > 0 ? "Re-evaluate Call" : "Evaluate Call"} #{selectedCall.id}
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Agent: {selectedCall.employee?.name} • Customer: {selectedCall.customer?.name || "N/A"}
                  </p>
                </div>
                <button onClick={() => setSelectedCall(null)} className="text-slate-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-950 border border-slate-800">
                {audioLoading ? (
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Volume2 className="w-4 h-4 animate-pulse" /> Loading encrypted recording stream...
                  </div>
                ) : audioUrl ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium">
                      <Volume2 className="w-4 h-4" /> Authorized Recording Stream
                    </div>
                    <audio controls src={audioUrl} className="w-full h-9" />
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-xs text-amber-400">
                    <VolumeX className="w-4 h-4" />
                    Audio recording unavailable ({selectedCall.recording_status || "not recorded"}). Proceeding with metadata-based QA review.
                  </div>
                )}
              </div>

              <form onSubmit={handleSubmitEvaluation} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">Scorecard Template</label>
                    <select
                      value={selectedScorecardId ?? ""}
                      onChange={(e) => {
                        const id = Number(e.target.value);
                        setSelectedScorecardId(id);
                        const card = scorecards.find((s) => s.id === id);
                        if (card) initScorecardInputs(card);
                      }}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200"
                    >
                      {scorecards.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} (v{s.version} • Pass {s.passing_percentage}%)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between">
                    <span className="text-xs text-slate-400">Weighted Score Preview:</span>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-bold text-white">{preview.pct}%</span>
                      <Badge variant={preview.passed ? "success" : "danger"}>
                        {preview.passed ? "PASS" : "FAIL"}
                      </Badge>
                    </div>
                  </div>
                </div>

                {activeScorecard && (
                  <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                    {activeScorecard.criteria.map((c) => (
                      <div
                        key={c.id}
                        className="p-3 rounded-lg bg-slate-950/70 border border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center"
                      >
                        <div className="sm:col-span-5">
                          <div className="text-xs font-semibold text-white">{c.name}</div>
                          <div className="text-[11px] text-slate-500">
                            Max: {c.max_score} • Weight: {c.weight}%
                          </div>
                        </div>
                        <div className="sm:col-span-2">
                          <Input
                            type="number"
                            min={0}
                            max={c.max_score}
                            step="0.5"
                            value={scoresInput[c.id]?.score ?? "0"}
                            onChange={(e) =>
                              setScoresInput((prev) => ({
                                ...prev,
                                [c.id]: { ...prev[c.id], score: e.target.value },
                              }))
                            }
                            required
                          />
                        </div>
                        <div className="sm:col-span-5">
                          <Input
                            placeholder="Reviewer remarks (optional)"
                            value={scoresInput[c.id]?.remarks ?? ""}
                            onChange={(e) =>
                              setScoresInput((prev) => ({
                                ...prev,
                                [c.id]: { ...prev[c.id], remarks: e.target.value },
                              }))
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">General Feedback</label>
                    <textarea
                      rows={3}
                      value={generalFeedback}
                      onChange={(e) => setGeneralFeedback(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200"
                      placeholder="Overall observations..."
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">Improvement Suggestions</label>
                    <textarea
                      rows={3}
                      value={improvementSuggestions}
                      onChange={(e) => setImprovementSuggestions(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200"
                      placeholder="Specific coaching or script improvements..."
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <Button type="button" variant="outline" onClick={() => setSelectedCall(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={submitting || !activeScorecard}>
                    {submitting ? "Saving..." : "Submit Evaluation"}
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
