"use client";

import React from "react";
import { useAuth } from "@/context/AuthContext";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  PhoneCall,
  PhoneForwarded,
  Clock,
  Target,
  CheckCircle2,
  Building2,
  Calendar,
  Sparkles
} from "lucide-react";

export default function EmployeeDashboard() {
  const { user } = useAuth();

  return (
    <ProtectedRoute allowedRoles={["employee", "team_leader", "branch_admin", "super_admin"]}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-bold text-white tracking-tight">Telecaller Calling Station</h2>
              <Badge variant="employee">Employee / Telecaller</Badge>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Personal dialing workstation • {user?.branch?.name || "Mumbai HQ"} • Employee ID: <span className="font-mono text-slate-300">{user?.employee_code || "EMP-TC-101"}</span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-amber-400 bg-amber-500/10 px-3 py-1.5 rounded-lg border border-amber-500/20 flex items-center gap-1.5 font-medium">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Shift Active (Calling Station Ready)</span>
            </span>
          </div>
        </div>

        {/* Telecaller Metrics */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="p-4 bg-slate-900/60">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-semibold uppercase">Daily Target</span>
              <Target className="w-4 h-4 text-brand-400" />
            </div>
            <p className="text-2xl font-bold text-white">42 / 60</p>
            <div className="w-full bg-slate-800 h-1.5 rounded-full mt-2 overflow-hidden">
              <div className="bg-brand-500 h-full rounded-full" style={{ width: "70%" }}></div>
            </div>
            <p className="text-[10px] text-slate-400 mt-1.5">70% target reached today</p>
          </Card>

          <Card className="p-4 bg-slate-900/60">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-semibold uppercase">Connected Calls</span>
              <PhoneForwarded className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-2xl font-bold text-emerald-400">30</p>
            <p className="text-[10px] text-emerald-400 mt-1">71.4% connection rate</p>
          </Card>

          <Card className="p-4 bg-slate-900/60">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-semibold uppercase">Leads in Queue</span>
              <PhoneCall className="w-4 h-4 text-blue-400" />
            </div>
            <p className="text-2xl font-bold text-white">18</p>
            <p className="text-[10px] text-slate-400 mt-1">Next up: High-priority inquiry</p>
          </Card>

          <Card className="p-4 bg-slate-900/60">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-semibold uppercase">Scheduled Follow-ups</span>
              <Clock className="w-4 h-4 text-purple-400" />
            </div>
            <p className="text-2xl font-bold text-amber-300">6</p>
            <p className="text-[10px] text-amber-400 mt-1">Next callback at 03:30 PM</p>
          </Card>
        </div>

        {/* Workstation Verification */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card className="space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              Authenticated Agent Session
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Logged in as <span className="text-white font-medium">{user?.name}</span> ({user?.email}). Role authority: <code className="text-amber-300 font-mono">employee</code>. Assigned branch: <span className="text-white font-medium">{user?.branch?.name || "Mumbai HQ"}</span>.
            </p>
            <div className="text-xs text-slate-400 space-y-1">
              <p>• Token abilities: <code className="text-slate-300 font-mono">leads:read-assigned, calls:initiate, calls:log</code></p>
              <p>• Telephony click-to-call: <span className="text-brand-400">Exotel Webhook listener prepared</span></p>
            </div>
          </Card>

          <Card className="space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-brand-400" />
              Part 1 Architecture Status
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Foundation and authentication module is active. The dialer interface, lead pipeline, disposition logger, and call recording players will be integrated in Parts 2, 3, and 4.
            </p>
          </Card>
        </div>
      </div>
    </ProtectedRoute>
  );
}
