"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ToastBanner } from "@/components/ui/ToastBanner";
import { QualityNavTabs } from "@/components/quality/QualityNavTabs";
import { ApiClient } from "@/lib/api";
import { Plus, Trash2, Edit2, X, ShieldCheck } from "lucide-react";

interface CriterionForm {
  name: string;
  description: string;
  max_score: string;
  weight: string;
}

interface ScorecardItem {
  id: number;
  name: string;
  description: string | null;
  version: number;
  passing_percentage: number;
  is_default: boolean;
  is_active: boolean;
  criteria: Array<{
    id: number;
    name: string;
    description: string | null;
    max_score: number;
    weight: number;
  }>;
}

export default function QualityScorecardsPage() {
  const [scorecards, setScorecards] = useState<ScorecardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [passingPct, setPassingPct] = useState("70");
  const [isDefault, setIsDefault] = useState(false);
  const [criteria, setCriteria] = useState<CriterionForm[]>([
    { name: "Professional greeting", description: "", max_score: "10", weight: "1" },
  ]);
  const [saving, setSaving] = useState(false);

  const loadScorecards = useCallback(async () => {
    setLoading(true);
    try {
      const res = await ApiClient.getScorecards(false);
      setScorecards(res || []);
    } catch (err: unknown) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to load scorecards",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadScorecards();
  }, [loadScorecards]);

  const openCreate = () => {
    setEditingId(null);
    setName("");
    setDescription("");
    setPassingPct("70");
    setIsDefault(false);
    setCriteria([
      { name: "Professional greeting", description: "", max_score: "10", weight: "5" },
      { name: "Communication clarity", description: "", max_score: "10", weight: "5" },
    ]);
    setModalOpen(true);
  };

  const openEdit = (card: ScorecardItem) => {
    setEditingId(card.id);
    setName(card.name);
    setDescription(card.description || "");
    setPassingPct(String(card.passing_percentage));
    setIsDefault(card.is_default);
    setCriteria(
      card.criteria.map((c) => ({
        name: c.name,
        description: c.description || "",
        max_score: String(c.max_score),
        weight: String(c.weight),
      }))
    );
    setModalOpen(true);
  };

  const toggleActive = async (card: ScorecardItem) => {
    try {
      await ApiClient.updateScorecard(card.id, { is_active: !card.is_active });
      setToast({
        type: "success",
        message: `Scorecard "${card.name}" ${!card.is_active ? "activated" : "deactivated"}.`,
      });
      loadScorecards();
    } catch (err: unknown) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to update scorecard status",
      });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name,
        description: description || undefined,
        passing_percentage: Number(passingPct),
        is_default: isDefault,
        criteria: criteria.map((c) => ({
          name: c.name,
          description: c.description || undefined,
          max_score: Number(c.max_score),
          weight: Number(c.weight),
        })),
      };

      if (editingId) {
        await ApiClient.updateScorecard(editingId, payload);
        setToast({ type: "success", message: "Scorecard updated (new version created if criteria changed)." });
      } else {
        await ApiClient.createScorecard(payload);
        setToast({ type: "success", message: "Scorecard template created." });
      }
      setModalOpen(false);
      loadScorecards();
    } catch (err: unknown) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to save scorecard",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ProtectedRoute allowedRoles={["super_admin", "branch_admin"]}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Quality Scorecard Templates</h1>
            <p className="text-sm text-slate-400 mt-1">
              Configure weighted criteria and passing thresholds. Past evaluations always preserve their original template version.
            </p>
          </div>
          <Button onClick={openCreate}>
            <Plus className="w-4 h-4 mr-1.5" /> New Scorecard
          </Button>
        </div>

        <QualityNavTabs />
        {toast && <ToastBanner type={toast.type} message={toast.message} onClose={() => setToast(null)} />}

        {loading ? (
          <p className="text-sm text-slate-400 py-8 text-center">Loading scorecards...</p>
        ) : scorecards.length === 0 ? (
          <Card>
            <p className="text-sm text-slate-500 py-10 text-center">No scorecard templates configured.</p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {scorecards.map((card) => (
              <Card key={card.id} className="flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-base font-semibold text-white">{card.name}</h2>
                        <Badge variant="neutral">v{card.version}</Badge>
                        {card.is_default && <Badge variant="success">Default</Badge>}
                        <Badge variant={card.is_active ? "success" : "neutral"}>
                          {card.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </div>
                      {card.description && <p className="text-xs text-slate-400 mt-1">{card.description}</p>}
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-xs text-slate-400">Passing:</span>
                      <div className="text-sm font-bold text-white">{card.passing_percentage}%</div>
                    </div>
                  </div>

                  <div className="mt-4 space-y-1.5 max-h-56 overflow-y-auto pr-1">
                    {card.criteria.map((c) => (
                      <div
                        key={c.id}
                        className="px-3 py-2 rounded-lg bg-slate-950/60 border border-slate-800 flex items-center justify-between text-xs"
                      >
                        <span className="text-slate-200">{c.name}</span>
                        <span className="text-slate-400">
                          Max {c.max_score} • Weight {c.weight}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                  <span className="text-[11px] text-slate-500 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    Versioned for audit integrity
                  </span>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => toggleActive(card)}>
                      {card.is_active ? "Deactivate" : "Activate"}
                    </Button>
                    <Button size="sm" onClick={() => openEdit(card)}>
                      <Edit2 className="w-3.5 h-3.5 mr-1" /> Edit
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}

        {modalOpen && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-white">
                  {editingId ? "Edit Scorecard (Creates Next Version)" : "Create Scorecard Template"}
                </h2>
                <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <Input label="Template Name" value={name} onChange={(e) => setName(e.target.value)} required />
                  </div>
                  <Input
                    label="Passing %"
                    type="number"
                    min={1}
                    max={100}
                    value={passingPct}
                    onChange={(e) => setPassingPct(e.target.value)}
                    required
                  />
                </div>

                <Input
                  label="Description (optional)"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />

                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isDefault}
                    onChange={(e) => setIsDefault(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-950"
                  />
                  Set as default scorecard template
                </label>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200">Evaluation Criteria</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setCriteria((prev) => [
                          ...prev,
                          { name: "", description: "", max_score: "10", weight: "1" },
                        ])
                      }
                    >
                      <Plus className="w-3.5 h-3.5 mr-1" /> Add Criterion
                    </Button>
                  </div>

                  {criteria.map((c, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-lg bg-slate-950 border border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                    >
                      <div className="sm:col-span-6">
                        <Input
                          placeholder="Criterion name"
                          value={c.name}
                          onChange={(e) =>
                            setCriteria((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                            )
                          }
                          required
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Input
                          type="number"
                          min={1}
                          placeholder="Max"
                          value={c.max_score}
                          onChange={(e) =>
                            setCriteria((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, max_score: e.target.value } : item))
                            )
                          }
                          required
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <Input
                          type="number"
                          min={0.1}
                          max={10}
                          step="0.5"
                          placeholder="Weight (1-10)"
                          value={c.weight}
                          onChange={(e) =>
                            setCriteria((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, weight: e.target.value } : item))
                            )
                          }
                          required
                        />
                      </div>
                      <div className="sm:col-span-1 text-right">
                        {criteria.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setCriteria((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-rose-400 hover:text-rose-300 p-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? "Saving..." : "Save Scorecard"}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
