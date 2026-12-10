"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ApiClient } from "@/lib/api";
import { CrmOverview } from "@/types/auth";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Users, Contact2, Clock, CheckCircle2, ArrowRight, Loader2, AlertCircle } from "lucide-react";

const STATUS_ORDER = [
  { key: "new", label: "New", color: "bg-slate-500" },
  { key: "assigned", label: "Assigned", color: "bg-blue-500" },
  { key: "contacted", label: "Contacted", color: "bg-indigo-500" },
  { key: "interested", label: "Interested", color: "bg-emerald-500" },
  { key: "follow_up", label: "Follow-up", color: "bg-amber-500" },
  { key: "not_interested", label: "Not Interested", color: "bg-orange-500" },
  { key: "converted", label: "Converted", color: "bg-teal-500" },
  { key: "lost", label: "Lost", color: "bg-rose-500" },
];

export default function CrmOverviewPage() {
  const [overview, setOverview] = useState<CrmOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    ApiClient.getCrmOverview()
      .then(setOverview)
      .catch((err: any) => setError(err.message || "Failed to load CRM overview."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-800">
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">CRM & Lead Pipeline Overview</h2>
            <p className="text-xs text-slate-400 mt-1">
              Live customer records, lead pipeline stages, and follow-up tracking.
            </p>
          </div>
          <div className="flex gap-2">
            <Link href="/dashboard/crm/customers">
              <Button variant="outline" size="sm">Customers</Button>
            </Link>
            <Link href="/dashboard/crm/leads">
              <Button variant="primary" size="sm" className="gap-1.5">
                <span>Leads & Pipeline</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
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
          <div className="py-12 flex items-center justify-center gap-2 text-slate-400 text-xs">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading CRM metrics...</span>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card className="p-4 bg-slate-900/60">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-semibold uppercase">Customers</span>
                  <Users className="w-4 h-4 text-brand-400" />
                </div>
                <p className="text-2xl font-bold text-white">{overview?.total_customers ?? 0}</p>
                <p className="text-[11px] text-emerald-400 mt-1">{overview?.active_customers ?? 0} active</p>
              </Card>

              <Card className="p-4 bg-slate-900/60">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-semibold uppercase">Total Leads</span>
                  <Contact2 className="w-4 h-4 text-blue-400" />
                </div>
                <p className="text-2xl font-bold text-white">{overview?.total_leads ?? 0}</p>
                <p className="text-[11px] text-slate-400 mt-1">In your permitted scope</p>
              </Card>

              <Card className="p-4 bg-slate-900/60">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-semibold uppercase">Follow-ups</span>
                  <Clock className="w-4 h-4 text-amber-400" />
                </div>
                <p className="text-2xl font-bold text-amber-300">{overview?.follow_ups_due ?? 0}</p>
                <p className="text-[11px] text-slate-400 mt-1">Scheduled follow-up stage</p>
              </Card>

              <Card className="p-4 bg-slate-900/60">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-semibold uppercase">Converted</span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                </div>
                <p className="text-2xl font-bold text-emerald-400">
                  {overview?.status_breakdown?.converted ?? 0}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">Closed deals</p>
              </Card>
            </div>

            <Card className="space-y-4">
              <h3 className="text-sm font-bold text-white">Lead Pipeline Distribution</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {STATUS_ORDER.map((st) => {
                  const count = overview?.status_breakdown?.[st.key] ?? 0;
                  return (
                    <Link
                      key={st.key}
                      href={`/dashboard/crm/leads?status=${st.key}`}
                      className="p-3.5 rounded-xl bg-slate-800/40 hover:bg-slate-800/70 border border-slate-800 transition-colors"
                    >
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className={`w-2 h-2 rounded-full ${st.color}`} />
                        <span className="text-xs font-semibold text-slate-300">{st.label}</span>
                      </div>
                      <p className="text-xl font-black text-white">{count}</p>
                    </Link>
                  );
                })}
              </div>
            </Card>
          </>
        )}
      </div>
    </ProtectedRoute>
  );
}
