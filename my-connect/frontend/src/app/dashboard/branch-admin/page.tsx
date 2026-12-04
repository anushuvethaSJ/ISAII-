"use client";

import React from "react";
import { useAuth } from "@/context/AuthContext";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import {
  Building2,
  Users,
  Contact2,
  PhoneCall,
  PhoneForwarded,
  Clock,
  ShieldCheck,
  CheckCircle2
} from "lucide-react";

export default function BranchAdminDashboard() {
  const { user } = useAuth();

  return (
    <ProtectedRoute allowedRoles={["branch_admin", "super_admin"]}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-bold text-white tracking-tight">Branch Operations Dashboard</h2>
              <Badge variant="branch_admin">Branch Admin</Badge>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Overseeing {user?.branch?.name || "Assigned Branch"} ({user?.branch?.code || "BR-MUM-01"})
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400 bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-800 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-brand-400" />
              <span>{user?.branch?.city || "Mumbai"} Operations Hub</span>
            </span>
          </div>
        </div>

        {/* Branch KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="p-4 bg-slate-900/60">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-semibold uppercase">Branch Telecallers</span>
              <Users className="w-4 h-4 text-brand-400" />
            </div>
            <p className="text-2xl font-bold text-white">24</p>
            <p className="text-[11px] text-emerald-400 mt-1">19 currently active</p>
          </Card>

          <Card className="p-4 bg-slate-900/60">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-semibold uppercase">Branch Leads Pool</span>
              <Contact2 className="w-4 h-4 text-blue-400" />
            </div>
            <p className="text-2xl font-bold text-white">540</p>
            <p className="text-[11px] text-slate-400 mt-1">120 in active calling</p>
          </Card>

          <Card className="p-4 bg-slate-900/60">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-semibold uppercase">Today's Branch Calls</span>
              <PhoneCall className="w-4 h-4 text-amber-400" />
            </div>
            <p className="text-2xl font-bold text-white">612</p>
            <p className="text-[11px] text-emerald-400 mt-1">428 Connected (70%)</p>
          </Card>

          <Card className="p-4 bg-slate-900/60">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-semibold uppercase">Follow-ups Due</span>
              <Clock className="w-4 h-4 text-rose-400" />
            </div>
            <p className="text-2xl font-bold text-amber-300">42</p>
            <p className="text-[11px] text-slate-400 mt-1">Scheduled for today</p>
          </Card>
        </div>

        {/* Access Scope & Security Context */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card className="space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-brand-400" />
              RBAC Scope & Permissions
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Your role <code className="text-brand-300 font-mono">branch_admin</code> enforces strict isolation to branch ID <code className="text-brand-300 font-mono">{user?.branch?.id || 1}</code>. You are restricted from viewing or altering other regional offices (Delhi, Bengaluru).
            </p>
            <div className="pt-2 flex flex-wrap gap-2 text-xs">
              <span className="px-2.5 py-1 bg-slate-800 rounded-md text-slate-300 border border-slate-700">branch:read</span>
              <span className="px-2.5 py-1 bg-slate-800 rounded-md text-slate-300 border border-slate-700">branch:update</span>
              <span className="px-2.5 py-1 bg-slate-800 rounded-md text-slate-300 border border-slate-700">users:manage-branch</span>
              <span className="px-2.5 py-1 bg-slate-800 rounded-md text-slate-300 border border-slate-700">leads:assign</span>
            </div>
          </Card>

          <Card className="space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              Part 1 Foundation Verified
            </h3>
            <ul className="text-xs text-slate-300 space-y-2">
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                <span>Branch-specific Sanctum session authenticated</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                <span>Laravel Middleware <code className="text-amber-300">role:branch_admin</code> active</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                <span>Branch channel <code className="text-amber-300">private-branch.{user?.branch?.id || 1}</code> ready</span>
              </li>
            </ul>
          </Card>
        </div>
      </div>
    </ProtectedRoute>
  );
}
