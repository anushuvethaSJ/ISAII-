"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ApiClient } from "@/lib/api";
import { CallRecord, RecordingStatus } from "@/types/auth";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ToastBanner } from "@/components/ui/ToastBanner";
import {
  PhoneCall,
  Search,
  FileText,
  Loader2,
  PhoneIncoming,
  PhoneOutgoing,
  Play,
  RefreshCw,
} from "lucide-react";

const DISPOSITIONS = [
  { value: "", label: "Select Disposition" },
  { value: "interested", label: "Interested (Auto-updates Lead -> Interested)" },
  { value: "callback_scheduled", label: "Callback Scheduled (Auto-updates Lead -> Follow-up)" },
  { value: "follow_up_required", label: "Follow-up Required (Auto-updates Lead -> Follow-up)" },
  { value: "not_interested", label: "Not Interested (Auto-updates Lead -> Not Interested)" },
  { value: "converted", label: "Converted (Auto-updates Lead -> Converted)" },
  { value: "no_answer", label: "No Answer" },
  { value: "busy", label: "Busy" },
  { value: "wrong_number", label: "Wrong Number" },
  { value: "voicemail", label: "Voicemail" },
];

const REC_BADGE: Record<RecordingStatus, any> = {
  pending: "neutral",
  processing: "warning",
  available: "success",
  failed: "danger",
  not_available: "neutral",
};

