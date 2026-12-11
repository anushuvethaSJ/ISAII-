"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ApiClient } from "@/lib/api";
import { AnalyticsNavTabs } from "@/components/analytics/AnalyticsNavTabs";
import { DateFilterState, DateRangeFilterBar } from "@/components/analytics/DateRangeFilterBar";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ToastBanner } from "@/components/ui/ToastBanner";
import { Loader2, Plus } from "lucide-react";

export default function TeamAnalyticsPage() {
  const [dateFilter, setDateFilter] = useState<DateFilterState>({ preset: "", start_date: "", end_date: "" });
  const [data, setData] = useState<{ teams: any[]; member_comparison: any[]; targets: any[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [targetModal, setTargetModal] = useState(false);
  const [targetForm, setTargetForm] = useState({
    employee_id: "",
    period_start: new Date().toISOString().slice(0, 10),
    period_end: new Date().toISOString().slice(0, 10),
    target_calls: "50",
    target_conversions: "5",
  });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await ApiClient.getTeamAnalytics(dateFilter);
      setData(res);
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to load team analytics." });
    } finally {
      setLoading(false);
    }
  }, [dateFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await ApiClient.createEmployeeTarget({
        employee_id: Number(targetForm.employee_id),
        period_start: targetForm.period_start,
        period_end: targetForm.period_end,
        target_calls: Number(targetForm.target_calls),
        target_conversions: Number(targetForm.target_conversions),
      });
      setToast({ type: "success", message: "Employee target saved." });
      setTargetModal(false);
      await load();
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to save target." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ProtectedRoute allowedRoles={["super_admin", "branch_admin", "team_leader"]}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">Team Leader Performance</h2>
            <p className="text-xs text-slate-400 mt-1">Team metrics, member comparison, and target vs achievement.</p>
          </div>
          <Button variant="primary" size="sm" className="gap-1.5" onClick={() => setTargetModal(true)}>
            <Plus className="w-4 h-4" />
            <span>Set Employee Target</span>
          </Button>
        </div>

        <AnalyticsNavTabs />
        <DateRangeFilterBar value={dateFilter} onChange={setDateFilter} />

        {toast && <ToastBanner type={toast.type} message={toast.message} onClose={() => setToast(null)} />}

        {loading ? (
          <div className="py-14 flex items-center justify-center gap-2 text-slate-400 text-xs">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading team performance...</span>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(data?.teams || []).length === 0 ? (
                <Card className="p-6 text-xs text-slate-400">No team leaders found in your scope.</Card>
              ) : (
                data!.teams.map((t) => (
                  <Card key={t.team_leader_id} className="space-y-3">
                    <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                      <div>
                        <h3 className="text-sm font-bold text-white">{t.team_leader_name}</h3>
                        <p className="text-[11px] text-slate-400">{t.team_leader_code} • {t.branch}</p>
                      </div>
                      <span className="text-xs text-emerald-400 font-semibold">
                        {t.active_team_members} / {t.total_team_members} active
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-3 text-xs">
                      <div><span className="text-slate-400 block">Team Calls</span><span className="font-bold text-white">{t.team_calls} ({t.team_connected_calls} conn)</span></div>
                      <div><span className="text-slate-400 block">Team Leads</span><span className="font-bold text-white">{t.team_leads} ({t.team_conversions} conv)</span></div>
                      <div><span className="text-slate-400 block">Conv / Task %</span><span className="font-bold text-brand-400">{t.team_conversion_percentage}% / {t.team_follow_up_completion_percentage}%</span></div>
                    </div>
                  </Card>
                ))
              )}
            </div>

            <Card className="space-y-3">
              <h3 className="text-sm font-bold text-white">Target vs Achievement</h3>
              {(data?.targets || []).length === 0 ? (
                <p className="text-xs text-slate-400">No targets configured yet. Click "Set Employee Target" to create one.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-800/60 text-slate-400 uppercase text-[10px]">
                      <tr>
                        <th className="p-3">Employee</th>
                        <th className="p-3">Period</th>
                        <th className="p-3">Calls (Actual / Target)</th>
                        <th className="p-3">Conversions (Actual / Target)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 text-slate-300">
                      {data!.targets.map((tgt) => (
                        <tr key={tgt.id}>
                          <td className="p-3 font-medium text-white">{tgt.employee_name} ({tgt.employee_code})</td>
                          <td className="p-3">{tgt.period_start} → {tgt.period_end}</td>
                          <td className="p-3">{tgt.actual_calls} / {tgt.target_calls} ({tgt.calls_achievement_pct}%)</td>
                          <td className="p-3">{tgt.actual_conversions} / {tgt.target_conversions} ({tgt.conversions_achievement_pct}%)</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )}

        {targetModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
            <Card className="w-full max-w-md space-y-4">
              <h3 className="text-base font-bold text-white">Set Employee Target</h3>
              <form onSubmit={handleSaveTarget} className="space-y-3">
                <select
                  value={targetForm.employee_id}
                  onChange={(e) => setTargetForm({ ...targetForm, employee_id: e.target.value })}
                  required
                  className="w-full px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-sm text-slate-100"
                >
                  <option value="">Select Team Member</option>
                  {(data?.member_comparison || []).map((m) => (
                    <option key={m.employee_id} value={m.employee_id}>
                      {m.name} ({m.employee_code})
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Period Start"
                    type="date"
                    value={targetForm.period_start}
                    onChange={(e) => setTargetForm({ ...targetForm, period_start: e.target.value })}
                    required
                  />
                  <Input
                    label="Period End"
                    type="date"
                    value={targetForm.period_end}
                    onChange={(e) => setTargetForm({ ...targetForm, period_end: e.target.value })}
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Target Calls"
                    type="number"
                    min={0}
                    value={targetForm.target_calls}
                    onChange={(e) => setTargetForm({ ...targetForm, target_calls: e.target.value })}
                    required
                  />
                  <Input
                    label="Target Conversions"
                    type="number"
                    min={0}
                    value={targetForm.target_conversions}
                    onChange={(e) => setTargetForm({ ...targetForm, target_conversions: e.target.value })}
                    required
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setTargetModal(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                    Save Target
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
