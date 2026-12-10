"use client";

import React, { useEffect, useState } from "react";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ApiClient } from "@/lib/api";
import { TelephonyProvider, TelephonySettings } from "@/types/auth";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ToastBanner } from "@/components/ui/ToastBanner";
import { Radio, Loader2, ShieldCheck, AlertTriangle } from "lucide-react";

export default function TelephonySettingsPage() {
  const [settings, setSettings] = useState<TelephonySettings | null>(null);
  const [provider, setProvider] = useState<TelephonyProvider>("exotel");
  const [incomingNumber, setIncomingNumber] = useState("");
  const [outgoingNumber, setOutgoingNumber] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  useEffect(() => {
    ApiClient.getTelephonySettings()
      .then((res) => {
        setSettings(res);
        setProvider(res.provider);
        setIncomingNumber(res.incoming_virtual_number || "");
        setOutgoingNumber(res.outgoing_virtual_number || "");
        setIsActive(res.is_active);
      })
      .catch((err: any) => setToast({ type: "error", message: err.message || "Failed to load telephony settings." }))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setToast(null);
    try {
      const updated = await ApiClient.updateTelephonySettings({
        provider,
        incoming_virtual_number: incomingNumber || undefined,
        outgoing_virtual_number: outgoingNumber || undefined,
        is_active: isActive,
      });
      setSettings(updated);
      setToast({ type: "success", message: "Centralized telephony settings updated." });
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to save settings." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ProtectedRoute allowedRoles={["super_admin"]}>
      <div className="space-y-6 max-w-3xl">
        <div className="pb-3 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
              <Radio className="w-5 h-5 text-brand-400" />
              <span>Centralized Cloud Telephony</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Single centralized provider account with 1 incoming virtual number and 1 outgoing virtual number.
            </p>
          </div>
          {settings && (
            <Badge variant={settings.is_configured ? "success" : "warning"}>
              {settings.is_configured ? "Provider Configured" : "Credentials Pending in .env"}
            </Badge>
          )}
        </div>

        {toast && <ToastBanner type={toast.type} message={toast.message} onClose={() => setToast(null)} />}

        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-slate-400 text-xs">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading telephony configuration...</span>
          </div>
        ) : (
          <>
            {!settings?.is_configured && (
              <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Provider API Credentials Not Set in Backend .env</p>
                  <p className="mt-0.5 text-amber-300/90">
                    Configure <code className="font-mono text-white">EXOTEL_API_KEY</code> /{" "}
                    <code className="font-mono text-white">EXOTEL_API_TOKEN</code> /{" "}
                    <code className="font-mono text-white">EXOTEL_ACCOUNT_SID</code> (or Plivo keys) and virtual numbers to enable live calling.
                  </p>
                </div>
              </div>
            )}

            <Card className="space-y-4">
              <form onSubmit={handleSave} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Centralized Telephony Provider
                  </label>
                  <select
                    value={provider}
                    onChange={(e) => setProvider(e.target.value as TelephonyProvider)}
                    className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-sm text-slate-100"
                  >
                    <option value="exotel">Exotel</option>
                    <option value="plivo">Plivo</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Incoming Virtual Number"
                    value={incomingNumber}
                    onChange={(e) => setIncomingNumber(e.target.value)}
                    placeholder="Enter incoming DID / virtual number"
                  />
                  <Input
                    label="Outgoing Virtual Number (Caller ID)"
                    value={outgoingNumber}
                    onChange={(e) => setOutgoingNumber(e.target.value)}
                    placeholder="Enter outgoing DID / virtual number"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-900"
                  />
                  <span>Enable centralized calling across all organizations & branches</span>
                </label>

                <div className="pt-2 flex justify-end">
                  <Button type="submit" variant="primary" size="md" isLoading={saving}>
                    Save Telephony Settings
                  </Button>
                </div>
              </form>
            </Card>

            <Card className="space-y-2 text-xs text-slate-400">
              <div className="flex items-center gap-2 text-slate-200 font-semibold">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Webhook Endpoint</span>
              </div>
              <p>
                Configure your provider status & incoming call webhook URL to:{" "}
                <code className="font-mono text-brand-400">/api/v1/telephony/webhooks/{provider}</code>
              </p>
            </Card>
          </>
        )}
      </div>
    </ProtectedRoute>
  );
}
