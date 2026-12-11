"use client";

import React from "react";
import { Button } from "@/components/ui/Button";

export interface DateFilterState {
  preset: string;
  start_date: string;
  end_date: string;
}

const PRESETS = [
  { key: "", label: "All Time" },
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "last_7_days", label: "Last 7 Days" },
  { key: "last_30_days", label: "Last 30 Days" },
  { key: "this_month", label: "This Month" },
];

export function DateRangeFilterBar({
  value,
  onChange,
}: {
  value: DateFilterState;
  onChange: (next: DateFilterState) => void;
}) {
  return (
    <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800 flex flex-col lg:flex-row gap-3 items-start lg:items-center justify-between">
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <Button
            key={p.label}
            variant={value.preset === p.key && !value.start_date ? "primary" : "outline"}
            size="sm"
            onClick={() => onChange({ preset: p.key, start_date: "", end_date: "" })}
          >
            {p.label}
          </Button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-slate-400">Custom:</span>
        <input
          type="date"
          value={value.start_date}
          onChange={(e) => onChange({ preset: "", start_date: e.target.value, end_date: value.end_date })}
          className="px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-slate-200"
        />
        <span className="text-slate-500">to</span>
        <input
          type="date"
          value={value.end_date}
          onChange={(e) => onChange({ preset: "", start_date: value.start_date, end_date: e.target.value })}
          className="px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-slate-200"
        />
      </div>
    </div>
  );
}
