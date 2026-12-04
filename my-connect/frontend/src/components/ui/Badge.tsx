import React from "react";
import { UserRole } from "@/types/auth";

interface BadgeProps {
  children: React.ReactNode;
  variant?: "super_admin" | "branch_admin" | "team_leader" | "employee" | "success" | "warning" | "danger" | "neutral";
  className?: string;
}

export function Badge({ children, variant = "neutral", className = "" }: BadgeProps) {
  const styles = {
    super_admin: "bg-purple-500/15 text-purple-300 border-purple-500/30",
    branch_admin: "bg-blue-500/15 text-blue-300 border-blue-500/30",
    team_leader: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    employee: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    success: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    warning: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    danger: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    neutral: "bg-slate-800 text-slate-300 border-slate-700",
  };

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${styles[variant]} ${className}`}>
      {children}
    </span>
  );
}
