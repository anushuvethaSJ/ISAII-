"use client";

import React, { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ApiClient } from "@/lib/api";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ToastBanner } from "@/components/ui/ToastBanner";
import { UserCircle, KeyRound, AlertTriangle } from "lucide-react";

export default function ProfilePage() {
  const { user } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setToast(null);
    try {
      await ApiClient.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        new_password_confirmation: confirmPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setToast({
        type: "success",
        message: "Password updated successfully. Other device sessions have been revoked.",
      });
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Failed to update password." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ProtectedRoute>
      <div className="space-y-6 max-w-4xl">
        <div className="pb-3 border-b border-slate-800">
          <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <UserCircle className="w-5 h-5 text-brand-400" />
            <span>My Profile & Security</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            View your organization, branch assignment, and update your password.
          </p>
        </div>

        {user?.must_change_password && (
          <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Your account is using a temporary password. Please change your password below to secure your workstation.
            </span>
          </div>
        )}

        {toast && (
          <ToastBanner type={toast.type} message={toast.message} onClose={() => setToast(null)} />
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white">{user?.name}</h3>
                <p className="text-xs font-mono text-brand-400">{user?.employee_code || "—"}</p>
              </div>
              <Badge variant={(user?.role as any) || "neutral"}>{user?.role_label}</Badge>
            </div>

            <div className="text-xs space-y-2.5 text-slate-300">
              <p><span className="text-slate-400">Email:</span> {user?.email}</p>
              <p><span className="text-slate-400">Phone:</span> {user?.phone || "—"}</p>
              <p><span className="text-slate-400">Designation:</span> {user?.designation || "—"}</p>
              <p><span className="text-slate-400">Joining Date:</span> {user?.joining_date || "—"}</p>
              <p>
                <span className="text-slate-400">Organization:</span>{" "}
                {user?.organization?.organization_name || "Global"}
              </p>
              <p><span className="text-slate-400">Branch:</span> {user?.branch?.name || "Global"}</p>
            </div>
          </Card>

          <Card className="space-y-4">
            <div className="border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-brand-400" />
                <span>Update Password</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Minimum 8 chars with uppercase, lowercase, number, and symbol.
              </p>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-3">
              <Input
                label="Current Password"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
              <Input
                label="New Password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
              <Input
                label="Confirm New Password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
              <Button type="submit" variant="primary" size="md" className="w-full" isLoading={saving}>
                Update Password
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </ProtectedRoute>
  );
}
