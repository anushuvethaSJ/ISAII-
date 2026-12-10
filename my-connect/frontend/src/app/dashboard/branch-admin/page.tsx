"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ApiClient } from "@/lib/api";
import { Branch } from "@/types/auth";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  Building2,
  Users,
  ShieldCheck,
  UserCheck,
  Loader2,
  AlertCircle,
  ArrowRight,
} from "lucide-react";

export default function BranchAdminDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<{
    branch: Branch | null;
    total_employees: number;
    active_employees: number;
    team_leaders_count: number;
    telecallers_count: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoading(true);
        const res = await ApiClient.getBranchAdminOverview();
        if (active) setData(res);
      } catch (err: any) {
        if (active) setError(err.message || "Failed to load branch overview.");
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  const branch = data?.branch || user?.branch;

  return (
    <ProtectedRoute allowedRoles={["branch_admin", "super_admin"]}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-bold text-white tracking-tight">Branch Operations Dashboard</h2>
              <Badge variant="branch_admin">Branch Admin</Badge>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Overseeing {branch?.name || "Assigned Branch"} ({branch?.code || "—"})
            </p>
          </div>

          <Link href="/dashboard/branch-admin/employees">
            <Button variant="primary" size="sm" className="gap-1.5">
              <span>Manage Branch Employees</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </Link>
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
            <span>Loading branch telemetry...</span>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card className="p-4 bg-slate-900/60">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-semibold uppercase">Branch Employees</span>
                  <Users className="w-4 h-4 text-brand-400" />
                </div>
                <p className="text-2xl font-bold text-white">{data?.total_employees ?? 0}</p>
                <p className="text-[11px] text-emerald-400 mt-1">
                  {data?.active_employees ?? 0} active accounts
                </p>
              </Card>

              <Card className="p-4 bg-slate-900/60">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-semibold uppercase">Team Leaders</span>
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                </div>
                <p className="text-2xl font-bold text-white">{data?.team_leaders_count ?? 0}</p>
                <p className="text-[11px] text-slate-400 mt-1">Assigned to this branch</p>
              </Card>

              <Card className="p-4 bg-slate-900/60">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-semibold uppercase">Telecallers</span>
                  <UserCheck className="w-4 h-4 text-amber-400" />
                </div>
                <p className="text-2xl font-bold text-white">{data?.telecallers_count ?? 0}</p>
                <p className="text-[11px] text-slate-400 mt-1">Employee role</p>
              </Card>

              <Card className="p-4 bg-slate-900/60">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-semibold uppercase">Branch Status</span>
                  <Building2 className="w-4 h-4 text-blue-400" />
                </div>
                <p className="text-lg font-bold text-white capitalize">{branch?.status || "active"}</p>
                <p className="text-[11px] text-slate-400 mt-1">{branch?.city || "—"}</p>
              </Card>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card className="space-y-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-brand-400" />
                  Branch & Organization Context
                </h3>
                <div className="text-xs space-y-2 text-slate-300">
                  <p>
                    <span className="text-slate-400">Organization:</span>{" "}
                    {branch?.organization?.organization_name || user?.organization?.organization_name || "—"}
                  </p>
                  <p>
                    <span className="text-slate-400">Branch:</span> {branch?.name} ({branch?.code})
                  </p>
                  <p>
                    <span className="text-slate-400">Manager:</span>{" "}
                    {branch?.manager ? `${branch.manager.name} (${branch.manager.email})` : "Unassigned"}
                  </p>
                </div>
              </Card>

              <Card className="space-y-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  RBAC Isolation Enforced
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Your session is restricted on the backend to branch ID{" "}
                  <code className="text-brand-300 font-mono">{branch?.id || user?.branch?.id}</code>.
                  Cross-branch and cross-organization queries are blocked at the API layer.
                </p>
              </Card>
            </div>
          </>
        )}
      </div>
    </ProtectedRoute>
  );
}
