"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ToastBanner } from "@/components/ui/ToastBanner";
import { QualityNavTabs } from "@/components/quality/QualityNavTabs";
import { ApiClient } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { MessageSquareWarning, X } from "lucide-react";

interface DisputeItem {
  id: number;
  call_evaluation_id: number;
  reason: string;
  status: "pending" | "accepted" | "rejected" | "resolved";
  resolution_comments: string | null;
  resolved_at: string | null;
  created_at: string;
  employee?: { id: number; name: string; employee_code?: string };
  evaluation?: { id: number; call_id: number; percentage: number; status: string };
  reviewer?: { id: number; name: string } | null;
}

export default function QualityDisputesPage() {
  const { user } = useAuth();
  const isManager = user?.role !== "employee";

  const [disputes, setDisputes] = useState<DisputeItem[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [activeDispute, setActiveDispute] = useState<DisputeItem | null>(null);
  const [resStatus, setResStatus] = useState<"accepted" | "rejected" | "resolved">("resolved");
  const [resComments, setResComments] = useState("");
  const [saving, setSaving] = useState(false);

  const loadDisputes = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = { page };
      if (statusFilter) params.status = statusFilter;
      const res = await ApiClient.getDisputes(params);
      const paginator = res.data || res;
      setDisputes(paginator.data || []);
      setLastPage(paginator.last_page || 1);
    } catch (err: unknown) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to load disputes",
      });
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    loadDisputes();
  }, [loadDisputes]);

  const handleResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDispute) return;
    setSaving(true);
    try {
      await ApiClient.resolveDispute(activeDispute.id, {
        status: resStatus,
        resolution_comments: resComments,
      });
      setToast({ type: "success", message: `Dispute #${activeDispute.id} updated to ${resStatus}.` });
      setActiveDispute(null);
      loadDisputes();
    } catch (err: unknown) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to resolve dispute",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Evaluation Disputes</h1>
            <p className="text-sm text-slate-400 mt-1">
              Track and resolve employee disputes on call quality evaluations.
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
            <option value="pending">Pending</option>
            <option value="accepted">Accepted</option>
            <option value="rejected">Rejected</option>
            <option value="resolved">Resolved</option>
          </select>
        </div>

        <QualityNavTabs />
        {toast && <ToastBanner type={toast.type} message={toast.message} onClose={() => setToast(null)} />}

        <Card>
          {loading ? (
            <p className="text-sm text-slate-400 py-8 text-center">Loading disputes...</p>
          ) : disputes.length === 0 ? (
            <div className="py-12 text-center">
              <MessageSquareWarning className="w-8 h-8 text-slate-600 mx-auto mb-2" />
              <p className="text-sm text-slate-400">No disputes found.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2.5 pr-3">ID</th>
                    <th className="py-2.5 pr-3">Employee</th>
                    <th className="py-2.5 pr-3">Evaluation</th>
                    <th className="py-2.5 pr-3">Reason</th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5 pr-3">Resolution</th>
                    {isManager && <th className="py-2.5 text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {disputes.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-900/40">
                      <td className="py-3 pr-3 font-mono text-slate-300">#{d.id}</td>
                      <td className="py-3 pr-3 font-medium text-white">{d.employee?.name || "—"}</td>
                      <td className="py-3 pr-3 text-slate-300">
                        Eval #{d.call_evaluation_id} ({d.evaluation?.percentage ?? "—"}%)
                      </td>
                      <td className="py-3 pr-3 text-slate-300 max-w-xs">{d.reason}</td>
                      <td className="py-3 pr-3">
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
                      </td>
                      <td className="py-3 pr-3 text-slate-400 max-w-xs">
                        {d.resolution_comments || "Awaiting review"}
                      </td>
                      {isManager && (
                        <td className="py-3 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setActiveDispute(d);
                              setResStatus(d.status === "pending" ? "resolved" : d.status);
                              setResComments(d.resolution_comments || "");
                            }}
                          >
                            Investigate
                          </Button>
                        </td>
                      )}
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

        {activeDispute && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-md p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-white">Resolve Dispute #{activeDispute.id}</h2>
                <button onClick={() => setActiveDispute(null)} className="text-slate-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300">
                <span className="font-semibold text-white">Employee Reason:</span> {activeDispute.reason}
              </div>
              <form onSubmit={handleResolve} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Decision Status</label>
                  <select
                    value={resStatus}
                    onChange={(e) => setResStatus(e.target.value as "accepted" | "rejected" | "resolved")}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200"
                  >
                    <option value="accepted">Accepted (Schedule Re-evaluation)</option>
                    <option value="resolved">Resolved</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Resolution Comments</label>
                  <textarea
                    rows={3}
                    required
                    minLength={5}
                    value={resComments}
                    onChange={(e) => setResComments(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200"
                    placeholder="Provide findings and resolution details..."
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setActiveDispute(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Save Decision"}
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
