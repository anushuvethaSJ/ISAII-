"use client";

import React from "react";
import Link from "next/navigation";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import {
  LayoutDashboard,
  Building2,
  Users,
  PhoneCall,
  Contact2,
  ShieldAlert,
  Settings,
  History,
  Lock,
} from "lucide-react";

export function Sidebar() {
  const { user } = useAuth();
  const pathname = usePathname();

  if (!user) return null;

  // Role-specific navigation items
  const getNavItems = () => {
    switch (user.role) {
      case "super_admin":
        return [
          { name: "Executive Overview", href: "/dashboard/super-admin", icon: LayoutDashboard },
          { name: "Branch Management", href: "#branches", icon: Building2, tag: "Part 2" },
          { name: "All Personnel (RBAC)", href: "#personnel", icon: Users, tag: "Part 2" },
          { name: "Global Leads Hub", href: "#leads", icon: Contact2, tag: "Part 3" },
          { name: "Telephony Integration", href: "#telephony", icon: PhoneCall, tag: "Part 4" },
          { name: "Audit & Security Logs", href: "#logs", icon: History, tag: "Part 8" },
        ];
      case "branch_admin":
        return [
          { name: "Branch Overview", href: "/dashboard/branch-admin", icon: LayoutDashboard },
          { name: "Branch Telecallers", href: "#team", icon: Users, tag: "Part 2" },
          { name: "Branch Leads Pool", href: "#leads", icon: Contact2, tag: "Part 3" },
          { name: "Call Monitoring & CDR", href: "#cdr", icon: PhoneCall, tag: "Part 5" },
        ];
      case "team_leader":
        return [
          { name: "Team Overview", href: "/dashboard/team-leader", icon: LayoutDashboard },
          { name: "Agent Live Status", href: "#agents", icon: Users, tag: "Part 2" },
          { name: "Lead Distribution", href: "#distribution", icon: Contact2, tag: "Part 3" },
          { name: "Call Barging & Whisper", href: "#barging", icon: PhoneCall, tag: "Part 5" },
        ];
      case "employee":
      default:
        return [
          { name: "My Workspace", href: "/dashboard/employee", icon: LayoutDashboard },
          { name: "Assigned Leads", href: "#leads", icon: Contact2, tag: "Part 3" },
          { name: "Click-to-Call Dialer", href: "#dialer", icon: PhoneCall, tag: "Part 4" },
          { name: "My Call History", href: "#history", icon: History, tag: "Part 5" },
        ];
    }
  };

  const navItems = getNavItems();

  return (
    <aside className="w-64 border-r border-slate-800 bg-slate-900/40 p-4 flex flex-col justify-between hidden md:flex shrink-0 min-h-[calc(100vh-4rem)]">
      <div className="space-y-6">
        <div>
          <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
            Platform Navigation
          </p>
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <a
                  key={item.name}
                  href={item.href}
                  className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                    isActive
                      ? "bg-brand-600/15 text-brand-300 border border-brand-500/30"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 text-slate-400" />
                    <span>{item.name}</span>
                  </div>
                  {item.tag && (
                    <span className="text-[9px] font-semibold text-slate-500 bg-slate-800 px-1.5 py-0.5 rounded">
                      {item.tag}
                    </span>
                  )}
                </a>
              );
            })}
          </nav>
        </div>

        <div className="p-3 bg-slate-800/40 rounded-xl border border-slate-800">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-300 mb-1">
            <Lock className="w-3.5 h-3.5 text-brand-400" />
            <span>Part 1 Scope</span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Foundation, architecture, multi-role RBAC, and Sanctum auth are active. Future module slots are prepared.
          </p>
        </div>
      </div>

      <div className="pt-4 border-t border-slate-800 text-[11px] text-slate-500 flex justify-between">
        <span>Session Secured</span>
        <span>Sanctum v4</span>
      </div>
    </aside>
  );
}
