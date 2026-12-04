"use client";

import React, { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import {
  ShieldCheck,
  Lock,
  Mail,
  AlertCircle,
  Building2,
  Users,
  UserCheck,
  Ban,
  ArrowRight
} from "lucide-react";

export function LoginForm() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      await login({ email, password });
    } catch (err: any) {
      setError(err.message || "Invalid credentials or unauthorized account.");
    } finally {
      setIsLoading(false);
    }
  };

  const fillQuickRole = (roleEmail: string, rolePass: string = "Password@123") => {
    setEmail(roleEmail);
    setPassword(rolePass);
    setError(null);
  };

  return (
    <div className="w-full max-w-md space-y-6">
      {/* Brand Header */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-brand-600 to-indigo-600 shadow-xl shadow-brand-500/25 mb-1 text-white font-black text-2xl tracking-wider">
          MC
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-white">MY CONNECT</h2>
        <p className="text-xs text-slate-400">
          Enterprise Tele-calling ERP & CRM • Part 1 Foundation
        </p>
      </div>

      {/* Main Login Card */}
      <Card variant="glass" className="border-slate-800/90 shadow-2xl">
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3.5 bg-rose-500/10 border border-rose-500/30 rounded-lg flex items-start gap-2.5 text-xs text-rose-300">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Authentication Blocked</p>
                <p className="mt-0.5 text-rose-300/90">{error}</p>
              </div>
            </div>
          )}

          <div className="space-y-1">
            <Input
              label="Corporate Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="e.g. superadmin@myconnect.com"
              required
              autoComplete="username"
            />
          </div>

          <div className="space-y-1">
            <Input
              label="Security Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              required
              autoComplete="current-password"
            />
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" defaultChecked className="rounded border-slate-700 bg-slate-900 text-brand-600 focus:ring-brand-500" />
              <span>Remember workstation</span>
            </label>
            <span className="text-slate-500 hover:text-slate-400 cursor-pointer">Sanctum Token v4</span>
          </div>

          <Button type="submit" variant="primary" size="lg" className="w-full gap-2 mt-2" isLoading={isLoading}>
            <span>Sign In to MY CONNECT</span>
            <ArrowRight className="w-4 h-4" />
          </Button>
        </form>

        {/* Quick Role Fillers for Evaluation */}
        <div className="mt-6 pt-5 border-t border-slate-800 space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 text-center">
            One-Click Role Switcher (Pre-Seeded)
          </p>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => fillQuickRole("superadmin@myconnect.com")}
              className="p-2 rounded-lg bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/20 text-purple-300 text-left transition-colors flex items-center gap-2"
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-purple-400" />
              <div className="truncate">
                <p className="font-semibold">Super Admin</p>
                <p className="text-[10px] text-purple-400/80">Global Scope</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => fillQuickRole("branchadmin.mum@myconnect.com")}
              className="p-2 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 text-blue-300 text-left transition-colors flex items-center gap-2"
            >
              <Building2 className="w-3.5 h-3.5 shrink-0 text-blue-400" />
              <div className="truncate">
                <p className="font-semibold">Branch Admin</p>
                <p className="text-[10px] text-blue-400/80">Mumbai HQ</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => fillQuickRole("teamleader.mum@myconnect.com")}
              className="p-2 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 text-emerald-300 text-left transition-colors flex items-center gap-2"
            >
              <Users className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
              <div className="truncate">
                <p className="font-semibold">Team Leader</p>
                <p className="text-[10px] text-emerald-400/80">Team A Lead</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => fillQuickRole("telecaller1.mum@myconnect.com")}
              className="p-2 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 text-amber-300 text-left transition-colors flex items-center gap-2"
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0 text-amber-400" />
              <div className="truncate">
                <p className="font-semibold">Employee</p>
                <p className="text-[10px] text-amber-400/80">Telecaller</p>
              </div>
            </button>
          </div>

          <button
            type="button"
            onClick={() => fillQuickRole("inactive.user@myconnect.com")}
            className="w-full p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-300 text-xs transition-colors flex items-center justify-center gap-2"
          >
            <Ban className="w-3.5 h-3.5 text-rose-400" />
            <span className="font-medium">Test Deactivated User (Verify Security Lockout)</span>
          </button>
        </div>
      </Card>

      {/* Security Footer */}
      <div className="flex items-center justify-center gap-4 text-[11px] text-slate-500">
        <span className="flex items-center gap-1">
          <Lock className="w-3 h-3" />
          <span>Sanctum Token Auth</span>
        </span>
        <span>•</span>
        <span>Rate-Limited Protection</span>
        <span>•</span>
        <span>MySQL 8 Audit Log</span>
      </div>
    </div>
  );
}
