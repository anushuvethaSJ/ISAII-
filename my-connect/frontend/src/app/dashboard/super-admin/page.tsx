"use client";

import React, { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  Building2,
  Users,
  Contact2,
  PhoneCall,
  PhoneForwarded,
  Clock,
  TrendingUp,
  ShieldCheck,
  Plus,
  Radio,
  HardDrive,
  Bell
} from "lucide-react";

export default function SuperAdminDashboard() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<"overview" | "branches" | "architecture">("overview");

  // Multi-branch foundation data
  const branches = [
    { id: 1, name: "Mumbai Corporate Headquarters", code: "BR-MUM-01", city: "Mumbai", employees: 24, leads: 540, calls: 3820, status: "Active" },
    { id: 2, name: "Delhi North Regional Office", code: "BR-DEL-02", city: "New Delhi", employees: 14, leads: 420, calls: 2940, status: "Active" },
    { id: 3, name: "Bengaluru Tech & Call Operations", code: "BR-BLR-03", city: "Bengaluru", employees: 10, leads: 280, calls: 1660, status: "Active" },
  ];

  return (
    <ProtectedRoute allowedRoles={["super_admin"]}>
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-bold text-white tracking-tight">Super Administrator Control Center</h2>
              <Badge variant="super_admin">Global Scope</Badge>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Centralized governance, multi-branch oversight, and telecalling analytics for MY CONNECT.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setActiveTab("overview")}>
              Executive KPI
            </Button>
            <Button variant="outline" size="sm" onClick={() => setActiveTab("branches")}>
              Branches (3)
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setActiveTab("architecture")}>
              Part 1 Architecture
            </Button>
          </div>
        </div>

        {/* Executive KPI Grid */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
          <Card className="p-4 border-slate-800/80 bg-slate-900/60">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Total Branches</span>
              <Building2 className="w-4 h-4 text-brand-400" />
            </div>
            <p className="text-2xl font-black text-white">3</p>
            <p className="text-[10px] text-emerald-400 mt-1 flex items-center gap-1 font-medium">
              <span>●</span> 100% Operational
            </p>
          </Card>

          <Card className="p-4 border-slate-800/80 bg-slate-900/60">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Employees</span>
              <Users className="w-4 h-4 text-purple-400" />
            </div>
            <p className="text-2xl font-black text-white">48</p>
            <p className="text-[10px] text-slate-400 mt-1">Across 3 branches</p>
          </Card>

          <Card className="p-4 border-slate-800/80 bg-slate-900/60">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Total Leads</span>
              <Contact2 className="w-4 h-4 text-blue-400" />
            </div>
            <p className="text-2xl font-black text-white">1,240</p>
            <p className="text-[10px] text-emerald-400 mt-1">+142 this week</p>
          </Card>

          <Card className="p-4 border-slate-800/80 bg-slate-900/60">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Total Calls</span>
              <PhoneCall className="w-4 h-4 text-amber-400" />
            </div>
            <p className="text-2xl font-black text-white">8,420</p>
            <p className="text-[10px] text-slate-400 mt-1">Exotel / Plivo log</p>
          </Card>

          <Card className="p-4 border-slate-800/80 bg-slate-900/60">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Connected</span>
              <PhoneForwarded className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-2xl font-black text-emerald-400">5,894</p>
            <p className="text-[10px] text-emerald-400 mt-1">70% Connectivity</p>
          </Card>

          <Card className="p-4 border-slate-800/80 bg-slate-900/60">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Pending Follow-ups</span>
              <Clock className="w-4 h-4 text-rose-400" />
            </div>
            <p className="text-2xl font-black text-amber-300">184</p>
            <p className="text-[10px] text-amber-400 mt-1">26 due today</p>
          </Card>
        </div>

        {/* Content Tabs */}
        {activeTab === "overview" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Performance Analytics Card */}
            <Card className="lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-brand-400" />
                    Branch Tele-calling Performance Matrix
                  </h3>
                  <p className="text-xs text-slate-400">Comparing call volume, connected rate, and conversion across branches</p>
                </div>
                <Badge variant="neutral">Part 1 Data Seed</Badge>
              </div>

              <div className="space-y-3">
                {branches.map((b) => (
                  <div key={b.id} className="p-3.5 bg-slate-800/40 rounded-xl border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-slate-200">{b.name}</span>
                        <span className="text-[10px] font-mono bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded">{b.code}</span>
                      </div>
                      <p className="text-xs text-slate-400">{b.city} • {b.employees} Active Personnel</p>
                    </div>

                    <div className="flex items-center gap-6 text-xs">
                      <div className="text-right">
                        <p className="text-slate-400">Calls Logged</p>
                        <p className="font-bold text-white text-sm">{b.calls.toLocaleString()}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-slate-400">Leads Monitored</p>
                        <p className="font-bold text-brand-400 text-sm">{b.leads}</p>
                      </div>
                      <div>
                        <Badge variant="success">Operational</Badge>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Authentication Telemetry Card */}
            <Card className="space-y-4">
              <div className="pb-3 border-b border-slate-800">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  Active Security Session
                </h3>
                <p className="text-xs text-slate-400">Current authenticated Super Admin telemetry</p>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="p-3 bg-slate-800/40 rounded-lg space-y-1">
                  <span className="text-slate-400 block text-[11px]">Identity</span>
                  <span className="text-white font-medium">{user?.name} ({user?.email})</span>
                </div>

                <div className="p-3 bg-slate-800/40 rounded-lg space-y-1">
                  <span className="text-slate-400 block text-[11px]">Token Guard</span>
                  <span className="text-emerald-400 font-mono text-[11px]">Laravel Sanctum Bearer (Full Ability: ['*'])</span>
                </div>

                <div className="p-3 bg-slate-800/40 rounded-lg space-y-1">
                  <span className="text-slate-400 block text-[11px]">Audit Table</span>
                  <span className="text-slate-300 font-mono text-[11px]">auth_activity_logs (MySQL 8)</span>
                </div>

                <div className="p-3 bg-slate-800/40 rounded-lg space-y-1">
                  <span className="text-slate-400 block text-[11px]">Session Login Time</span>
                  <span className="text-slate-300">{user?.last_login_at ? new Date(user.last_login_at).toLocaleString() : "Just now"}</span>
                </div>
              </div>
            </Card>
          </div>
        )}

        {activeTab === "branches" && (
          <Card className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-white">Centralized Multi-Branch Directory</h3>
                <p className="text-xs text-slate-400">Foundation branch schema with city, code, and manager assignment</p>
              </div>
              <Button variant="primary" size="sm" className="gap-1.5" disabled>
                <Plus className="w-4 h-4" />
                <span>New Branch (Part 2)</span>
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-800/50 text-slate-400 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="p-3">Branch Name</th>
                    <th className="p-3">Branch Code</th>
                    <th className="p-3">City / State</th>
                    <th className="p-3">Personnel</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-slate-300">
                  {branches.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-800/30">
                      <td className="p-3 font-semibold text-white">{b.name}</td>
                      <td className="p-3 font-mono text-brand-400">{b.code}</td>
                      <td className="p-3">{b.city}</td>
                      <td className="p-3">{b.employees} telecallers</td>
                      <td className="p-3">
                        <Badge variant="success">{b.status}</Badge>
                      </td>
                      <td className="p-3 text-right space-x-2">
                        <button className="text-slate-400 hover:text-white">Edit</button>
                        <button className="text-rose-400 hover:text-rose-300">Deactivate</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {activeTab === "architecture" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="space-y-3">
              <div className="flex items-center gap-2 text-brand-400 font-bold text-sm">
                <Radio className="w-4 h-4" />
                <span>Real-Time Infrastructure</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Laravel Reverb WebSocket server with Redis pub/sub queue. Prepared channels include <code className="text-amber-300">branch.&#123;id&#125;</code> for presence tracking and <code className="text-amber-300">enterprise.global</code> for executive broadcasts.
              </p>
            </Card>

            <Card className="space-y-3">
              <div className="flex items-center gap-2 text-purple-400 font-bold text-sm">
                <HardDrive className="w-4 h-4" />
                <span>Telephony & Storage Interfaces</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                PHP contracts implemented for Exotel/Plivo click-to-call bridging (<code className="text-amber-300">TelephonyProviderInterface</code>), Firebase Cloud Messaging (<code className="text-amber-300">PushNotificationInterface</code>), and AWS S3 encrypted call audio storage (<code className="text-amber-300">SecureStorageInterface</code>).
              </p>
            </Card>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
