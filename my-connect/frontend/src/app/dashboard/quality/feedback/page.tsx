"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ToastBanner } from "@/components/ui/ToastBanner";
import { QualityNavTabs } from "@/components/quality/QualityNavTabs";
import { ApiClient } from "@/lib/api";
import { Award, MessageSquareWarning, X } from "lucide-react";

interface EvalScore {
  id: number;
  criterion_name: string;
  max_score: number;
  weight: number;
  assigned_score: number;
  remarks: string | null;
}

interface MyEvalItem {
  id: number;
  call_id: number;
  percentage: number;
  status: string;
  general_feedback: string | null;
  improvement_suggestions: string | null;
  evaluated_at: string;
  reviewer?: { id: number; name: string };
  scores?: EvalScore[];
  disputes?: Array<{ id: number; status: string; reason: string; resolution_comments: string | null }>;
}

export default function QualityFeedbackPage() {
  const [evaluations, setEvaluations] = useState<MyEvalItem[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [disputeTarget, setDisputeTarget] = useState<MyEvalItem | null>(null);
  const [disputeReason, setDisputeReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadMyEvaluations = useCallback(async () => {
    setLoading(true);
    try {
      const res = await ApiClient.getMyEvaluations(page);
      const paginator = res.data || res;
      setEvaluations(paginator.data || []);
      setLastPage(paginator.last_page || 1);
    } catch (err: unknown) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to load your quality feedback",
      });
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    loadMyEvaluations();
  }, [loadMyEvaluations]);

  const handleSubmitDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeTarget) return;
    setSubmitting(true);
    try {
      await ApiClient.submitDispute(disputeTarget.id, disputeReason);
      setToast({ type: "success", message: "Dispute submitted for reviewer investigation." });
      setDisputeTarget(null);
      setDisputeReason("");
      loadMyEvaluations();
    } catch (err: unknown) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to submit dispute",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">My Quality Feedback</h1>
          <p className="text-sm text-slate-400 mt-1">
            Review your call quality scores, criterion feedback, and raise a dispute if an evaluation needs re-check.
          </p>
        </div>

        <QualityNavTabs />
        {toast && <ToastBanner type={toast.type} message={toast.message} onClose={() => setToast(null)} />}

        {loading ? (
          <p className="text-sm text-slate-400 py-8 text-center">Loading your evaluations...</p>
        ) : evaluations.length === 0 ? (
          <Card>
            <div className="py-12 text-center">
              <Award className="w-8 h-8 text-slate-600 mx-auto mb-2" />
              <p className="text-sm text-slate-400">You have no completed quality evaluations yet.</p>
            </div>
          </Card>
        ) : (
          <div className="space-y-4">
            {evaluations.map((ev) => {
              const hasPendingDispute = ev.disputes?.some((d) => d.status === "pending");
              return (
                <Card key={ev.id} className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white">
                          Evaluation #{ev.id} (Call #{ev.call_id})
                        </span>
                        <Badge variant={ev.status === "passed" ? "success" : "danger"}>
                          {ev.percentage}% • {ev.status.toUpperCase()}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        Reviewed by {ev.reviewer?.name || "QA Reviewer"} on{" "}
                        {new Date(ev.evaluated_at).toLocaleString()}
                      </p>
                    </div>
                    {!hasPendingDispute && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setDisputeTarget(ev);
                          setDisputeReason("");
                        }}
                      >
                        <MessageSquareWarning className="w-3.5 h-3.5 mr-1.5" /> Raise Dispute
                      </Button>
                    )}
                  </div>

                  {ev.scores && ev.scores.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {ev.scores.map((s) => (
                        <div
                          key={s.id}
                          className="p-2.5 rounded-lg bg-slate-950/60 border border-slate-800 text-xs"
                        >
                          <div className="flex items-center justify-between font-medium text-slate-200">
                            <span>{s.criterion_name}</span>
                            <span className="text-white font-bold">
                              {s.assigned_score}/{s.max_score}
                            </span>
                          </div>
                          {s.remarks && <p className="text-[11px] text-slate-400 mt-1">{s.remarks}</p>}
                        </div>
                      ))}
                    </div>
                  )}

                  {(ev.general_feedback || ev.improvement_suggestions) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      {ev.general_feedback && (
                        <div className="p-3 rounded-lg bg-slate-950/50 border border-slate-800">
                          <span className="font-semibold text-slate-300">Reviewer Feedback:</span>
                          <p className="text-slate-400 mt-1">{ev.general_feedback}</p>
                        </div>
                      )}
                      {ev.improvement_suggestions && (
                        <div className="p-3 rounded-lg bg-slate-950/50 border border-slate-800">
                          <span className="font-semibold text-slate-300">Improvement Suggestions:</span>
                          <p className="text-slate-400 mt-1">{ev.improvement_suggestions}</p>
                        </div>
                      )}
                    </div>
                  )}

                  {ev.disputes && ev.disputes.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-slate-800">
                      <span className="text-xs font-semibold text-slate-300">Dispute History</span>
                      {ev.disputes.map((d) => (
                        <div
                          key={d.id}
                          className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs flex flex-col gap-1"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-slate-300">{d.reason}</span>
                            <Badge
                              variant={
                                d.status === "accepted" || d.status === "resolved"
                                  ? "success"
                                  : d.status === "rejected"
                                  ? "danger"
                                  : "warning"
                              }
                            >
                              {d.status}
                            </Badge>
                          </div>
                          {d.resolution_comments && (
                            <p className="text-[11px] text-slate-400">
                              Resolution: {d.resolution_comments}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              );
            })}

            {lastPage > 1 && (
              <div className="flex items-center justify-between text-xs">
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
          </div>
        )}

        {disputeTarget && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-md p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-white">Dispute Evaluation #{disputeTarget.id}</h2>
                <button onClick={() => setDisputeTarget(null)} className="text-slate-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleSubmitDispute} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">Reason for Dispute</label>
                  <textarea
                    rows={4}
                    required
                    minLength={10}
                    value={disputeReason}
                    onChange={(e) => setDisputeReason(e.target.value)}
                    placeholder="Explain which criterion score you believe should be reviewed..."
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setDisputeTarget(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={submitting}>
                    {submitting ? "Submitting..." : "Submit Dispute"}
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