export default function CallsPage() {
  const { user } = useAuth();
  const canPlayRecording = user?.role !== "employee";
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [directionFilter, setDirectionFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [notesTarget, setNotesTarget] = useState<CallRecord | null>(null);
  const [disposition, setDisposition] = useState("");
  const [notes, setNotes] = useState("");
  const [nextFollowUpAt, setNextFollowUpAt] = useState("");
  const [saving, setSaving] = useState(false);

  const [playingCallId, setPlayingCallId] = useState<number | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<number | null>(null);

  const loadCalls = useCallback(async () => {
    try {
      setLoading(true);
      const res = await ApiClient.getCalls({
        search,
        direction: directionFilter,
        status: statusFilter,
        page,
        per_page: 12,
      });
      setCalls(res.data);
      setLastPage(res.last_page);
      setTotal(res.total);
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to load call logs." });
    } finally {
      setLoading(false);
    }
  }, [search, directionFilter, statusFilter, page]);

  useEffect(() => {
    loadCalls();
  }, [loadCalls]);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const handlePlayRecording = async (call: CallRecord) => {
    setToast(null);
    try {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      const url = await ApiClient.fetchRecordingBlobUrl(call.id);
      setAudioUrl(url);
      setPlayingCallId(call.id);
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Unable to play recording." });
    }
  };

  const handleSyncRecording = async (call: CallRecord) => {
    setSyncingId(call.id);
    setToast(null);
    try {
      const updated = await ApiClient.syncCallRecording(call.id);
      setToast({
        type: "success",
        message: `Recording status for ${call.call_code}: ${updated.recording_status}.`,
      });
      await loadCalls();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to sync recording." });
    } finally {
      setSyncingId(null);
    }
  };

  const handleSaveNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notesTarget) return;
    setSaving(true);
    try {
      await ApiClient.updateCallNotes(notesTarget.id, {
        disposition: disposition || undefined,
        notes: notes || undefined,
        next_follow_up_at: nextFollowUpAt || undefined,
      });
      setToast({
        type: "success",
        message: `Call ${notesTarget.call_code} disposition saved & CRM lead updated.`,
      });
      setNotesTarget(null);
      await loadCalls();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to save call disposition." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-800">
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
              <PhoneCall className="w-5 h-5 text-brand-400" />
              <span>Call History, Recordings & Dispositions</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Centralized call records with secure private recording playback ({total} total).
            </p>
          </div>
        </div>

        {toast && <ToastBanner type={toast.type} message={toast.message} onClose={() => setToast(null)} />}

        {audioUrl && playingCallId && (
          <Card className="p-4 flex flex-col sm:flex-row items-center justify-between gap-3 border-emerald-500/30 bg-emerald-950/20">
            <span className="text-xs font-semibold text-emerald-300">
              Playing Secure Recording (Call #{playingCallId})
            </span>
            <audio controls autoPlay src={audioUrl} className="h-8 w-full sm:w-96" />
          </Card>
        )}

        <Card className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search call code or phone..."
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-100 placeholder-slate-500"
            />
          </div>

          <select
            value={directionFilter}
            onChange={(e) => {
              setPage(1);
              setDirectionFilter(e.target.value);
            }}
            className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200"
          >
            <option value="">All Directions</option>
            <option value="outbound">Outbound</option>
            <option value="inbound">Inbound</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
            className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-200"
          >
            <option value="">All Statuses</option>
            <option value="initiated">Initiated</option>
            <option value="ringing">Ringing</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
            <option value="missed">Missed</option>
            <option value="busy">Busy</option>
            <option value="failed">Failed</option>
          </select>
        </Card>

        <Card className="p-0 overflow-hidden">
          {loading ? (
            <div className="py-14 flex items-center justify-center gap-2 text-slate-400 text-xs">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading call logs...</span>
            </div>
          ) : calls.length === 0 ? (
            <div className="py-14 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-300">No calls recorded yet</p>
              <p className="text-xs text-slate-500">
                Use Click-to-Call on any assigned lead or connect provider webhooks.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-800/60 text-slate-400 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="p-3.5">Call</th>
                    <th className="p-3.5">Customer / Lead</th>
                    <th className="p-3.5">Status & Duration</th>
                    <th className="p-3.5">Recording</th>
                    <th className="p-3.5">Disposition</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-slate-300">
                  {calls.map((c) => {
                    const recStatus = (c.recording_status || "pending") as RecordingStatus;
                    return (
                      <tr key={c.id} className="hover:bg-slate-800/30">
                        <td className="p-3.5">
                          <div className="flex items-center gap-1.5 font-mono text-brand-400">
                            {c.direction === "inbound" ? (
                              <PhoneIncoming className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <PhoneOutgoing className="w-3.5 h-3.5 text-blue-400" />
                            )}
                            <span>{c.call_code}</span>
                          </div>
                          <p className="text-[11px] text-slate-400 capitalize">
                            {c.direction} • {c.provider} • {c.employee?.name || "Unassigned"}
                          </p>
                        </td>
                        <td className="p-3.5">
                          <p className="text-white font-medium">{c.customer?.name || c.customer_phone}</p>
                          {c.lead ? (
                            <Link
                              href={`/dashboard/crm/leads/${c.lead.id}`}
                              className="text-[11px] text-brand-400 hover:underline"
                            >
                              {c.lead.lead_code} • {c.lead.title}
                            </Link>
                          ) : (
                            <p className="text-[11px] text-slate-500">{c.customer_phone}</p>
                          )}
                        </td>
                        <td className="p-3.5 space-y-1">
                          <Badge
                            variant={
                              c.status === "completed"
                                ? "success"
                                : c.status === "missed" || c.status === "failed"
                                  ? "danger"
                                  : "neutral"
                            }
                          >
                            {c.status.replace("_", " ")}
                          </Badge>
                          <p className="text-[11px] text-slate-400">{c.duration_seconds}s</p>
                        </td>
                        <td className="p-3.5 space-y-1">
                          <Badge variant={REC_BADGE[recStatus]}>{recStatus.replace("_", " ")}</Badge>
                          {c.recording_size_bytes ? (
                            <p className="text-[10px] text-slate-400">
                              {Math.round(c.recording_size_bytes / 1024)} KB
                            </p>
                          ) : null}
                        </td>
                        <td className="p-3.5">
                          <p className="text-slate-200 capitalize">
                            {c.disposition ? c.disposition.replace(/_/g, " ") : "—"}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate max-w-[160px]">{c.notes || ""}</p>
                        </td>
                        <td className="p-3.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            {recStatus === "available" && canPlayRecording && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="p-1.5 text-emerald-400"
                                title="Play Recording"
                                onClick={() => handlePlayRecording(c)}
                              >
                                <Play className="w-3.5 h-3.5" />
                              </Button>
                            )}
                            {(recStatus === "pending" || recStatus === "processing" || recStatus === "failed") && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="p-1.5"
                                title="Sync Recording"
                                disabled={syncingId === c.id}
                                onClick={() => handleSyncRecording(c)}
                              >
                                <RefreshCw className={`w-3.5 h-3.5 ${syncingId === c.id ? "animate-spin" : ""}`} />
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              className="p-1.5"
                              title="Log Disposition & Notes"
                              onClick={() => {
                                setNotesTarget(c);
                                setDisposition(c.disposition || "");
                                setNotes(c.notes || "");
                                setNextFollowUpAt("");
                              }}
                            >
                              <FileText className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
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

        {notesTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
            <Card className="w-full max-w-md space-y-4">
              <h3 className="text-base font-bold text-white">Call Disposition ({notesTarget.call_code})</h3>
              <form onSubmit={handleSaveNotes} className="space-y-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Disposition
                  </label>
                  <select
                    value={disposition}
                    onChange={(e) => setDisposition(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-100"
                  >
                    {DISPOSITIONS.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
                <Input
                  label="Notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Summary of the conversation..."
                />
                <Input
                  label="Next Follow-up Date/Time (Optional)"
                  type="datetime-local"
                  value={nextFollowUpAt}
                  onChange={(e) => setNextFollowUpAt(e.target.value)}
                />
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setNotesTarget(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                    Save Disposition
                  </Button>
                </div>
              </form>
            </Card>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
