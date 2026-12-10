"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ApiClient } from "@/lib/api";
import { Customer } from "@/types/auth";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ArrowLeft, Loader2, AlertCircle } from "lucide-react";

export default function CustomerProfilePage() {
  const params = useParams<{ id: string }>();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params.id) return;
    ApiClient.getCustomer(Number(params.id))
      .then(setCustomer)
      .catch((err: any) => setError(err.message || "Failed to load customer."))
      .finally(() => setLoading(false));
  }, [params.id]);

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <div className="pb-3 border-b border-slate-800">
          <Link href="/dashboard/crm/customers">
            <Button variant="outline" size="sm" className="gap-1.5">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Customers</span>
            </Button>
          </Link>
        </div>

        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-slate-400 text-xs">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading customer profile...</span>
          </div>
        ) : error || !customer ? (
          <Card className="p-6 text-center text-xs text-rose-300 flex items-center justify-center gap-2">
            <AlertCircle className="w-4 h-4" />
            <span>{error || "Customer not found."}</span>
          </Card>
        ) : (
          <>
            <Card className="p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-white">{customer.name}</h2>
                    <Badge variant={customer.status === "active" ? "success" : "danger"}>{customer.status}</Badge>
                  </div>
                  <p className="text-xs font-mono text-brand-400">{customer.customer_code}</p>
                </div>
                <div className="text-xs text-slate-400">
                  {customer.organization?.organization_name} • {customer.branch?.name}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <span className="text-slate-400 block">Primary Phone</span>
                  <span className="text-white font-medium">{customer.phone}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Alternate Phone</span>
                  <span className="text-slate-200">{customer.alternate_phone || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Email</span>
                  <span className="text-slate-200">{customer.email || "—"}</span>
                </div>
                <div className="sm:col-span-3">
                  <span className="text-slate-400 block">Address</span>
                  <span className="text-slate-200">
                    {customer.address || "—"} {customer.city ? `• ${customer.city}` : ""}{" "}
                    {customer.state ? `, ${customer.state}` : ""} {customer.pincode || ""}
                  </span>
                </div>
              </div>
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="space-y-3">
                <h3 className="text-sm font-bold text-white">Associated Leads ({customer.leads?.length ?? 0})</h3>
                {!customer.leads || customer.leads.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4">No leads linked to this customer.</p>
                ) : (
                  <div className="space-y-2.5">
                    {customer.leads.map((l) => (
                      <Link
                        key={l.id}
                        href={`/dashboard/crm/leads/${l.id}`}
                        className="block p-3 rounded-lg bg-slate-800/40 hover:bg-slate-800/70 border border-slate-800 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-white">{l.title}</span>
                          <Badge variant="neutral">{l.status}</Badge>
                        </div>
                        <p className="text-slate-400 mt-1">
                          {l.lead_code} • Assigned to: {l.assignee?.name || "Unassigned"}
                        </p>
                      </Link>
                    ))}
                  </div>
                )}
              </Card>

              <Card className="space-y-3">
                <h3 className="text-sm font-bold text-white">Interaction History</h3>
                {!customer.activities || customer.activities.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4">No recorded interactions yet.</p>
                ) : (
                  <div className="space-y-2.5 max-h-80 overflow-y-auto">
                    {customer.activities.map((act) => (
                      <div key={act.id} className="p-3 rounded-lg bg-slate-800/40 border border-slate-800 text-xs space-y-1">
                        <div className="flex justify-between text-[11px] text-slate-400">
                          <span className="font-semibold text-brand-400 uppercase">{act.activity_type}</span>
                          <span>{new Date(act.created_at).toLocaleString()}</span>
                        </div>
                        <p className="text-slate-200">{act.description}</p>
                        <p className="text-[11px] text-slate-500">By: {act.performer?.name || "System"}</p>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </>
        )}
      </div>
    </ProtectedRoute>
  );
}
