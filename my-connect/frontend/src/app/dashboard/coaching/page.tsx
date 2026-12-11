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
import { useAuth } from "@/context/AuthContext";
import { GraduationCap, Plus, CheckCircle2, X } from "lucide-react";

interface CoachingItem {
  id: number;
  title: string;
  improvement_areas: string;
  coaching_goals: string;
  notes: string | null;
  employee_response: string | null;
  status: "scheduled" | "in_progress" | "completed" | "cancelled";
  due_at: string | null;
  acknowledged_at: string | null;
  completed_at: string | null;
  employee?: { id: number; name: string; employee_code?: string };
  assigned_by?: { id: number; name: string };
  evaluation?: { id: number; call_id: number; percentage: number } | null;
  task?: { id: number; status: string } | null;
}

interface EmployeeOption {
  id: number;
  name: string;
  employee_code?: string;
  role: string;
}

export default function CoachingPage() {
  const { user } = useAuth();
  const isManager = user?.role !== "employee";

  const [sessions, setSessions] = useState<CoachingItem[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [empId, setEmpId] = useState("");
  const [title, setTitle] = useState("");
  const [areas, setAreas] = useState("");
  const [goals, setGoals] = useState("");
  const [notes, setNotes] = useState("");
  const [dueAt, setDueAt] = useState(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);

  const [ackTarget, setAckTarget] = useState<CoachingItem | null>(null);
  const [empResponse, setEmpResponse] = useState("");

  const loadSessions = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = { page };
      if (statusFilter) params.status = statusFilter;
      const res = await ApiClient.getCoachingSessions(params);
      const paginator = res.data || res;
      setSessions(paginator.data || []);
      setLastPage(paginator.last_page || 1);
    } catch (err: unknown) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to load coaching sessions",
      });
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  useEffect(() => {
    if (isManager) {
      ApiClient.getEmployees({ per_page: 100 })
        .then((res) => {
          const list = res.data || [];
          setEmployees(list);
          if (list.length > 0) setEmpId(String(list[0].id));
        })
        .catch(() => {});
    }
  }, [isManager]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await ApiClient.createCoachingSession({
        employee_id: Number(empId),
        title,
        improvement_areas: areas,
        coaching_goals: goals,
        notes: notes || undefined,
        due_at: dueAt,
      });
      setToast({ type: "success", message: "Coaching session scheduled and synced to tasks." });
      setCreateOpen(false);
      setTitle("");
      setAreas("");
      setGoals("");
      setNotes("");
      loadSessions();
    } catch (err: unknown) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to create coaching session",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleManagerStatus = async (session: CoachingItem, nextStatus: string) => {
    try {
      await ApiClient.updateCoachingSession(session.id, { status: nextStatus });
      setToast({ type: "success", message: `Coaching #${session.id} marked as ${nextStatus}.` });
      loadSessions();
    } catch (err: unknown) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to update coaching status",
      });
    }
  };

  const handleEmployeeAck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ackTarget) return;
    setSaving(true);
    try {
      await ApiClient.updateCoachingSession(ackTarget.id, {
        employee_response: empResponse,
        acknowledge: true,
      });
      setToast({ type: "success", message: "Coaching feedback acknowledged." });
      setAckTarget(null);
      setEmpResponse("");
      loadSessions();
    } catch (err: unknown) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to submit acknowledgment",
      });
    } finally {
      setSaving(false);
    }
  };

  const statusBadge = (st: CoachingItem["status"]) => {
    if (st === "completed") return "success";
    if (st === "in_progress") return "neutral";
    if (st === "cancelled") return "danger";
    return "warning";
  };

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Agent Coaching</h1>
            <p className="text-sm text-slate-400 mt-1">
              Assign targeted coaching plans, track progress, and capture agent acknowledgment.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <select
              value={statusFilter}
              onChange={(e) => {
                setPage(1);
                setStatusFilter(e.target.value);
              }}
              className="px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200"
            >
              <option value="">All Statuses</option>
              <option value="scheduled">Scheduled</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
            {isManager && (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="w-4 h-4 mr-1.5" /> Assign Coaching
              </Button>
            )}
          </div>
        </div>

        <QualityNavTabs />
        {toast && <ToastBanner type={toast.type} message={toast.message} onClose={() => setToast(null)} />}

        {loading ? (
          <p className="text-sm text-slate-400 py-8 text-center">Loading coaching sessions...</p>
        ) : sessions.length === 0 ? (
          <Card>
            <div className="py-12 text-center">
              <GraduationCap className="w-8 h-8 text-slate-600 mx-auto mb-2" />
              <p className="text-sm text-slate-400">No coaching sessions found.</p>
            </div>
          </Card>
        ) : (
          <div className="space-y-4">
            {sessions.map((s) => (
              <Card key={s.id} className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base font-semibold text-white">{s.title}</h2>
                      <Badge variant={statusBadge(s.status)}>{s.status.replace("_", " ")}</Badge>
                      {s.acknowledged_at && <Badge variant="success">Acknowledged</Badge>}
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      Agent: {s.employee?.name || "—"} • Assigned by: {s.assigned_by?.name || "Manager"} • Due:{" "}
                      {s.due_at ? new Date(s.due_at).toLocaleDateString() : "N/A"}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {isManager ? (
                      <select
                        value={s.status}
                        onChange={(e) => handleManagerStatus(s, e.target.value)}
                        className="px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200"
                      >
                        <option value="scheduled">Scheduled</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    ) : (
                      !s.acknowledged_at && (
                        <Button
                          size="sm"
                          onClick={() => {
                            setAckTarget(s);
                            setEmpResponse(s.employee_response || "");
                          }}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Acknowledge & Respond
                        </Button>
                      )
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
                    <span className="font-semibold text-slate-300">Improvement Areas</span>
                    <p className="text-slate-400 mt-1">{s.improvement_areas}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
                    <span className="font-semibold text-slate-300">Coaching Goals</span>
                    <p className="text-slate-400 mt-1">{s.coaching_goals}</p>
                  </div>
                </div>

                {s.notes && (
                  <p className="text-xs text-slate-400">
                    <span className="font-semibold text-slate-300">Manager Notes:</span> {s.notes}
                  </p>
                )}
                {s.employee_response && (
                  <p className="text-xs text-emerald-300/90">
                    <span className="font-semibold">Employee Response:</span> {s.employee_response}
                  </p>
                )}
              </Card>
            ))}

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

        {createOpen && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-lg p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-white">Assign Coaching Session</h2>
                <button onClick={() => setCreateOpen(false)} className="text-slate-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleCreate} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Employee</label>
                  <select
                    value={empId}
                    onChange={(e) => setEmpId(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200"
                  >
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.employee_code || emp.role})
                      </option>
                    ))}
                  </select>
                </div>
                <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} required />
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Improvement Areas</label>
                  <textarea
                    rows={2}
                    required
                    value={areas}
                    onChange={(e) => setAreas(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Coaching Goals</label>
                  <textarea
                    rows={2}
                    required
                    value={goals}
                    onChange={(e) => setGoals(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200"
                  />
                </div>
                <Input label="Manager Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
                <Input label="Due Date" type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} required />
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Assign Session"}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}

        {ackTarget && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-md p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-white">Acknowledge Coaching</h2>
                <button onClick={() => setAckTarget(null)} className="text-slate-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleEmployeeAck} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Your Response / Action Plan</label>
                  <textarea
                    rows={3}
                    required
                    value={empResponse}
                    onChange={(e) => setEmpResponse(e.target.value)}
                    placeholder="Confirm understanding and next steps..."
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setAckTarget(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? "Submitting..." : "Acknowledge"}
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
