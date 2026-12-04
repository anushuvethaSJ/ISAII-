"use client";

import React from "react";
import { useAuth } from "@/context/AuthContext";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import {
  Users,
  PhoneCall,
  PhoneForwarded,
  Clock,
  Radio,
  Headphones,
  CheckCircle2
} from "lucide-react";

export default function TeamLeaderDashboard() {
  const { user } = useAuth();

  return (
    <ProtectedRoute allowedRoles={["team_leader", "branch_admin", "super_admin"]}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-bold text-white tracking-tight">Team Operations Center</h2>
              <Badge variant="team_leader">Team Leader</Badge>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Live supervision & telecaller queue management • {user?.branch?.name || "Mumbai HQ"}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-emerald-400 bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/20 flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              <span>Team Live Calling Active</span>
            </span>
          </div>
        </div>

        {/* Team Leader KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="p-4 bg-slate-900/60">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-semibold uppercase">Supervised Agents</span>
              <Users className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-2xl font-bold text-white">8</p>
            <p className="text-[11px] text-emerald-400 mt-1">6 on calls • 2 wrap-up</p>
          </Card>

          <Card className="p-4 bg-slate-900/60">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-semibold uppercase">Active Calls Now</span>
              <Headphones className="w-4 h-4 text-brand-400" />
            </div>
            <p className="text-2xl font-bold text-brand-400">6</p>
            <p className="text-[11px] text-slate-400 mt-1">Exotel telephony bridge</p>
          </Card>

          <Card className="p-4 bg-slate-900/60">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-semibold uppercase">Team Calls Today</span>
              <PhoneCall className="w-4 h-4 text-amber-400" />
            </div>
            <p className="text-2xl font-bold text-white">248</p>
            <p className="text-[11px] text-emerald-400 mt-1">178 Connected</p>
          </Card>

          <Card className="p-4 bg-slate-900/60">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-semibold uppercase">Pending In Queue</span>
              <Clock className="w-4 h-4 text-purple-400" />
            </div>
            <p className="text-2xl font-bold text-white">34</p>
            <p className="text-[11px] text-slate-400 mt-1">Auto-distribution ready</p>
          </Card>
        </div>

        {/* Team Scope Verification */}
        <Card className="space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            Role & Foundation Authorization Verified
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Authenticated as <span className="text-white font-medium">{user?.name}</span> ({user?.email}). Role authority: <code className="text-emerald-300 font-mono">team_leader</code>. Token possesses team-level permissions (<code className="text-emerald-300 font-mono">team:manage</code>, <code className="text-emerald-300 font-mono">calls:monitor-team</code>).
          </p>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
