"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

export function QualityNavTabs() {
  const pathname = usePathname();
  const { user } = useAuth();
  const isEmployee = user?.role === "employee";
  const isAdmin = user?.role === "super_admin" || user?.role === "branch_admin";

  const tabs = [
    { name: "QA Overview", href: "/dashboard/quality", visible: true },
    { name: "Call Reviews", href: "/dashboard/quality/reviews", visible: !isEmployee },
    { name: "Evaluations", href: "/dashboard/quality/evaluations", visible: !isEmployee },
    { name: "My Feedback", href: "/dashboard/quality/feedback", visible: true },
    { name: "Disputes", href: "/dashboard/quality/disputes", visible: true },
    { name: "Scorecards", href: "/dashboard/quality/scorecards", visible: isAdmin },
    { name: "Coaching", href: "/dashboard/coaching", visible: true },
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
