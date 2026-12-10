"use client";

import React from "react";
import { CheckCircle2, AlertCircle, X } from "lucide-react";

interface ToastBannerProps {
  type: "success" | "error";
  message: string;
  onClose?: () => void;
}

export function ToastBanner({ type, message, onClose }: ToastBannerProps) {
  if (!message) return null;

  const isSuccess = type === "success";
  return (
    <div
      className={`p-3.5 rounded-lg border flex items-center justify-between gap-3 text-xs ${
        isSuccess
          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
          : "bg-rose-500/10 border-rose-500/30 text-rose-300"
      }`}
    >
      <div className="flex items-center gap-2.5">
        {isSuccess ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
        ) : (
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
        )}
        <span>{message}</span>
      </div>
      {onClose && (
        <button onClick={onClose} className="text-slate-400 hover:text-white" aria-label="Dismiss">
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
