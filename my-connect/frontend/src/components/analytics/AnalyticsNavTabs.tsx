"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

export function AnalyticsNavTabs() {
  const pathname = usePathname();
  const { user } = useAuth();
  const isEmployee = user?.role === "employee";

  const tabs = [
    { name: "Overview", href: "/dashboard/analytics", visible: true },
    { name: "Employees", href: "/dashboard/analytics/employees", visible: true },
    { name: "Teams", href: "/dashboard/analytics/teams", visible: !isEmployee },
    { name: "Branches & Orgs", href: "/dashboard/analytics/branches", visible: !isEmployee },
    { name: "Lead Conversion", href: "/dashboard/analytics/leads", visible: true },
    { name: "Call Analytics", href: "/dashboard/analytics/calls", visible: true },
    { name: "Export Reports", href: "/dashboard/analytics/exports", visible: true },
  ].filter((t) => t.visible);

  return (
    <div className="flex flex-wrap gap-1.5 border-b border-slate-800 pb-3">
      {tabs.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              active
                ? "bg-brand-600 text-white"
                : "bg-slate-900/70 text-slate-400 hover:text-white border border-slate-800"
            }`}
          >
            {tab.name}
          </Link>
        );
      })}
    </div>
  );
}
