"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ApiClient } from "@/lib/api";
import { Organization } from "@/types/auth";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ArrowLeft, Building, Building2, Users, Loader2, AlertCircle } from "lucide-react";

export default function OrganizationDetailPage() {
  const params = useParams<{ id: string }>();
  const [org, setOrg] = useState<Organization | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const data = await ApiClient.getOrganization(Number(params.id));
        setOrg(data);
      } catch (err: any) {
        setError(err.message || "Failed to load organization details.");
      } finally {
        setLoading(false);
      }
    };
    if (params.id) load();
  }, [params.id]);

  return (
    <ProtectedRoute allowedRoles={["super_admin"]}>
      <div className="space-y-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <Link href="/dashboard/super-admin/organizations">
            <Button variant="outline" size="sm" className="gap-1.5">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Organizations</span>
            </Button>
          </Link>
        </div>

        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-slate-400 text-xs">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading organization profile...</span>
          </div>
        ) : error || !org ? (
          <Card className="p-6 text-center text-xs text-rose-300 flex items-center justify-center gap-2">
            <AlertCircle className="w-4 h-4" />
            <span>{error || "Organization not found."}</span>
          </Card>
        ) : (
          <>
            <Card className="p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-brand-600/20 border border-brand-500/30 flex items-center justify-center text-brand-400">
                    <Building className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-bold text-white">{org.organization_name}</h2>
                      <Badge variant={org.status === "active" ? "success" : "danger"}>{org.status}</Badge>
                    </div>
                    <p className="text-xs font-mono text-brand-400">{org.organization_code}</p>
                  </div>
                </div>

                <div className="flex gap-6 text-xs">
                  <div>
                    <span className="text-slate-400 block">Branches</span>
                    <span className="text-xl font-black text-white flex items-center gap-1">
                      <Building2 className="w-4 h-4 text-blue-400" />
                      {org.branches_count ?? 0}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Employees</span>
                    <span className="text-xl font-black text-brand-400 flex items-center gap-1">
                      <Users className="w-4 h-4 text-purple-400" />
                      {org.employees_count ?? 0}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-800 text-xs">
                <div>
                  <span className="text-slate-400 block">Email</span>
                  <span className="text-slate-200">{org.email || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Phone</span>
                  <span className="text-slate-200">{org.phone || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Registered On</span>
                  <span className="text-slate-200">{new Date(org.created_at).toLocaleDateString()}</span>
                </div>
                <div className="sm:col-span-3">
                  <span className="text-slate-400 block">Address</span>
                  <span className="text-slate-200">{org.address || "—"}</span>
                </div>
              </div>
            </Card>

            <Card className="space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <h3 className="text-sm font-bold text-white">Branches Under This Organization</h3>
                <Link href="/dashboard/super-admin/branches">
                  <Button variant="outline" size="sm">Manage Branches</Button>
                </Link>
              </div>

              {!org.branches || org.branches.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">No branches created yet.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {org.branches.map((b) => (
                    <div
                      key={b.id}
                      className="p-3.5 rounded-lg bg-slate-800/40 border border-slate-800 flex items-center justify-between text-xs"
                    >
                      <div>
                        <p className="font-semibold text-white">{b.name}</p>
                        <p className="text-slate-400">
                          {b.code} • {b.city}
                        </p>
                      </div>
                      <div className="text-right space-y-1">
                        <Badge variant={b.status === "active" ? "success" : "danger"}>
                          {b.status || "active"}
                        </Badge>
                        <p className="text-[11px] text-slate-400">{b.employees_count ?? 0} employees</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </>
        )}
      </div>
    </ProtectedRoute>
  );
}
