"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ApiClient } from "@/lib/api";
import { Branch, EmployeeRecord, Organization } from "@/types/auth";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ToastBanner } from "@/components/ui/ToastBanner";
import { Building2, Plus, Search, Edit, Power, Eye, Loader2 } from "lucide-react";

export default function BranchesPage() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [orgEmployees, setOrgEmployees] = useState<EmployeeRecord[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [orgFilter, setOrgFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [viewingBranch, setViewingBranch] = useState<Branch | null>(null);
  const [formData, setFormData] = useState({
    organization_id: "",
    name: "",
    code: "",
    city: "",
    state: "",
    pincode: "",
    address: "",
    contact_phone: "",
    contact_email: "",
    branch_manager_id: "",
  });
  const [saving, setSaving] = useState(false);

  const [confirmTarget, setConfirmTarget] = useState<Branch | null>(null);
  const [statusUpdating, setStatusUpdating] = useState(false);

  const loadLookups = useCallback(async () => {
    try {
      const orgRes = await ApiClient.getOrganizations({ per_page: 100 });
      setOrganizations(orgRes.data);
    } catch {
      // ignore
    }
  }, []);

  const loadBranches = useCallback(async () => {
    try {
      setLoading(true);
      const res = await ApiClient.getBranches({
        search,
        organization_id: orgFilter,
        status: statusFilter,
        page,
        per_page: 10,
      });
      setBranches(res.data);
      setLastPage(res.last_page);
      setTotal(res.total);
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to load branches." });
    } finally {
      setLoading(false);
    }
  }, [search, orgFilter, statusFilter, page]);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    loadBranches();
  }, [loadBranches]);

  const loadManagersForOrg = async (orgId: string) => {
    if (!orgId) {
      setOrgEmployees([]);
      return;
    }
    try {
      const res = await ApiClient.getEmployees({ organization_id: orgId, status: "active", per_page: 100 });
      setOrgEmployees(res.data);
    } catch {
      setOrgEmployees([]);
    }
  };

  const openCreateModal = () => {
    setEditingBranch(null);
    const defaultOrgId = organizations[0]?.id ? String(organizations[0].id) : "";
    setFormData({
      organization_id: defaultOrgId,
      name: "",
      code: "",
      city: "",
      state: "",
      pincode: "",
      address: "",
      contact_phone: "",
      contact_email: "",
      branch_manager_id: "",
    });
    if (defaultOrgId) loadManagersForOrg(defaultOrgId);
    setModalOpen(true);
  };

  const openEditModal = (branch: Branch) => {
    setEditingBranch(branch);
    const oid = branch.organization_id ? String(branch.organization_id) : "";
    setFormData({
      organization_id: oid,
      name: branch.name,
      code: branch.code,
      city: branch.city,
      state: branch.state || "",
      pincode: branch.pincode || "",
      address: branch.address || "",
      contact_phone: branch.contact_phone || "",
      contact_email: branch.contact_email || "",
      branch_manager_id: branch.branch_manager_id ? String(branch.branch_manager_id) : "",
    });
    if (oid) loadManagersForOrg(oid);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setToast(null);
    const payload: any = {
      organization_id: Number(formData.organization_id),
      name: formData.name,
      code: formData.code,
      city: formData.city,
      state: formData.state || null,
      pincode: formData.pincode || null,
      address: formData.address || null,
      contact_phone: formData.contact_phone || null,
      contact_email: formData.contact_email || null,
      branch_manager_id: formData.branch_manager_id ? Number(formData.branch_manager_id) : null,
    };

    try {
      if (editingBranch) {
        await ApiClient.updateBranch(editingBranch.id, payload);
        setToast({ type: "success", message: "Branch updated successfully." });
      } else {
        await ApiClient.createBranch(payload);
        setToast({ type: "success", message: "Branch created successfully." });
      }
      setModalOpen(false);
      await loadBranches();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to save branch." });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!confirmTarget) return;
    setStatusUpdating(true);
    const nextStatus = confirmTarget.status === "active" ? "inactive" : "active";
    try {
      await ApiClient.updateBranchStatus(confirmTarget.id, nextStatus);
      setToast({ type: "success", message: `Branch ${confirmTarget.name} is now ${nextStatus}.` });
      setConfirmTarget(null);
      await loadBranches();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to update branch status." });
    } finally {
      setStatusUpdating(false);
    }
  };

  return (
    <ProtectedRoute allowedRoles={["super_admin"]}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-800">
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
              <Building2 className="w-5 h-5 text-brand-400" />
              <span>Branch Management</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Manage regional branches across all organizations ({total} total).
            </p>
          </div>
          <Button variant="primary" size="sm" className="gap-1.5" onClick={openCreateModal}>
            <Plus className="w-4 h-4" />
            <span>Create Branch</span>
          </Button>
        </div>

        {toast && (
          <ToastBanner type={toast.type} message={toast.message} onClose={() => setToast(null)} />
        )}

        <Card className="p-4 flex flex-col md:flex-row gap-3 items-center justify-between">
          <div className="relative w-full md:max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search branch name, code, city..."
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-brand-500"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto">
            <select
              value={orgFilter}
              onChange={(e) => {
                setPage(1);
                setOrgFilter(e.target.value);
              }}
              className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-brand-500"
            >
              <option value="">All Organizations</option>
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.organization_name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setPage(1);
                setStatusFilter(e.target.value);
              }}
              className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-brand-500"
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </Card>

        <Card className="p-0 overflow-hidden">
          {loading ? (
            <div className="py-14 flex items-center justify-center gap-2 text-slate-400 text-xs">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading branches...</span>
            </div>
          ) : branches.length === 0 ? (
            <div className="py-14 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-300">No branches found</p>
              <p className="text-xs text-slate-500">Create a branch under an active organization.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-800/60 text-slate-400 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="p-3.5">Branch</th>
                    <th className="p-3.5">Organization</th>
                    <th className="p-3.5">City / State</th>
                    <th className="p-3.5">Branch Manager</th>
                    <th className="p-3.5">Employees</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-slate-300">
                  {branches.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-800/30">
                      <td className="p-3.5">
                        <p className="font-semibold text-white">{b.name}</p>
                        <p className="text-[11px] font-mono text-brand-400">{b.code}</p>
                      </td>
                      <td className="p-3.5">
                        <p className="text-slate-200">{b.organization?.organization_name || "—"}</p>
                        <p className="text-[10px] font-mono text-slate-500">
                          {b.organization?.organization_code || ""}
                        </p>
                      </td>
                      <td className="p-3.5">
                        {b.city}
                        {b.state ? `, ${b.state}` : ""}
                      </td>
                      <td className="p-3.5">
                        {b.manager ? (
                          <div>
                            <p className="text-slate-200">{b.manager.name}</p>
                            <p className="text-[11px] text-slate-400">{b.manager.email}</p>
                          </div>
                        ) : (
                          <span className="text-slate-500">Unassigned</span>
                        )}
                      </td>
                      <td className="p-3.5 font-semibold text-white">{b.employees_count ?? 0}</td>
                      <td className="p-3.5">
                        <Badge variant={b.status === "active" ? "success" : "danger"}>
                          {b.status || "active"}
                        </Badge>
                      </td>
                      <td className="p-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="p-1.5"
                            title="View Details"
                            onClick={() => setViewingBranch(b)}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="p-1.5"
                            title="Edit"
                            onClick={() => openEditModal(b)}
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className={`p-1.5 ${
                              b.status === "active" ? "text-rose-400" : "text-emerald-400"
                            }`}
                            title={b.status === "active" ? "Deactivate" : "Activate"}
                            onClick={() => setConfirmTarget(b)}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </Button>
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
              <span>
                Page {page} of {lastPage}
              </span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= lastPage}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>

        {/* Create/Edit Modal */}
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
            <Card className="w-full max-w-xl space-y-4 max-h-[90vh] overflow-y-auto">
              <h3 className="text-base font-bold text-white">
                {editingBranch ? "Edit Branch" : "Create New Branch"}
              </h3>
              <form onSubmit={handleSave} className="space-y-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Organization *
                  </label>
                  <select
                    value={formData.organization_id}
                    onChange={(e) => {
                      setFormData({ ...formData, organization_id: e.target.value, branch_manager_id: "" });
                      loadManagersForOrg(e.target.value);
                    }}
                    required
                    className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-sm text-slate-100 focus:outline-none focus:border-brand-500"
                  >
                    <option value="">Select Organization</option>
                    {organizations.map((org) => (
                      <option key={org.id} value={org.id}>
                        {org.organization_name} ({org.organization_code})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Branch Name *"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                  <Input
                    label="Branch Code *"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                    placeholder="BR-MUM-01"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Input
                    label="City *"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    required
                  />
                  <Input
                    label="State"
                    value={formData.state}
                    onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                  />
                  <Input
                    label="Pincode"
                    value={formData.pincode}
                    onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Contact Email"
                    type="email"
                    value={formData.contact_email}
                    onChange={(e) => setFormData({ ...formData, contact_email: e.target.value })}
                  />
                  <Input
                    label="Contact Phone"
                    value={formData.contact_phone}
                    onChange={(e) => setFormData({ ...formData, contact_phone: e.target.value })}
                  />
                </div>

                <Input
                  label="Address"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                />

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Branch Manager (Same Organization)
                  </label>
                  <select
                    value={formData.branch_manager_id}
                    onChange={(e) => setFormData({ ...formData, branch_manager_id: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-sm text-slate-100 focus:outline-none focus:border-brand-500"
                  >
                    <option value="">Unassigned</option>
                    {orgEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.employee_code} • {emp.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                    {editingBranch ? "Save Changes" : "Create Branch"}
                  </Button>
                </div>
              </form>
            </Card>
          </div>
        )}

        {/* View Details Modal */}
        {viewingBranch && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
            <Card className="w-full max-w-md space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-base font-bold text-white">{viewingBranch.name}</h3>
                  <p className="text-xs font-mono text-brand-400">{viewingBranch.code}</p>
                </div>
                <Badge variant={viewingBranch.status === "active" ? "success" : "danger"}>
                  {viewingBranch.status || "active"}
                </Badge>
              </div>
              <div className="text-xs space-y-2 text-slate-300">
                <p>
                  <span className="text-slate-400">Organization:</span>{" "}
                  {viewingBranch.organization?.organization_name || "—"}
                </p>
                <p>
                  <span className="text-slate-400">Location:</span> {viewingBranch.city}
                  {viewingBranch.state ? `, ${viewingBranch.state}` : ""} {viewingBranch.pincode || ""}
                </p>
                <p>
                  <span className="text-slate-400">Address:</span> {viewingBranch.address || "—"}
                </p>
                <p>
                  <span className="text-slate-400">Email:</span> {viewingBranch.contact_email || "—"}
                </p>
                <p>
                  <span className="text-slate-400">Phone:</span> {viewingBranch.contact_phone || "—"}
                </p>
                <p>
                  <span className="text-slate-400">Employees:</span> {viewingBranch.employees_count ?? 0}
                </p>
              </div>
              <div className="flex justify-end pt-2">
                <Button variant="outline" size="sm" onClick={() => setViewingBranch(null)}>
                  Close
                </Button>
              </div>
            </Card>
          </div>
        )}

        <ConfirmDialog
          open={!!confirmTarget}
          title={confirmTarget?.status === "active" ? "Deactivate Branch?" : "Activate Branch?"}
          description={
            confirmTarget?.status === "active"
              ? `Deactivating "${confirmTarget?.name}" prevents new employee assignments while preserving all historical records.`
              : `Activate "${confirmTarget?.name}" to allow employee assignments.`
          }
          confirmLabel={confirmTarget?.status === "active" ? "Deactivate" : "Activate"}
          variant={confirmTarget?.status === "active" ? "danger" : "primary"}
          isLoading={statusUpdating}
          onConfirm={handleToggleStatus}
          onCancel={() => setConfirmTarget(null)}
        />
      </div>
    </ProtectedRoute>
  );
}
