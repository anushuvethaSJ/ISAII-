"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ApiClient } from "@/lib/api";
import { Organization } from "@/types/auth";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  Building,
  Building2,
  Users,
  ShieldCheck,
  ArrowRight,
  Loader2,
  AlertCircle,
} from "lucide-react";

export default function SuperAdminDashboard() {
  const { user } = useAuth();
  const [overview, setOverview] = useState<{
    total_organizations: number;
    active_organizations: number;
    total_branches: number;
    active_branches: number;
    total_employees: number;
    active_employees: number;
  } | null>(null);
  const [recentOrgs, setRecentOrgs] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadData = async () => {
      try {
        setLoading(true);
        const [ov, orgs] = await Promise.all([
          ApiClient.getSuperAdminOverview(),
          ApiClient.getOrganizations({ per_page: 5 }),
        ]);
        if (!active) return;
        setOverview(ov);
        setRecentOrgs(orgs.data);
      } catch (err: any) {
        if (active) setError(err.message || "Failed to load dashboard overview.");
      } finally {
        if (active) setLoading(false);
      }
    };
    loadData();
    return () => {
      active = false;
    };
  }, []);

  return (
    <ProtectedRoute allowedRoles={["super_admin"]}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-bold text-white tracking-tight">
                Super Administrator Control Center
              </h2>
              <Badge variant="super_admin">Global Scope</Badge>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Centralized multi-organization, branch, and employee governance for MY CONNECT.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link href="/dashboard/super-admin/organizations">
              <Button variant="primary" size="sm">Organizations</Button>
            </Link>
            <Link href="/dashboard/super-admin/branches">
              <Button variant="outline" size="sm">Branches</Button>
            </Link>
            <Link href="/dashboard/super-admin/employees">
              <Button variant="outline" size="sm">Employees</Button>
            </Link>
          </div>
        </div>

        {error && (
          <div className="p-3.5 bg-rose-500/10 border border-rose-500/30 rounded-lg flex items-center gap-2 text-xs text-rose-300">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-12 text-slate-400 text-sm gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading live enterprise metrics...</span>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Card className="p-5 bg-slate-900/60">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider">Organizations</span>
                  <Building className="w-4 h-4 text-brand-400" />
                </div>
                <p className="text-3xl font-black text-white">{overview?.total_organizations ?? 0}</p>
                <p className="text-xs text-emerald-400 mt-1">
                  {overview?.active_organizations ?? 0} active
                </p>
              </Card>

              <Card className="p-5 bg-slate-900/60">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider">Total Branches</span>
                  <Building2 className="w-4 h-4 text-blue-400" />
                </div>
                <p className="text-3xl font-black text-white">{overview?.total_branches ?? 0}</p>
                <p className="text-xs text-emerald-400 mt-1">
                  {overview?.active_branches ?? 0} operational
                </p>
              </Card>

              <Card className="p-5 bg-slate-900/60">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider">Total Employees</span>
                  <Users className="w-4 h-4 text-purple-400" />
                </div>
                <p className="text-3xl font-black text-white">{overview?.total_employees ?? 0}</p>
                <p className="text-xs text-emerald-400 mt-1">
                  {overview?.active_employees ?? 0} active accounts
                </p>
              </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <Card className="lg:col-span-2 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                  <div>
                    <h3 className="text-sm font-bold text-white">Organizations Directory</h3>
                    <p className="text-xs text-slate-400">Live branch & employee counts per organization</p>
                  </div>
                  <Link
                    href="/dashboard/super-admin/organizations"
                    className="text-xs text-brand-400 hover:text-brand-300 flex items-center gap-1"
                  >
                    <span>Manage All</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                {recentOrgs.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">No organizations found.</p>
                ) : (
                  <div className="space-y-3">
                    {recentOrgs.map((org) => (
                      <Link
                        key={org.id}
                        href={`/dashboard/super-admin/organizations/${org.id}`}
                        className="block p-3.5 bg-slate-800/40 hover:bg-slate-800/70 rounded-xl border border-slate-800 transition-colors"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-sm text-white">
                                {org.organization_name}
                              </span>
                              <span className="text-[10px] font-mono bg-slate-800 text-brand-400 px-1.5 py-0.5 rounded">
                                {org.organization_code}
                              </span>
                            </div>
                            <p className="text-xs text-slate-400 mt-0.5">{org.email || "No email set"}</p>
                          </div>

                          <div className="flex items-center gap-5 text-xs">
                            <div className="text-right">
                              <span className="text-slate-400 block">Branches</span>
                              <span className="font-bold text-white">{org.branches_count ?? 0}</span>
                            </div>
                            <div className="text-right">
                              <span className="text-slate-400 block">Employees</span>
                              <span className="font-bold text-brand-400">{org.employees_count ?? 0}</span>
                            </div>
                            <Badge variant={org.status === "active" ? "success" : "danger"}>
                              {org.status}
                            </Badge>
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </Card>

              <Card className="space-y-4">
                <div className="pb-3 border-b border-slate-800">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    Active Security Session
                  </h3>
                  <p className="text-xs text-slate-400">Authenticated Super Admin telemetry</p>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div className="p-3 bg-slate-800/40 rounded-lg space-y-1">
                    <span className="text-slate-400 block text-[11px]">Identity</span>
                    <span className="text-white font-medium">
                      {user?.name} ({user?.email})
                    </span>
                  </div>
                  <div className="p-3 bg-slate-800/40 rounded-lg space-y-1">
                    <span className="text-slate-400 block text-[11px]">Token Guard</span>
                    <span className="text-emerald-400 font-mono text-[11px]">
                      Laravel Sanctum Bearer (Full Ability)
                    </span>
                  </div>
                  <div className="p-3 bg-slate-800/40 rounded-lg space-y-1">
                    <span className="text-slate-400 block text-[11px]">Last Login</span>
                    <span className="text-slate-300">
                      {user?.last_login_at ? new Date(user.last_login_at).toLocaleString() : "Active now"}
                    </span>
                  </div>
                </div>
              </Card>
            </div>
          </>
        )}
      </div>
    </ProtectedRoute>
  );
}
