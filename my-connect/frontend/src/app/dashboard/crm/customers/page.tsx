"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ApiClient } from "@/lib/api";
import { Branch, Customer, Organization } from "@/types/auth";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ToastBanner } from "@/components/ui/ToastBanner";
import { Users, Plus, Search, Eye, Edit, Power, Loader2, AlertTriangle } from "lucide-react";

export default function CustomersPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === "super_admin";

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [duplicates, setDuplicates] = useState<Customer[]>([]);
  const [formData, setFormData] = useState({
    organization_id: "",
    branch_id: "",
    name: "",
    phone: "",
    alternate_phone: "",
    email: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
  });
  const [saving, setSaving] = useState(false);

  const [confirmTarget, setConfirmTarget] = useState<Customer | null>(null);
  const [statusUpdating, setStatusUpdating] = useState(false);

  useEffect(() => {
    if (isSuperAdmin) {
      Promise.all([
        ApiClient.getOrganizations({ per_page: 100 }),
        ApiClient.getBranches({ per_page: 100 }),
      ])
        .then(([orgRes, brRes]) => {
          setOrganizations(orgRes.data);
          setBranches(brRes.data);
        })
        .catch(() => {});
    }
  }, [isSuperAdmin]);

  const loadCustomers = useCallback(async () => {
    try {
      setLoading(true);
      const res = await ApiClient.getCustomers({ search, status: statusFilter, page, per_page: 10 });
      setCustomers(res.data);
      setLastPage(res.last_page);
      setTotal(res.total);
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to load customers." });
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const openCreateModal = () => {
    setEditingCustomer(null);
    setDuplicates([]);
    const defaultOrg = organizations[0]?.id ? String(organizations[0].id) : "";
    const defaultBr = branches.find((b) => String(b.organization_id) === defaultOrg)?.id;
    setFormData({
      organization_id: defaultOrg,
      branch_id: defaultBr ? String(defaultBr) : "",
      name: "",
      phone: "",
      alternate_phone: "",
      email: "",
      address: "",
      city: "",
      state: "",
      pincode: "",
    });
    setModalOpen(true);
  };

  const openEditModal = (c: Customer) => {
    setEditingCustomer(c);
    setDuplicates([]);
    setFormData({
      organization_id: String(c.organization_id),
      branch_id: String(c.branch_id),
      name: c.name,
      phone: c.phone,
      alternate_phone: c.alternate_phone || "",
      email: c.email || "",
      address: c.address || "",
      city: c.city || "",
      state: c.state || "",
      pincode: c.pincode || "",
    });
    setModalOpen(true);
  };

  const submitCustomer = async (forceCreate: boolean) => {
    setSaving(true);
    setToast(null);
    const payload: any = {
      ...formData,
      force_create: forceCreate,
      organization_id: formData.organization_id ? Number(formData.organization_id) : undefined,
      branch_id: formData.branch_id ? Number(formData.branch_id) : undefined,
    };

    try {
      if (editingCustomer) {
        await ApiClient.updateCustomer(editingCustomer.id, payload);
        setToast({ type: "success", message: "Customer updated successfully." });
      } else {
        await ApiClient.createCustomer(payload);
        setToast({ type: "success", message: "Customer created successfully." });
      }
      setModalOpen(false);
      setDuplicates([]);
      await loadCustomers();
    } catch (err: any) {
      if (err.code === "DUPLICATE_CUSTOMER" && Array.isArray(err.duplicates)) {
        setDuplicates(err.duplicates);
      } else {
        setToast({ type: "error", message: err.message || "Failed to save customer." });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!confirmTarget) return;
    setStatusUpdating(true);
    const nextStatus = confirmTarget.status === "active" ? "inactive" : "active";
    try {
      await ApiClient.updateCustomerStatus(confirmTarget.id, nextStatus);
      setToast({ type: "success", message: `Customer ${confirmTarget.name} is now ${nextStatus}.` });
      setConfirmTarget(null);
      await loadCustomers();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to update status." });
    } finally {
      setStatusUpdating(false);
    }
  };

  const modalBranches = branches.filter(
    (b) => !formData.organization_id || String(b.organization_id) === String(formData.organization_id)
  );

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-800">
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
              <Users className="w-5 h-5 text-brand-400" />
              <span>Customer Management</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Manage customer profiles with organization-level duplicate detection ({total} total).
            </p>
          </div>
          <Button variant="primary" size="sm" className="gap-1.5" onClick={openCreateModal}>
            <Plus className="w-4 h-4" />
            <span>Add Customer</span>
          </Button>
        </div>

        {toast && <ToastBanner type={toast.type} message={toast.message} onClose={() => setToast(null)} />}

        <Card className="p-4 flex flex-col sm:flex-row gap-3 items-center justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search name, phone, email, city..."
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
            className="w-full sm:w-44 px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </Card>

        <Card className="p-0 overflow-hidden">
          {loading ? (
            <div className="py-14 flex items-center justify-center gap-2 text-slate-400 text-xs">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading customers...</span>
            </div>
          ) : customers.length === 0 ? (
            <div className="py-14 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-300">No customers found</p>
              <p className="text-xs text-slate-500">Add a customer to start tracking leads.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-800/60 text-slate-400 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="p-3.5">Customer</th>
                    <th className="p-3.5">Phone / Email</th>
                    <th className="p-3.5">Location</th>
                    <th className="p-3.5">Leads</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-slate-300">
                  {customers.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-800/30">
                      <td className="p-3.5">
                        <p className="font-semibold text-white">{c.name}</p>
                        <p className="text-[11px] font-mono text-brand-400">{c.customer_code}</p>
                      </td>
                      <td className="p-3.5">
                        <p>{c.phone}</p>
                        <p className="text-[11px] text-slate-400">{c.email || "—"}</p>
                      </td>
                      <td className="p-3.5">
                        {c.city || "—"}
                        {c.state ? `, ${c.state}` : ""}
                      </td>
                      <td className="p-3.5 font-semibold text-white">{c.leads_count ?? 0}</td>
                      <td className="p-3.5">
                        <Badge variant={c.status === "active" ? "success" : "danger"}>{c.status}</Badge>
                      </td>
                      <td className="p-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link href={`/dashboard/crm/customers/${c.id}`}>
                            <Button variant="ghost" size="sm" className="p-1.5" title="View Profile">
                              <Eye className="w-3.5 h-3.5" />
                            </Button>
                          </Link>
                          <Button variant="ghost" size="sm" className="p-1.5" title="Edit" onClick={() => openEditModal(c)}>
                            <Edit className="w-3.5 h-3.5" />
                          </Button>
                          {user?.role !== "employee" && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className={`p-1.5 ${c.status === "active" ? "text-rose-400" : "text-emerald-400"}`}
                              onClick={() => setConfirmTarget(c)}
                            >
                              <Power className="w-3.5 h-3.5" />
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

        {/* Create/Edit Modal with Duplicate Warning */}
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
            <Card className="w-full max-w-xl space-y-4 max-h-[90vh] overflow-y-auto">
              <h3 className="text-base font-bold text-white">
                {editingCustomer ? "Edit Customer" : "Create Customer"}
              </h3>

              {duplicates.length > 0 && (
                <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs space-y-2">
                  <div className="flex items-center gap-2 font-semibold text-amber-300">
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                    <span>Potential Duplicate Customer(s) Detected</span>
                  </div>
                  <div className="space-y-1.5">
                    {duplicates.map((d) => (
                      <div key={d.id} className="p-2 bg-slate-900/70 rounded flex items-center justify-between">
                        <div>
                          <p className="text-white font-medium">{d.name} ({d.customer_code})</p>
                          <p className="text-slate-400">{d.phone} • {d.email || "No email"}</p>
                        </div>
                        <Link href={`/dashboard/crm/customers/${d.id}`} className="text-brand-400 hover:underline">
                          View
                        </Link>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <Button variant="outline" size="sm" onClick={() => setDuplicates([])}>
                      Edit Details
                    </Button>
                    <Button variant="danger" size="sm" onClick={() => submitCustomer(true)} isLoading={saving}>
                      Proceed & Create Anyway
                    </Button>
                  </div>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitCustomer(false);
                }}
                className="space-y-3"
              >
                {isSuperAdmin && !editingCustomer && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                        Organization *
                      </label>
                      <select
                        value={formData.organization_id}
                        onChange={(e) => setFormData({ ...formData, organization_id: e.target.value, branch_id: "" })}
                        required
                        className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-sm text-slate-100"
                      >
                        <option value="">Select Organization</option>
                        {organizations.map((org) => (
                          <option key={org.id} value={org.id}>
                            {org.organization_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                        Branch *
                      </label>
                      <select
                        value={formData.branch_id}
                        onChange={(e) => setFormData({ ...formData, branch_id: e.target.value })}
                        required
                        className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-sm text-slate-100"
                      >
                        <option value="">Select Branch</option>
                        {modalBranches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Customer Name *"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                  <Input
                    label="Primary Phone *"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    required
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Alternate Phone"
                    value={formData.alternate_phone}
                    onChange={(e) => setFormData({ ...formData, alternate_phone: e.target.value })}
                  />
                  <Input
                    label="Email"
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  />
                </div>
                <Input
                  label="Address"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Input
                    label="City"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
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
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                    {editingCustomer ? "Save Changes" : "Create Customer"}
                  </Button>
                </div>
              </form>
            </Card>
          </div>
        )}

        <ConfirmDialog
          open={!!confirmTarget}
          title={confirmTarget?.status === "active" ? "Deactivate Customer?" : "Activate Customer?"}
          description={`Confirm status change for customer ${confirmTarget?.name}. Historical leads and activities are preserved.`}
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
