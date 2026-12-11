"use client";

import React, { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ApiClient } from "@/lib/api";
import { AnalyticsNavTabs } from "@/components/analytics/AnalyticsNavTabs";
import { DateFilterState, DateRangeFilterBar } from "@/components/analytics/DateRangeFilterBar";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ToastBanner } from "@/components/ui/ToastBanner";
import { FileDown, FileSpreadsheet } from "lucide-react";

const REPORT_TYPES = [
  { key: "organization", title: "Organization Performance", desc: "Organization-wide branch, employee, lead & call rollups.", roles: ["super_admin"] },
  { key: "branch", title: "Branch Performance", desc: "Branch-by-branch employee, lead conversion & call metrics.", roles: ["super_admin", "branch_admin", "team_leader"] },
  { key: "employee", title: "Employee Performance", desc: "Ranked employee calls, conversions, conversion % & tasks.", roles: ["super_admin", "branch_admin", "team_leader", "employee"] },
  { key: "lead_conversion", title: "Lead Conversion & Source", desc: "Lead source effectiveness and conversion rates.", roles: ["super_admin", "branch_admin", "team_leader", "employee"] },
  { key: "call", title: "Call Analytics", desc: "Date-wise outbound/inbound call volume & duration.", roles: ["super_admin", "branch_admin", "team_leader", "employee"] },
  { key: "follow_up", title: "Follow-up & Task Performance", desc: "Task completion breakdown by follow-up type.", roles: ["super_admin", "branch_admin", "team_leader", "employee"] },
];

export default function ReportExportsPage() {
  const { user } = useAuth();
  const [dateFilter, setDateFilter] = useState<DateFilterState>({ preset: "", start_date: "", end_date: "" });
  const [downloading, setDownloading] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const handleDownload = async (reportType: string, format: "pdf" | "xlsx") => {
    const key = `${reportType}:${format}`;
    setDownloading(key);
    setToast(null);
    try {
      const { blob, filename } = await ApiClient.downloadReportExport(reportType, format, dateFilter);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setToast({ type: "success", message: `Exported ${filename} successfully.` });
    } catch (err: any) {
      setToast({ type: "error", message: err.message || "Export failed." });
    } finally {
      setDownloading(null);
    }
  };

  const visibleReports = REPORT_TYPES.filter((r) => !user || r.roles.includes(user.role));

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">Report Exports (PDF & XLSX)</h2>
          <p className="text-xs text-slate-400 mt-1">
            Download formatted reports scoped strictly to your authorized organization, branch, or team.
          </p>
        </div>

        <AnalyticsNavTabs />
        <DateRangeFilterBar value={dateFilter} onChange={setDateFilter} />

        {toast && <ToastBanner type={toast.type} message={toast.message} onClose={() => setToast(null)} />}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleReports.map((rep) => (
            <Card key={rep.key} className="flex flex-col justify-between space-y-4">
              <div>
                <h3 className="text-sm font-bold text-white">{rep.title}</h3>
                <p className="text-xs text-slate-400 mt-1">{rep.desc}</p>
              </div>
              <div className="flex gap-2 pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1 gap-1.5"
                  isLoading={downloading === `${rep.key}:pdf`}
                  onClick={() => handleDownload(rep.key, "pdf")}
                >
                  <FileDown className="w-3.5 h-3.5 text-rose-400" />
                  <span>PDF</span>
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  className="flex-1 gap-1.5"
                  isLoading={downloading === `${rep.key}:xlsx`}
                  onClick={() => handleDownload(rep.key, "xlsx")}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Excel (XLSX)</span>
                </Button>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </ProtectedRoute>
  );
}
