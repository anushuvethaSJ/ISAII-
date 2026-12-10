"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ApiClient } from "@/lib/api";
import { Customer, EmployeeRecord, Lead, LeadPriority, LeadSource, LeadStatus } from "@/types/auth";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ToastBanner } from "@/components/ui/ToastBanner";
import { Contact2, Plus, Search, Eye, UserPlus, ArrowLeftRight, Trash2, Loader2 } from "lucide-react";

const STATUS_BADGE: Record<LeadStatus, any> = {
  new: "neutral",
  assigned: "branch_admin",
  contacted: "employee",
  interested: "success",
  not_interested: "warning",
  follow_up: "warning",
  converted: "success",
  lost: "danger",
};

export default function LeadsPage() {
  const { user } = useAuth();
  const canAssign = user?.role !== "employee";
  const canDelete = user?.role === "super_admin" || user?.role === "branch_admin";

  const [leads, setLeads] = useState<Lead[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [viewMode, setViewMode] = useState<"table" | "pipeline">("table");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Bulk selection
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkAssignee, setBulkAssignee] = useState("");
  const [bulkModalOpen, setBulkModalOpen] = useState(false);

  // Create Lead modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    customer_id: "",
    title: "",
    source: "website" as LeadSource,
    product_interest: "",
    description: "",
    priority: "medium" as LeadPriority,
    assigned_to: "",
  });
  const [saving, setSaving] = useState(false);

  // Assign / Transfer modal
  const [actionLead, setActionLead] = useState<Lead | null>(null);
  const [actionType, setActionType] = useState<"assign" | "transfer">("assign");
  const [targetEmployeeId, setTargetEmployeeId] = useState("");
  const [actionReason, setActionReason] = useState("");

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<Lead | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    ApiClient.getCustomers({ status: "active", per_page: 100 })
      .then((res) => setCustomers(res.data))
      .catch(() => {});

    if (canAssign) {
      ApiClient.getEmployees({ status: "active", per_page: 100 })
        .then((res) => setEmployees(res.data.filter((e) => e.role !== "super_admin")))
        .catch(() => {});
    }
  }, [canAssign]);

  const loadLeads = useCallback(async () => {
    try {
      setLoading(true);
      const res = await ApiClient.getLeads({
        search,
        status: statusFilter,
        source: sourceFilter,
        priority: priorityFilter,
        page,
        per_page: viewMode === "pipeline" ? 50 : 10,
      });
      setLeads(res.data);
      setLastPage(res.last_page);
      setTotal(res.total);
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to load leads." });
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, sourceFilter, priorityFilter, page, viewMode]);

  useEffect(() => {
    loadLeads();
  }, [loadLeads]);

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setToast(null);
    try {
      await ApiClient.createLead({
        ...createForm,
        customer_id: Number(createForm.customer_id),
        assigned_to: createForm.assigned_to ? Number(createForm.assigned_to) : undefined,
      });
      setToast({ type: "success", message: "Lead created successfully." });
      setCreateOpen(false);
      await loadLeads();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to create lead." });
    } finally {
      setSaving(false);
    }
  };

  const handleAssignOrTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionLead) return;
    setSaving(true);
    setToast(null);
    try {
      if (actionType === "assign") {
        await ApiClient.assignLead(actionLead.id, Number(targetEmployeeId), actionReason || undefined);
        setToast({ type: "success", message: `Lead ${actionLead.lead_code} assigned.` });
      } else {
        await ApiClient.transferLead(actionLead.id, Number(targetEmployeeId), actionReason);
        setToast({ type: "success", message: `Lead ${actionLead.lead_code} transferred.` });
      }
      setActionLead(null);
      await loadLeads();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Action failed." });
    } finally {
      setSaving(false);
    }
  };

  const handleBulkAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0 || !bulkAssignee) return;
    setSaving(true);
    try {
      const res = await ApiClient.bulkAssignLeads(selectedIds, Number(bulkAssignee), "Bulk assignment from CRM");
      setToast({ type: "success", message: `${res.assigned_count} lead(s) assigned.` });
      setSelectedIds([]);
      setBulkModalOpen(false);
      await loadLeads();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Bulk assignment failed." });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await ApiClient.deleteLead(deleteTarget.id);
      setToast({ type: "success", message: `Lead ${deleteTarget.lead_code} deleted.` });
      setDeleteTarget(null);
      await loadLeads();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to delete lead." });
    } finally {
      setDeleting(false);
    }
  };

  const eligibleEmployeesForLead = (lead: Lead | null) => {
    if (!lead) return employees;
    return employees.filter(
      (e) => e.organization_id === lead.organization_id && e.branch_id === lead.branch_id
    );
  };

  const pipelineStages: LeadStatus[] = [
    "new",
    "assigned",
    "contacted",
    "interested",
    "follow_up",
    "converted",
    "lost",
  ];

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-800">
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
              <Contact2 className="w-5 h-5 text-brand-400" />
              <span>Lead Management & Pipeline</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Track, assign, transfer, and convert leads ({total} total).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant={viewMode === "table" ? "secondary" : "outline"}
              size="sm"
              onClick={() => setViewMode("table")}
            >
              Table View
            </Button>
            <Button
              variant={viewMode === "pipeline" ? "secondary" : "outline"}
              size="sm"
              onClick={() => setViewMode("pipeline")}
            >
              Pipeline View
            </Button>
            {canAssign && selectedIds.length > 0 && (
              <Button variant="outline" size="sm" onClick={() => setBulkModalOpen(true)}>
                Bulk Assign ({selectedIds.length})
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                setCreateForm({
                  customer_id: customers[0]?.id ? String(customers[0].id) : "",
                  title: "",
                  source: "website",
                  product_interest: "",
                  description: "",
                  priority: "medium",
                  assigned_to: "",
                });
                setCreateOpen(true);
              }}
            >
              <Plus className="w-4 h-4" />
              <span>Create Lead</span>
            </Button>
          </div>
        </div>

        {toast && <ToastBanner type={toast.type} message={toast.message} onClose={() => setToast(null)} />}

        <Card className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search title, code, customer..."
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-100 placeholder-slate-500"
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
            <option value="new">New</option>
            <option value="assigned">Assigned</option>
            <option value="contacted">Contacted</option>
            <option value="interested">Interested</option>
            <option value="not_interested">Not Interested</option>
            <option value="follow_up">Follow-up</option>
            <option value="converted">Converted</option>
            <option value="lost">Lost</option>
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => {
              setPage(1);
              setSourceFilter(e.target.value);
            }}
            className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200"
          >
            <option value="">All Sources</option>
            <option value="website">Website</option>
            <option value="social_media">Social Media</option>
            <option value="advertisement">Advertisement</option>
            <option value="referral">Referral</option>
            <option value="walk_in">Walk-in</option>
            <option value="manual_entry">Manual Entry</option>
            <option value="other">Other</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => {
              setPage(1);
              setPriorityFilter(e.target.value);
            }}
            className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200"
          >
            <option value="">All Priorities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>
        </Card>

        {loading ? (
          <div className="py-14 flex items-center justify-center gap-2 text-slate-400 text-xs">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading leads...</span>
          </div>
        ) : viewMode === "pipeline" ? (
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {pipelineStages.map((stage) => {
              const stageLeads = leads.filter((l) => l.status === stage);
              return (
                <Card key={stage} className="p-3.5 space-y-3 bg-slate-900/50">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="text-xs font-bold uppercase text-slate-200">
                      {stage.replace("_", " ")}
                    </span>
                    <Badge variant={STATUS_BADGE[stage]}>{stageLeads.length}</Badge>
                  </div>
                  <div className="space-y-2 max-h-96 overflow-y-auto">
                    {stageLeads.length === 0 ? (
                      <p className="text-[11px] text-slate-500 text-center py-4">Empty</p>
                    ) : (
                      stageLeads.map((l) => (
                        <Link
                          key={l.id}
                          href={`/dashboard/crm/leads/${l.id}`}
                          className="block p-2.5 rounded-lg bg-slate-800/50 hover:bg-slate-800 border border-slate-800 text-xs space-y-1"
                        >
                          <p className="font-semibold text-white truncate">{l.title}</p>
                          <p className="text-[11px] text-slate-400">{l.customer?.name}</p>
                          <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1">
                            <span className="font-mono text-brand-400">{l.lead_code}</span>
                            <span className="capitalize">{l.priority}</span>
                          </div>
                        </Link>
                      ))
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        ) : (
          <Card className="p-0 overflow-hidden">
            {leads.length === 0 ? (
              <div className="py-14 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-300">No leads found</p>
                <p className="text-xs text-slate-500">Create a lead or adjust filters.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-800/60 text-slate-400 uppercase tracking-wider text-[10px]">
                    <tr>
                      {canAssign && <th className="p-3.5 w-8"></th>}
                      <th className="p-3.5">Lead</th>
                      <th className="p-3.5">Customer</th>
                      <th className="p-3.5">Source & Priority</th>
                      <th className="p-3.5">Assigned To</th>
                      <th className="p-3.5">Status</th>
                      <th className="p-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-slate-300">
                    {leads.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-800/30">
                        {canAssign && (
                          <td className="p-3.5">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(l.id)}
                              onChange={(e) =>
                                setSelectedIds((prev) =>
                                  e.target.checked ? [...prev, l.id] : prev.filter((id) => id !== l.id)
                                )
                              }
                            />
                          </td>
                        )}
                        <td className="p-3.5">
                          <p className="font-semibold text-white">{l.title}</p>
                          <p className="text-[11px] font-mono text-brand-400">{l.lead_code}</p>
                        </td>
                        <td className="p-3.5">
                          <p className="text-slate-200">{l.customer?.name || "—"}</p>
                          <p className="text-[11px] text-slate-400">{l.customer?.phone || ""}</p>
                        </td>
                        <td className="p-3.5">
                          <p className="capitalize">{l.source.replace("_", " ")}</p>
                          <p className="text-[11px] text-amber-300 capitalize">{l.priority}</p>
                        </td>
                        <td className="p-3.5">
                          {l.assignee ? (
                            <div>
                              <p className="text-slate-200">{l.assignee.name}</p>
                              <p className="text-[10px] font-mono text-slate-400">{l.assignee.employee_code}</p>
                            </div>
                          ) : (
                            <span className="text-slate-500">Unassigned</span>
                          )}
                        </td>
                        <td className="p-3.5">
                          <Badge variant={STATUS_BADGE[l.status]}>{l.status.replace("_", " ")}</Badge>
                        </td>
                        <td className="p-3.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Link href={`/dashboard/crm/leads/${l.id}`}>
                              <Button variant="ghost" size="sm" className="p-1.5" title="View Details & History">
                                <Eye className="w-3.5 h-3.5" />
                              </Button>
                            </Link>
                            {canAssign && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="p-1.5"
                                  title="Assign"
                                  onClick={() => {
                                    setActionType("assign");
                                    setActionLead(l);
                                    setTargetEmployeeId(l.assigned_to ? String(l.assigned_to) : "");
                                    setActionReason("");
                                  }}
                                >
                                  <UserPlus className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="p-1.5"
                                  title="Transfer"
                                  onClick={() => {
                                    setActionType("transfer");
                                    setActionLead(l);
                                    setTargetEmployeeId("");
                                    setActionReason("");
                                  }}
                                >
                                  <ArrowLeftRight className="w-3.5 h-3.5" />
                                </Button>
                              </>
                            )}
                            {canDelete && l.status !== "converted" && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="p-1.5 text-rose-400"
                                title="Delete"
                                onClick={() => setDeleteTarget(l)}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            )}
                          </div>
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
        )}

        {/* Create Lead Modal */}
        {createOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
            <Card className="w-full max-w-lg space-y-4">
              <h3 className="text-base font-bold text-white">Create New Lead</h3>
              <form onSubmit={handleCreateLead} className="space-y-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Customer *
                  </label>
                  <select
                    value={createForm.customer_id}
                    onChange={(e) => setCreateForm({ ...createForm, customer_id: e.target.value })}
                    required
                    className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-sm text-slate-100"
                  >
                    <option value="">Select Customer</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.phone})
                      </option>
                    ))}
                  </select>
                </div>
                <Input
                  label="Lead Title *"
                  value={createForm.title}
                  onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                  placeholder="e.g. Enterprise Loan Inquiry"
                  required
                />
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                      Source *
                    </label>
                    <select
                      value={createForm.source}
                      onChange={(e) => setCreateForm({ ...createForm, source: e.target.value as LeadSource })}
                      className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-sm text-slate-100"
                    >
                      <option value="website">Website</option>
                      <option value="social_media">Social Media</option>
                      <option value="advertisement">Advertisement</option>
                      <option value="referral">Referral</option>
                      <option value="walk_in">Walk-in</option>
                      <option value="manual_entry">Manual Entry</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                      Priority *
                    </label>
                    <select
                      value={createForm.priority}
                      onChange={(e) => setCreateForm({ ...createForm, priority: e.target.value as LeadPriority })}
                      className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-sm text-slate-100"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                </div>
                <Input
                  label="Product / Service Interest"
                  value={createForm.product_interest}
                  onChange={(e) => setCreateForm({ ...createForm, product_interest: e.target.value })}
                />
                <Input
                  label="Description"
                  value={createForm.description}
                  onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                />
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                    Create Lead
                  </Button>
                </div>
              </form>
            </Card>
          </div>
        )}

        {/* Assign / Transfer Modal */}
        {actionLead && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
            <Card className="w-full max-w-md space-y-4">
              <h3 className="text-base font-bold text-white">
                {actionType === "assign" ? "Assign Lead" : "Transfer Lead"} ({actionLead.lead_code})
              </h3>
              <form onSubmit={handleAssignOrTransfer} className="space-y-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Target Employee (Same Branch) *
                  </label>
                  <select
                    value={targetEmployeeId}
                    onChange={(e) => setTargetEmployeeId(e.target.value)}
                    required
                    className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-sm text-slate-100"
                  >
                    <option value="">Select Employee</option>
                    {eligibleEmployeesForLead(actionLead).map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.employee_code} • {emp.role})
                      </option>
                    ))}
                  </select>
                </div>
                <Input
                  label={actionType === "transfer" ? "Transfer Reason *" : "Assignment Note"}
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  required={actionType === "transfer"}
                />
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setActionLead(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                    {actionType === "assign" ? "Assign Lead" : "Confirm Transfer"}
                  </Button>
                </div>
              </form>
            </Card>
          </div>
        )}

        {/* Bulk Assign Modal */}
        {bulkModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
            <Card className="w-full max-w-md space-y-4">
              <h3 className="text-base font-bold text-white">Bulk Assign {selectedIds.length} Lead(s)</h3>
              <form onSubmit={handleBulkAssign} className="space-y-3">
                <select
                  value={bulkAssignee}
                  onChange={(e) => setBulkAssignee(e.target.value)}
                  required
                  className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-sm text-slate-100"
                >
                  <option value="">Select Employee</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.branch?.code} • {emp.role})
                    </option>
                  ))}
                </select>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setBulkModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                    Assign Selected
                  </Button>
                </div>
              </form>
            </Card>
          </div>
        )}

        <ConfirmDialog
          open={!!deleteTarget}
          title="Delete Lead?"
          description={`Confirm deletion of lead ${deleteTarget?.lead_code} (${deleteTarget?.title}).`}
          confirmLabel="Delete"
          variant="danger"
          isLoading={deleting}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </ProtectedRoute>
  );
}
