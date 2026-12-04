"use client";

import React from "react";
import { useAuth } from "@/context/AuthContext";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Building2, LogOut, ShieldCheck, UserCheck, Wifi } from "lucide-react";

export function Header() {
  const { user, logout } = useAuth();

  if (!user) return null;

  return (
    <header className="h-16 border-b border-slate-800 bg-slate-900/80 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-30">
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-tr from-brand-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-brand-500/20 font-bold text-white tracking-wider text-sm">
            MC
          </div>
          <div>
            <h1 className="text-sm font-bold text-white tracking-tight flex items-center gap-2">
              MY CONNECT
              <span className="text-[10px] font-semibold text-brand-400 bg-brand-500/10 px-1.5 py-0.5 rounded border border-brand-500/20">
                ERP/CRM v1.0
              </span>
            </h1>
            <p className="text-[11px] text-slate-400">Enterprise Tele-calling Platform</p>
          </div>
        </div>

        {user.branch && (
          <div className="hidden md:flex items-center gap-1.5 px-3 py-1 bg-slate-800/80 border border-slate-700/60 rounded-full text-xs text-slate-300">
            <Building2 className="w-3.5 h-3.5 text-brand-400" />
            <span>{user.branch.name}</span>
            <span className="text-slate-500">({user.branch.code})</span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-3">
        {/* Real-time Reverb WebSocket status pill */}
        <div className="hidden sm:flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20">
          <Wifi className="w-3.5 h-3.5 animate-pulse" />
          <span>Reverb Live</span>
        </div>

        {/* User Role Badge */}
        <Badge variant={user.role as any}>
          {user.role_label}
        </Badge>

        {/* User Card */}
        <div className="flex items-center gap-3 pl-3 border-l border-slate-800">
          <div className="text-right hidden sm:block">
            <p className="text-xs font-semibold text-slate-200">{user.name}</p>
            <p className="text-[10px] text-slate-400">{user.email}</p>
          </div>

          <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-bold text-slate-300">
            {user.name.charAt(0)}
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => logout()}
            className="text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 p-2"
            title="Secure Logout"
          >
            <LogOut className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </header>
  );
}
