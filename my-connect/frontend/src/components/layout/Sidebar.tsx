"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import {
  LayoutDashboard,
  Building2,
  Building,
  Users,
  PhoneCall,
  Contact2,
  History,
  UserCircle,
  ShieldCheck,
  BarChart3,
  Award,
} from "lucide-react";

interface NavItem {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  tag?: string;
}

export function Sidebar() {
  const { user } = useAuth();
  const pathname = usePathname();

  if (!user) return null;

  const getNavItems = (): NavItem[] => {
    switch (user.role) {
      case "super_admin":
        return [
          { name: "Executive Overview", href: "/dashboard/super-admin", icon: LayoutDashboard },
          { name: "Organizations", href: "/dashboard/super-admin/organizations", icon: Building },
          { name: "Branch Management", href: "/dashboard/super-admin/branches", icon: Building2 },
          { name: "Employee Directory", href: "/dashboard/super-admin/employees", icon: Users },
          { name: "My Profile & Security", href: "/dashboard/profile", icon: UserCircle },
          { name: "CRM Overview", href: "/dashboard/crm", icon: Contact2 },
          { name: "Customers", href: "/dashboard/crm/customers", icon: Users },
          { name: "Leads & Pipeline", href: "/dashboard/crm/leads", icon: History },
          { name: "Follow-ups & Tasks", href: "/dashboard/tasks", icon: History },
          { name: "Call History", href: "/dashboard/calls", icon: PhoneCall },
          { name: "Reports & Analytics", href: "/dashboard/analytics", icon: BarChart3 },
          { name: "Quality Assurance", href: "/dashboard/quality", icon: Award },
          { name: "Agent Coaching", href: "/dashboard/coaching", icon: Users },
          { name: "Telephony Settings", href: "/dashboard/super-admin/telephony", icon: ShieldCheck },
        ];
      case "branch_admin":
        return [
          { name: "Branch Overview", href: "/dashboard/branch-admin", icon: LayoutDashboard },
          { name: "Branch Employees", href: "/dashboard/branch-admin/employees", icon: Users },
          { name: "CRM Overview", href: "/dashboard/crm", icon: Contact2 },
          { name: "Customers", href: "/dashboard/crm/customers", icon: Users },
          { name: "Leads & Pipeline", href: "/dashboard/crm/leads", icon: History },
          { name: "Follow-ups & Tasks", href: "/dashboard/tasks", icon: History },
          { name: "Call History", href: "/dashboard/calls", icon: PhoneCall },
          { name: "Reports & Analytics", href: "/dashboard/analytics", icon: BarChart3 },
          { name: "Quality Assurance", href: "/dashboard/quality", icon: Award },
          { name: "Agent Coaching", href: "/dashboard/coaching", icon: Users },
          { name: "My Profile & Security", href: "/dashboard/profile", icon: UserCircle },
        ];
      case "team_leader":
        return [
          { name: "Team Overview", href: "/dashboard/team-leader", icon: LayoutDashboard },
          { name: "CRM Overview", href: "/dashboard/crm", icon: Contact2 },
          { name: "Customers", href: "/dashboard/crm/customers", icon: Users },
          { name: "Leads & Pipeline", href: "/dashboard/crm/leads", icon: History },
          { name: "Follow-ups & Tasks", href: "/dashboard/tasks", icon: History },
          { name: "Call History", href: "/dashboard/calls", icon: PhoneCall },
          { name: "Reports & Analytics", href: "/dashboard/analytics", icon: BarChart3 },
          { name: "Quality Assurance", href: "/dashboard/quality", icon: Award },
          { name: "Team Coaching", href: "/dashboard/coaching", icon: Users },
          { name: "My Profile & Security", href: "/dashboard/profile", icon: UserCircle },
        ];
      case "employee":
      default:
        return [
          { name: "My Workspace", href: "/dashboard/employee", icon: LayoutDashboard },
          { name: "CRM Overview", href: "/dashboard/crm", icon: Contact2 },
          { name: "Customers", href: "/dashboard/crm/customers", icon: Users },
          { name: "My Assigned Leads", href: "/dashboard/crm/leads", icon: History },
          { name: "My Follow-ups & Tasks", href: "/dashboard/tasks", icon: History },
          { name: "My Call History", href: "/dashboard/calls", icon: PhoneCall },
          { name: "My Performance", href: "/dashboard/analytics", icon: BarChart3 },
          { name: "My QA Feedback", href: "/dashboard/quality/feedback", icon: Award },
          { name: "My Coaching", href: "/dashboard/coaching", icon: Users },
          { name: "My Profile & Security", href: "/dashboard/profile", icon: UserCircle },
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
              const isFuture = item.href.startsWith("#");
              const isActive =
                !isFuture &&
                (pathname === item.href ||
                  (item.href !== "/dashboard/super-admin" &&
                    item.href !== "/dashboard/branch-admin" &&
                    item.href !== "/dashboard/team-leader" &&
                    item.href !== "/dashboard/employee" &&
                    pathname.startsWith(item.href)));

              if (isFuture) {
                return (
                  <div
                    key={item.name}
                    className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-slate-500 cursor-not-allowed opacity-70"
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 text-slate-500" />
                      <span>{item.name}</span>
                    </div>
                    {item.tag && (
                      <span className="text-[9px] font-semibold text-slate-500 bg-slate-800 px-1.5 py-0.5 rounded">
                        {item.tag}
                      </span>
                    )}
                  </div>
                );
              }

              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                    isActive
                      ? "bg-brand-600/15 text-brand-300 border border-brand-500/30"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    <span>{item.name}</span>
                  </div>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="p-3 bg-slate-800/40 rounded-xl border border-slate-800">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-300 mb-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Part 2 Active</span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Organization, Branch & Employee management with strict server-side RBAC isolation.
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
