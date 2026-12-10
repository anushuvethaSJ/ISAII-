"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ApiClient } from "@/lib/api";
import { CallRecord, Lead, LeadStatus } from "@/types/auth";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ToastBanner } from "@/components/ui/ToastBanner";
import { ArrowLeft, Loader2, AlertCircle, MessageSquarePlus, PhoneCall } from "lucide-react";

const ALL_STATUSES: LeadStatus[] = [
  "new",
  "assigned",
  "contacted",
  "interested",
  "not_interested",
  "follow_up",
  "converted",
  "lost",
];

export default function LeadDetailPage() {
  const params = useParams<{ id: string }>();
  const [lead, setLead] = useState<Lead | null>(null);
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [calling, setCalling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [nextStatus, setNextStatus] = useState<LeadStatus>("contacted");
  const [activityDesc, setActivityDesc] = useState("");
  const [followUpAt, setFollowUpAt] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadLead = useCallback(async () => {
    if (!params.id) return;
    try {
      setLoading(true);
      const [data, callsRes] = await Promise.all([
        ApiClient.getLead(Number(params.id)),
        ApiClient.getCalls({ lead_id: Number(params.id), per_page: 10 }).catch(() => ({ data: [] as CallRecord[] })),
      ]);
      setLead(data);
      setCalls(callsRes.data || []);
      setNextStatus(data.status);
    } catch (err: any) {
      setError(err.message || "Failed to load lead details.");
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  const handleClickToCall = async () => {
    if (!lead) return;
    setCalling(true);
    setToast(null);
    try {
      const call = await ApiClient.initiateOutboundCall({ lead_id: lead.id });
      setToast({
        type: "success",
        message: `Call ${call.call_code} initiated to ${call.customer_phone} via ${call.provider}.`,
      });
      await loadLead();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Unable to initiate call." });
    } finally {
      setCalling(false);
    }
  };

  useEffect(() => {
    loadLead();
  }, [loadLead]);

  const handleStatusUpdate = async () => {
    if (!lead) return;
    setSubmitting(true);
    setToast(null);
    try {
      await ApiClient.updateLead(lead.id, { status: nextStatus });
      setToast({ type: "success", message: `Lead status updated to ${nextStatus.replace("_", " ")}.` });
      await loadLead();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Status transition failed." });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead) return;
    setSubmitting(true);
    setToast(null);
    try {
      await ApiClient.addLeadActivity(lead.id, {
        activity_type: followUpAt ? "follow_up_scheduled" : "interaction_recorded",
        description: activityDesc,
        next_follow_up_at: followUpAt || undefined,
      });
      setActivityDesc("");
      setFollowUpAt("");
      setToast({ type: "success", message: "Interaction recorded." });
      await loadLead();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to record interaction." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <div className="pb-3 border-b border-slate-800">
          <Link href="/dashboard/crm/leads">
            <Button variant="outline" size="sm" className="gap-1.5">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Leads</span>
            </Button>
          </Link>
        </div>

        {toast && <ToastBanner type={toast.type} message={toast.message} onClose={() => setToast(null)} />}

        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-slate-400 text-xs">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading lead details...</span>
          </div>
        ) : error || !lead ? (
          <Card className="p-6 text-center text-xs text-rose-300 flex items-center justify-center gap-2">
            <AlertCircle className="w-4 h-4" />
            <span>{error || "Lead not found."}</span>
          </Card>
        ) : (
          <>
            <Card className="p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-white">{lead.title}</h2>
                    <Badge variant="neutral">{lead.status.replace("_", " ")}</Badge>
                  </div>
                  <p className="text-xs font-mono text-brand-400">{lead.lead_code}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    className="gap-1.5 bg-emerald-600 hover:bg-emerald-700"
                    onClick={handleClickToCall}
                    isLoading={calling}
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    <span>Click to Call</span>
                  </Button>
                  <select
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as LeadStatus)}
                    className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200"
                  >
                    {ALL_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st.replace("_", " ")}
                      </option>
                    ))}
                  </select>
                  <Button variant="secondary" size="sm" onClick={handleStatusUpdate} isLoading={submitting}>
                    Update Status
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <span className="text-slate-400 block">Customer</span>
                  <Link href={`/dashboard/crm/customers/${lead.customer_id}`} className="text-brand-400 hover:underline font-medium">
                    {lead.customer?.name} ({lead.customer?.phone})
                  </Link>
                </div>
                <div>
                  <span className="text-slate-400 block">Assigned To</span>
                  <span className="text-white">{lead.assignee?.name || "Unassigned"}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Source / Priority</span>
                  <span className="text-slate-200 capitalize">
                    {lead.source.replace("_", " ")} • {lead.priority}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Product Interest</span>
                  <span className="text-slate-200">{lead.product_interest || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Branch</span>
                  <span className="text-slate-200">{lead.branch?.name || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Next Follow-up</span>
                  <span className="text-amber-300">
                    {lead.next_follow_up_at ? new Date(lead.next_follow_up_at).toLocaleString() : "Not scheduled"}
                  </span>
                </div>
                <div className="sm:col-span-3">
                  <span className="text-slate-400 block">Description</span>
                  <span className="text-slate-200">{lead.description || "—"}</span>
                </div>
              </div>
            </Card>

            {calls.length > 0 && (
              <Card className="space-y-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <PhoneCall className="w-4 h-4 text-emerald-400" />
                  <span>Recent Calls for This Lead</span>
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {calls.map((c) => (
                    <div key={c.id} className="p-3 rounded-lg bg-slate-800/40 border border-slate-800 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-brand-400">{c.call_code}</span>
                        <Badge variant="neutral">{c.direction} • {c.status}</Badge>
                      </div>
                      <p className="text-slate-300">
                        {c.customer_phone} • {c.duration_seconds}s • Provider: {c.provider}
                      </p>
                      {c.disposition && <p className="text-emerald-400">Disposition: {c.disposition}</p>}
                    </div>
                  ))}
                </div>
              </Card>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="space-y-4">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <MessageSquarePlus className="w-4 h-4 text-brand-400" />
                  <span>Record Interaction / Follow-up</span>
                </h3>
                <form onSubmit={handleAddInteraction} className="space-y-3">
                  <Input
                    label="Interaction Notes *"
                    value={activityDesc}
                    onChange={(e) => setActivityDesc(e.target.value)}
                    placeholder="Customer requested callback tomorrow..."
                    required
                  />
                  <Input
                    label="Next Follow-up Date/Time (Optional)"
                    type="datetime-local"
                    value={followUpAt}
                    onChange={(e) => setFollowUpAt(e.target.value)}
                  />
                  <Button type="submit" variant="primary" size="sm" isLoading={submitting}>
                    Save Interaction
                  </Button>
                </form>

                <div className="pt-3 border-t border-slate-800 space-y-2">
                  <h4 className="text-xs font-bold uppercase text-slate-400">Assignment & Transfer History</h4>
                  {!lead.assignments || lead.assignments.length === 0 ? (
                    <p className="text-xs text-slate-500">No assignments recorded.</p>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto">
                      {lead.assignments.map((a) => (
                        <div key={a.id} className="p-2.5 rounded bg-slate-800/40 border border-slate-800 text-xs">
                          <div className="flex justify-between">
                            <span className="font-semibold text-white capitalize">{a.type}</span>
                            <span className="text-[11px] text-slate-400">
                              {new Date(a.created_at).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-slate-300 mt-0.5">
                            {a.previous_assignee ? `${a.previous_assignee.name} → ` : ""}
                            {a.assignee?.name}
                          </p>
                          {a.reason && <p className="text-[11px] text-slate-400 mt-0.5">Reason: {a.reason}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </Card>

              <Card className="space-y-3">
                <h3 className="text-sm font-bold text-white">Lead Activity Timeline</h3>
                {!lead.activities || lead.activities.length === 0 ? (
                  <p className="text-xs text-slate-500">No activities recorded.</p>
                ) : (
                  <div className="space-y-2.5 max-h-[28rem] overflow-y-auto">
                    {lead.activities.map((act) => (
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
