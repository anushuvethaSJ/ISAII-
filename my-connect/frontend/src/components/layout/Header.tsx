"use client";

import React, { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { ApiClient } from "@/lib/api";
import { NotificationRecord } from "@/types/auth";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Building2, LogOut, Wifi, Bell, CheckCheck } from "lucide-react";

export function Header() {
  const { user, logout } = useAuth();
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user) return;
    ApiClient.getNotifications(1)
      .then((res) => {
        setNotifications(res.notifications.data);
        setUnreadCount(res.unread_count);
      })
      .catch(() => {});
  }, [user]);

  const handleMarkRead = async (id: number) => {
    try {
      await ApiClient.markNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await ApiClient.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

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

        {/* Notification Bell */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((o) => !o)}
            className="relative p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            title="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-[10px] font-bold text-white flex items-center justify-center">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 rounded-xl bg-slate-900 border border-slate-800 shadow-2xl z-50 overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between">
                <span className="text-xs font-bold text-white">Notifications ({unreadCount} unread)</span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="text-[11px] text-brand-400 hover:underline flex items-center gap-1"
                  >
                    <CheckCheck className="w-3 h-3" />
                    <span>Mark all read</span>
                  </button>
                )}
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-800">
                {notifications.length === 0 ? (
                  <p className="p-4 text-xs text-slate-400 text-center">No notifications yet.</p>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => !n.read_at && handleMarkRead(n.id)}
                      className={`p-3 text-xs space-y-1 cursor-pointer hover:bg-slate-800/50 ${
                        !n.read_at ? "bg-brand-600/5" : "opacity-75"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white truncate">{n.title}</span>
                        {!n.read_at && <span className="w-2 h-2 rounded-full bg-brand-400 shrink-0" />}
                      </div>
                      <p className="text-slate-300 text-[11px]">{n.body}</p>
                      <p className="text-[10px] text-slate-500">
                        {new Date(n.created_at).toLocaleString()}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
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
