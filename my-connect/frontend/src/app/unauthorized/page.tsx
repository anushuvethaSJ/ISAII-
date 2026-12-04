"use client";

import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ShieldAlert, ArrowLeft, LogOut } from "lucide-react";

export default function UnauthorizedPage() {
  const { user, logout } = useAuth();
  const router = useRouter();

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <Card variant="glass" className="max-w-md w-full text-center space-y-5 border-rose-500/30">
        <div className="w-16 h-16 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto shadow-xl">
          <ShieldAlert className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <h1 className="text-xl font-bold text-white tracking-tight">Access Denied (403 Forbidden)</h1>
          <p className="text-xs text-slate-400 leading-relaxed">
            Your current enterprise role <span className="text-amber-400 font-semibold">{user?.role_label || "Guest"}</span> does not have authorization to view this module.
          </p>
        </div>

        <div className="p-3 bg-slate-900/60 rounded-lg border border-slate-800 text-left text-xs space-y-1.5">
          <p className="text-slate-400">Authenticated Identity: <span className="text-slate-200 font-medium">{user?.email}</span></p>
          <p className="text-slate-400">Role Authority: <span className="text-slate-200 font-medium">{user?.role}</span></p>
          {user?.branch && (
            <p className="text-slate-400">Assigned Branch: <span className="text-slate-200 font-medium">{user.branch.name}</span></p>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
          {user && (
            <Button
              variant="primary"
              className="flex-1 gap-2"
              onClick={() => router.push(user.dashboard_url)}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Return to My Dashboard</span>
            </Button>
          )}

          <Button
            variant="outline"
            className="flex-1 gap-2 text-slate-400 hover:text-white"
            onClick={() => logout()}
          >
            <LogOut className="w-4 h-4" />
            <span>Switch Account</span>
          </Button>
        </div>
      </Card>
    </div>
  );
}
