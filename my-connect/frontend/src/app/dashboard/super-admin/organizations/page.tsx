"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ApiClient } from "@/lib/api";
import { Organization } from "@/types/auth";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ToastBanner } from "@/components/ui/ToastBanner";
import { Building, Plus, Search, Eye, Edit, Power, Loader2 } from "lucide-react";

export default function OrganizationsPage() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingOrg, setEditingOrg] = useState<Organization | null>(null);
  const [formData, setFormData] = useState({
    organization_name: "",
    organization_code: "",
    email: "",
    phone: "",
    address: "",
    logo: "",
  });
  const [saving, setSaving] = useState(false);

  // Confirm status dialog
  const [confirmTarget, setConfirmTarget] = useState<Organization | null>(null);
  const [statusUpdating, setStatusUpdating] = useState(false);

  const loadOrganizations = useCallback(async () => {
    try {
      setLoading(true);
      const res = await ApiClient.getOrganizations({
        search,
        status: statusFilter,
        page,
        per_page: 10,
      });
      setOrganizations(res.data);
      setLastPage(res.last_page);
      setTotal(res.total);
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to load organizations." });
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page]);

  useEffect(() => {
    loadOrganizations();
  }, [loadOrganizations]);

  const openCreateModal = () => {
    setEditingOrg(null);
    setFormData({
      organization_name: "",
      organization_code: "",
      email: "",
      phone: "",
      address: "",
      logo: "",
    });
    setModalOpen(true);
  };

  const openEditModal = (org: Organization) => {
    setEditingOrg(org);
    setFormData({
      organization_name: org.organization_name,
      organization_code: org.organization_code,
      email: org.email || "",
      phone: org.phone || "",
      address: org.address || "",
      logo: org.logo || "",
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setToast(null);
    try {
      if (editingOrg) {
        await ApiClient.updateOrganization(editingOrg.id, formData);
        setToast({ type: "success", message: "Organization updated successfully." });
      } else {
        await ApiClient.createOrganization(formData);
        setToast({ type: "success", message: "Organization created successfully." });
      }
      setModalOpen(false);
      await loadOrganizations();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Operation failed." });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!confirmTarget) return;
    setStatusUpdating(true);
    const nextStatus = confirmTarget.status === "active" ? "inactive" : "active";
    try {
      await ApiClient.updateOrganizationStatus(confirmTarget.id, nextStatus);
      setToast({
        type: "success",
        message: `Organization ${confirmTarget.organization_name} is now ${nextStatus}.`,
      });
      setConfirmTarget(null);
      await loadOrganizations();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to update status." });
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
              <Building className="w-5 h-5 text-brand-400" />
              <span>Organization Management</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Create, configure, and govern enterprise organizations ({total} total).
            </p>
          </div>
          <Button variant="primary" size="sm" className="gap-1.5" onClick={openCreateModal}>
            <Plus className="w-4 h-4" />
            <span>Create Organization</span>
          </Button>
        </div>

        {toast && (
          <ToastBanner type={toast.type} message={toast.message} onClose={() => setToast(null)} />
        )}

        {/* Filters */}
        <Card className="p-4 flex flex-col sm:flex-row gap-3 items-center justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search name, code, or email..."
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-brand-500"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
            className="w-full sm:w-44 px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-brand-500"
          >
            <option value="">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
        </Card>

        {/* Table */}
        <Card className="p-0 overflow-hidden">
          {loading ? (
            <div className="py-14 flex items-center justify-center gap-2 text-slate-400 text-xs">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading organizations...</span>
            </div>
          ) : organizations.length === 0 ? (
            <div className="py-14 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-300">No organizations found</p>
              <p className="text-xs text-slate-500">Try adjusting your search or create a new organization.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-800/60 text-slate-400 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="p-3.5">Organization</th>
                    <th className="p-3.5">Code</th>
                    <th className="p-3.5">Contact</th>
                    <th className="p-3.5">Branches</th>
                    <th className="p-3.5">Employees</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-slate-300">
                  {organizations.map((org) => (
                    <tr key={org.id} className="hover:bg-slate-800/30">
                      <td className="p-3.5">
                        <p className="font-semibold text-white">{org.organization_name}</p>
                        <p className="text-[11px] text-slate-400 truncate max-w-xs">{org.address || "—"}</p>
                      </td>
                      <td className="p-3.5 font-mono text-brand-400">{org.organization_code}</td>
                      <td className="p-3.5">
                        <p>{org.email || "—"}</p>
                        <p className="text-[11px] text-slate-400">{org.phone || ""}</p>
                      </td>
                      <td className="p-3.5 font-semibold text-white">{org.branches_count ?? 0}</td>
                      <td className="p-3.5 font-semibold text-brand-400">{org.employees_count ?? 0}</td>
                      <td className="p-3.5">
                        <Badge variant={org.status === "active" ? "success" : "danger"}>{org.status}</Badge>
                      </td>
                      <td className="p-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link href={`/dashboard/super-admin/organizations/${org.id}`}>
                            <Button variant="ghost" size="sm" className="p-1.5" title="View Details">
                              <Eye className="w-3.5 h-3.5" />
                            </Button>
                          </Link>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="p-1.5"
                            title="Edit"
                            onClick={() => openEditModal(org)}
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className={`p-1.5 ${
                              org.status === "active" ? "text-rose-400 hover:text-rose-300" : "text-emerald-400"
                            }`}
                            title={org.status === "active" ? "Deactivate" : "Activate"}
                            onClick={() => setConfirmTarget(org)}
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

          {/* Pagination */}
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
            <Card className="w-full max-w-lg space-y-4">
              <h3 className="text-base font-bold text-white">
                {editingOrg ? "Edit Organization" : "Create New Organization"}
              </h3>
              <form onSubmit={handleSave} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Organization Name *"
                    value={formData.organization_name}
                    onChange={(e) => setFormData({ ...formData, organization_name: e.target.value })}
                    required
                  />
                  <Input
                    label="Organization Code *"
                    value={formData.organization_code}
                    onChange={(e) =>
                      setFormData({ ...formData, organization_code: e.target.value.toUpperCase() })
                    }
                    placeholder="ORG-MC-01"
                    required
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Email"
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  />
                  <Input
                    label="Phone"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  />
                </div>
                <Input
                  label="Address"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                />
                <Input
                  label="Logo URL (optional)"
                  value={formData.logo}
                  onChange={(e) => setFormData({ ...formData, logo: e.target.value })}
                />
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                    {editingOrg ? "Save Changes" : "Create Organization"}
                  </Button>
                </div>
              </form>
            </Card>
          </div>
        )}

        <ConfirmDialog
          open={!!confirmTarget}
          title={
            confirmTarget?.status === "active" ? "Deactivate Organization?" : "Activate Organization?"
          }
          description={
            confirmTarget?.status === "active"
              ? `Deactivating "${confirmTarget?.organization_name}" will block normal employee operations under it while preserving all historical records.`
              : `Activate "${confirmTarget?.organization_name}" to restore branch and employee access.`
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
