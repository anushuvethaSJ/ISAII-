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
import { Users, Plus, Search, Edit, Power, Eye, Loader2, KeyRound } from "lucide-react";

export default function SuperAdminEmployeesPage() {
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);

  const [search, setSearch] = useState("");
  const [orgFilter, setOrgFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [tempPasswordBanner, setTempPasswordBanner] = useState<{
    email: string;
    password: string;
  } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState<EmployeeRecord | null>(null);
  const [viewingEmp, setViewingEmp] = useState<EmployeeRecord | null>(null);
  const [formData, setFormData] = useState({
    employee_code: "",
    name: "",
    email: "",
    phone: "",
    organization_id: "",
    branch_id: "",
    designation: "",
    joining_date: new Date().toISOString().slice(0, 10),
    role: "employee",
  });
  const [saving, setSaving] = useState(false);

  const [confirmTarget, setConfirmTarget] = useState<EmployeeRecord | null>(null);
  const [statusUpdating, setStatusUpdating] = useState(false);

  useEffect(() => {
    Promise.all([
      ApiClient.getOrganizations({ per_page: 100 }),
      ApiClient.getBranches({ per_page: 100 }),
    ])
      .then(([orgRes, brRes]) => {
        setOrganizations(orgRes.data);
        setBranches(brRes.data);
      })
      .catch(() => {});
  }, []);

  const loadEmployees = useCallback(async () => {
    try {
      setLoading(true);
      const res = await ApiClient.getEmployees({
        search,
        organization_id: orgFilter,
        branch_id: branchFilter,
        role: roleFilter,
        page,
        per_page: 10,
      });
      setEmployees(res.data);
      setLastPage(res.last_page);
      setTotal(res.total);
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to load employees." });
    } finally {
      setLoading(false);
    }
  }, [search, orgFilter, branchFilter, roleFilter, page]);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  const filteredModalBranches = branches.filter(
    (b) => !formData.organization_id || String(b.organization_id) === String(formData.organization_id)
  );

  const openCreateModal = () => {
    setEditingEmp(null);
    const defaultOrg = organizations[0]?.id ? String(organizations[0].id) : "";
    const defaultBr = branches.find((b) => String(b.organization_id) === defaultOrg)?.id;
    setFormData({
      employee_code: "",
      name: "",
      email: "",
      phone: "",
      organization_id: defaultOrg,
      branch_id: defaultBr ? String(defaultBr) : "",
      designation: "Telecaller Executive",
      joining_date: new Date().toISOString().slice(0, 10),
      role: "employee",
    });
    setModalOpen(true);
  };

  const openEditModal = (emp: EmployeeRecord) => {
    setEditingEmp(emp);
    setFormData({
      employee_code: emp.employee_code || "",
      name: emp.name,
      email: emp.email,
      phone: emp.phone || "",
      organization_id: emp.organization_id ? String(emp.organization_id) : "",
      branch_id: emp.branch_id ? String(emp.branch_id) : "",
      designation: emp.designation || "",
      joining_date: emp.joining_date || new Date().toISOString().slice(0, 10),
      role: emp.role,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setToast(null);
    const payload = {
      ...formData,
      organization_id: formData.organization_id ? Number(formData.organization_id) : null,
      branch_id: formData.branch_id ? Number(formData.branch_id) : null,
    };

    try {
      if (editingEmp) {
        await ApiClient.updateEmployee(editingEmp.id, payload);
        setToast({ type: "success", message: "Employee updated successfully." });
      } else {
        const res = await ApiClient.createEmployee(payload);
        setToast({ type: "success", message: `Employee ${res.employee.name} created successfully.` });
        setTempPasswordBanner({
          email: res.employee.email,
          password: res.temporary_password,
        });
      }
      setModalOpen(false);
      await loadEmployees();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to save employee." });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!confirmTarget) return;
    setStatusUpdating(true);
    const nextStatus = confirmTarget.status === "active" ? "inactive" : "active";
    try {
      await ApiClient.updateEmployeeStatus(confirmTarget.id, nextStatus);
      setToast({ type: "success", message: `${confirmTarget.name} is now ${nextStatus}.` });
      setConfirmTarget(null);
      await loadEmployees();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to update employee status." });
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
              <Users className="w-5 h-5 text-brand-400" />
              <span>Employee Directory & Role Assignment</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Manage personnel across all organizations and branches ({total} total).
            </p>
          </div>
          <Button variant="primary" size="sm" className="gap-1.5" onClick={openCreateModal}>
            <Plus className="w-4 h-4" />
            <span>Add Employee</span>
          </Button>
        </div>

        {toast && (
          <ToastBanner type={toast.type} message={toast.message} onClose={() => setToast(null)} />
        )}

        {tempPasswordBanner && (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
              <div>
                <p className="font-semibold">Temporary Credentials Generated (First-Login Password Change Required)</p>
                <p className="mt-0.5 text-amber-300/90">
                  Email: <code className="font-mono text-white">{tempPasswordBanner.email}</code> • Temporary Password:{" "}
                  <code className="font-mono text-white bg-slate-900 px-1.5 py-0.5 rounded">
                    {tempPasswordBanner.password}
                  </code>
                </p>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={() => setTempPasswordBanner(null)}>
              Dismiss
            </Button>
          </div>
        )}

        <Card className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search name, ID, email..."
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-brand-500"
            />
          </div>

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
            value={branchFilter}
            onChange={(e) => {
              setPage(1);
              setBranchFilter(e.target.value);
            }}
            className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-brand-500"
          >
            <option value="">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>

          <select
            value={roleFilter}
            onChange={(e) => {
              setPage(1);
              setRoleFilter(e.target.value);
            }}
            className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-brand-500"
          >
            <option value="">All Roles</option>
            <option value="branch_admin">Branch Admin</option>
            <option value="team_leader">Team Leader</option>
            <option value="employee">Employee / Telecaller</option>
          </select>
        </Card>

        <Card className="p-0 overflow-hidden">
          {loading ? (
            <div className="py-14 flex items-center justify-center gap-2 text-slate-400 text-xs">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading employees...</span>
            </div>
          ) : employees.length === 0 ? (
            <div className="py-14 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-300">No employees found</p>
              <p className="text-xs text-slate-500">Adjust filters or add a new employee.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-800/60 text-slate-400 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="p-3.5">Employee</th>
                    <th className="p-3.5">Organization / Branch</th>
                    <th className="p-3.5">Role & Designation</th>
                    <th className="p-3.5">Joining Date</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-slate-300">
                  {employees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-slate-800/30">
                      <td className="p-3.5">
                        <p className="font-semibold text-white">{emp.name}</p>
                        <p className="text-[11px] text-slate-400">
                          <span className="font-mono text-brand-400">{emp.employee_code}</span> • {emp.email}
                        </p>
                      </td>
                      <td className="p-3.5">
                        <p className="text-slate-200">{emp.organization?.organization_name || "Global"}</p>
                        <p className="text-[11px] text-slate-400">{emp.branch?.name || "—"}</p>
                      </td>
                      <td className="p-3.5 space-y-1">
                        <Badge variant={emp.role as any}>{emp.role}</Badge>
                        <p className="text-[11px] text-slate-400">{emp.designation || "—"}</p>
                      </td>
                      <td className="p-3.5">{emp.joining_date || "—"}</td>
                      <td className="p-3.5">
                        <Badge variant={emp.status === "active" ? "success" : "danger"}>{emp.status}</Badge>
                      </td>
                      <td className="p-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button variant="ghost" size="sm" className="p-1.5" onClick={() => setViewingEmp(emp)}>
                            <Eye className="w-3.5 h-3.5" />
                          </Button>
                          {emp.role !== "super_admin" && (
                            <>
                              <Button variant="ghost" size="sm" className="p-1.5" onClick={() => openEditModal(emp)}>
                                <Edit className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className={`p-1.5 ${emp.status === "active" ? "text-rose-400" : "text-emerald-400"}`}
                                onClick={() => setConfirmTarget(emp)}
                              >
                                <Power className="w-3.5 h-3.5" />
                              </Button>
                            </>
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
              <span>
                Page {page} of {lastPage}
              </span>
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

        {/* Add/Edit Modal */}
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
            <Card className="w-full max-w-xl space-y-4 max-h-[90vh] overflow-y-auto">
              <h3 className="text-base font-bold text-white">
                {editingEmp ? "Edit Employee" : "Add New Employee"}
              </h3>
              <form onSubmit={handleSave} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Employee ID *"
                    value={formData.employee_code}
                    onChange={(e) => setFormData({ ...formData, employee_code: e.target.value.toUpperCase() })}
                    placeholder="EMP-TC-301"
                    required
                  />
                  <Input
                    label="Full Name *"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Email *"
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    required
                  />
                  <Input
                    label="Phone"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                      Organization *
                    </label>
                    <select
                      value={formData.organization_id}
                      onChange={(e) => setFormData({ ...formData, organization_id: e.target.value, branch_id: "" })}
                      required
                      className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-sm text-slate-100"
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
                      className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-sm text-slate-100"
                    >
                      <option value="">Select Branch</option>
                      {filteredModalBranches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.code})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                      Role *
                    </label>
                    <select
                      value={formData.role}
                      onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                      required
                      className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-sm text-slate-100"
                    >
                      <option value="employee">Employee / Telecaller</option>
                      <option value="team_leader">Team Leader</option>
                      <option value="branch_admin">Branch Admin</option>
                    </select>
                  </div>
                  <Input
                    label="Designation"
                    value={formData.designation}
                    onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                  />
                  <Input
                    label="Joining Date"
                    type="date"
                    value={formData.joining_date}
                    onChange={(e) => setFormData({ ...formData, joining_date: e.target.value })}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                    {editingEmp ? "Save Changes" : "Create Employee"}
                  </Button>
                </div>
              </form>
            </Card>
          </div>
        )}

        {/* Profile Modal */}
        {viewingEmp && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
            <Card className="w-full max-w-md space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-base font-bold text-white">{viewingEmp.name}</h3>
                  <p className="text-xs font-mono text-brand-400">{viewingEmp.employee_code}</p>
                </div>
                <Badge variant={viewingEmp.status === "active" ? "success" : "danger"}>{viewingEmp.status}</Badge>
              </div>
              <div className="text-xs space-y-2 text-slate-300">
                <p><span className="text-slate-400">Email:</span> {viewingEmp.email}</p>
                <p><span className="text-slate-400">Phone:</span> {viewingEmp.phone || "—"}</p>
                <p><span className="text-slate-400">Role:</span> {viewingEmp.role}</p>
                <p><span className="text-slate-400">Designation:</span> {viewingEmp.designation || "—"}</p>
                <p><span className="text-slate-400">Organization:</span> {viewingEmp.organization?.organization_name || "Global"}</p>
                <p><span className="text-slate-400">Branch:</span> {viewingEmp.branch?.name || "—"}</p>
                <p><span className="text-slate-400">Joining Date:</span> {viewingEmp.joining_date || "—"}</p>
              </div>
              <div className="flex justify-end pt-2">
                <Button variant="outline" size="sm" onClick={() => setViewingEmp(null)}>
                  Close
                </Button>
              </div>
            </Card>
          </div>
        )}

        <ConfirmDialog
          open={!!confirmTarget}
          title={confirmTarget?.status === "active" ? "Deactivate Employee?" : "Activate Employee?"}
          description={
            confirmTarget?.status === "active"
              ? `Deactivating "${confirmTarget?.name}" immediately revokes their active Sanctum tokens and blocks login.`
              : `Activate "${confirmTarget?.name}" to restore login access.`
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
