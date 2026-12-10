"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ApiClient } from "@/lib/api";
import { Lead, TaskRecord, TaskType } from "@/types/auth";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ToastBanner } from "@/components/ui/ToastBanner";
import { CheckCircle2, Clock, Plus, Search, Loader2, BellRing, XCircle } from "lucide-react";

export default function TasksPage() {
  const { user } = useAuth();
  const isSupervisor = user?.role !== "employee";

  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [dueFilter, setDueFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    type: "follow_up" as TaskType,
    priority: "medium",
    due_at: "",
    lead_id: "",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    ApiClient.getLeads({ per_page: 50 })
      .then((res) => setLeads(res.data))
      .catch(() => {});
  }, []);

  const loadTasks = useCallback(async () => {
    try {
      setLoading(true);
      const res = await ApiClient.getTasks({
        search,
        due_filter: dueFilter,
        status: statusFilter,
        page,
        per_page: 12,
      });
      setTasks(res.data);
      setLastPage(res.last_page);
      setTotal(res.total);
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to load tasks." });
    } finally {
      setLoading(false);
    }
  }, [search, dueFilter, statusFilter, page]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await ApiClient.createTask({
        ...form,
        lead_id: form.lead_id ? Number(form.lead_id) : undefined,
      });
      setToast({ type: "success", message: "Task / follow-up scheduled." });
      setCreateOpen(false);
      await loadTasks();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to create task." });
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id: number, status: "completed" | "cancelled") => {
    try {
      await ApiClient.updateTaskStatus(id, status);
      setToast({ type: "success", message: `Task marked as ${status}.` });
      await loadTasks();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to update task." });
    }
  };

  const handleProcessReminders = async () => {
    try {
      const res = await ApiClient.processTaskReminders();
      setToast({
        type: "success",
        message: `Processed due reminders: ${res.reminders_dispatched} notification(s) dispatched.`,
      });
      await loadTasks();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to process reminders." });
    }
  };

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-800">
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
              <Clock className="w-5 h-5 text-brand-400" />
              <span>Follow-ups & Task Automation</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Scheduled callbacks, follow-ups, and automated reminders ({total} total).
            </p>
          </div>
          <div className="flex gap-2">
            {isSupervisor && (
              <Button variant="outline" size="sm" className="gap-1.5" onClick={handleProcessReminders}>
                <BellRing className="w-3.5 h-3.5" />
                <span>Dispatch Due Reminders</span>
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                setForm({
                  title: "",
                  description: "",
                  type: "follow_up",
                  priority: "medium",
                  due_at: "",
                  lead_id: "",
                });
                setCreateOpen(true);
              }}
            >
              <Plus className="w-4 h-4" />
              <span>New Task</span>
            </Button>
          </div>
        </div>

        {toast && <ToastBanner type={toast.type} message={toast.message} onClose={() => setToast(null)} />}

        <Card className="p-4 flex flex-col md:flex-row gap-3 items-center justify-between">
          <div className="flex flex-wrap gap-1.5">
            {[
              { key: "", label: "All" },
              { key: "today", label: "Today" },
              { key: "overdue", label: "Overdue" },
              { key: "upcoming", label: "Upcoming" },
            ].map((tab) => (
              <Button
                key={tab.label}
                variant={dueFilter === tab.key ? "primary" : "outline"}
                size="sm"
                onClick={() => {
                  setPage(1);
                  setDueFilter(tab.key);
                }}
              >
                {tab.label}
              </Button>
            ))}
          </div>

          <div className="flex gap-2.5 w-full md:w-auto">
            <div className="relative flex-1 md:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search tasks..."
                value={search}
                onChange={(e) => {
                  setPage(1);
                  setSearch(e.target.value);
                }}
                className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-100"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setPage(1);
                setStatusFilter(e.target.value);
              }}
              className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200"
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        </Card>

        <Card className="p-0 overflow-hidden">
          {loading ? (
            <div className="py-14 flex items-center justify-center gap-2 text-slate-400 text-xs">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading tasks...</span>
            </div>
          ) : tasks.length === 0 ? (
            <div className="py-14 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-300">No tasks found</p>
              <p className="text-xs text-slate-500">Schedule a follow-up or create a task.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-800/60 text-slate-400 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="p-3.5">Task</th>
                    <th className="p-3.5">Linked Lead</th>
                    <th className="p-3.5">Assignee</th>
                    <th className="p-3.5">Due At</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-slate-300">
                  {tasks.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-800/30">
                      <td className="p-3.5">
                        <p className="font-semibold text-white">{t.title}</p>
                        <p className="text-[11px] text-slate-400">
                          <span className="font-mono text-brand-400">{t.task_code}</span> • {t.type.replace("_", " ")} • {t.priority}
                        </p>
                      </td>
                      <td className="p-3.5">
                        {t.lead ? (
                          <Link href={`/dashboard/crm/leads/${t.lead.id}`} className="text-brand-400 hover:underline">
                            {t.lead.lead_code} • {t.lead.title}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="p-3.5">{t.assignee?.name || "—"}</td>
                      <td className="p-3.5">{new Date(t.due_at).toLocaleString()}</td>
                      <td className="p-3.5">
                        <Badge
                          variant={
                            t.status === "completed"
                              ? "success"
                              : t.status === "overdue" || t.status === "cancelled"
                                ? "danger"
                                : "warning"
                          }
                        >
                          {t.status}
                        </Badge>
                      </td>
                      <td className="p-3.5 text-right">
                        {t.status !== "completed" && t.status !== "cancelled" && (
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="p-1.5 text-emerald-400"
                              title="Mark Completed"
                              onClick={() => handleStatusChange(t.id, "completed")}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="p-1.5 text-rose-400"
                              title="Cancel Task"
                              onClick={() => handleStatusChange(t.id, "cancelled")}
                            >
                              <XCircle className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {lastPage > 1 && (
            <div className="p-3.5 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <span>Page {page} of {lastPage}</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <Button variant="outline" size="sm" disabled={page >= lastPage} onClick={() => setPage((p) => p + 1)}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>

        {createOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
            <Card className="w-full max-w-md space-y-4">
              <h3 className="text-base font-bold text-white">Create Follow-up / Task</h3>
              <form onSubmit={handleCreate} className="space-y-3">
                <Input
                  label="Task Title *"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  required
                />
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Linked Lead (Optional)
                  </label>
                  <select
                    value={form.lead_id}
                    onChange={(e) => setForm({ ...form, lead_id: e.target.value })}
                    className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-sm text-slate-100"
                  >
                    <option value="">None</option>
                    {leads.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.lead_code} • {l.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value as TaskType })}
                    className="px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-sm text-slate-100"
                  >
                    <option value="follow_up">Follow-up</option>
                    <option value="callback">Callback</option>
                    <option value="meeting">Meeting</option>
                    <option value="document_collection">Document Collection</option>
                    <option value="other">Other</option>
                  </select>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    className="px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-sm text-slate-100"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <Input
                  label="Due Date & Time *"
                  type="datetime-local"
                  value={form.due_at}
                  onChange={(e) => setForm({ ...form, due_at: e.target.value })}
                  required
                />
                <Input
                  label="Description"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                    Create Task
                  </Button>
                </div>
              </form>
            </Card>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
