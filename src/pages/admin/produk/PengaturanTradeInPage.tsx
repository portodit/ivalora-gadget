import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/contexts/admin/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TableCell, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { useToast } from "@/hooks/shared/use-toast";
import { TradeInParameterCard } from "@/components/admin/produk/TradeInParameterCard";
import {
  BatteryBand,
  CompletenessItem,
  Deduction,
  PART_KEYS,
  PART_LABELS,
  PartKey,
  PhysicalGrade,
} from "@/lib/admin/produk/trade-in-settings";
import { AlertCircle, Loader2, Save } from "lucide-react";

export default function PengaturanTradeInPage() {
  const { role } = useAuth();
  const canEdit = role === "super_admin" || role === "admin_branch";
  const { toast } = useToast();

  const [grades, setGrades] = useState<PhysicalGrade[]>([]);
  const [completeness, setCompleteness] = useState<CompletenessItem[]>([]);
  const [bands, setBands] = useState<BatteryBand[]>([]);
  const [deductions, setDeductions] = useState<Deduction[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // draft nilai yang diedit, key: id baris
  const [gradeDraft, setGradeDraft] = useState<Record<string, string>>({});
  const [completenessDraft, setCompletenessDraft] = useState<Record<string, string>>({});
  const [bandDraft, setBandDraft] = useState<Record<string, string>>({});
  const [deductionDraft, setDeductionDraft] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [g, c, b, d] = await Promise.all([
        supabase.from("trade_in_physical_grades").select("*").order("sort_order"),
        supabase.from("trade_in_completeness").select("*").order("sort_order"),
        supabase.from("trade_in_battery_bands").select("*").order("sort_order"),
        supabase.from("trade_in_deductions").select("*").order("seri"),
      ]);
      const err = g.error ?? c.error ?? b.error ?? d.error;
      if (err) throw err;

      const gradeRows = (g.data ?? []) as PhysicalGrade[];
      const compRows = (c.data ?? []) as CompletenessItem[];
      const bandRows = (b.data ?? []) as BatteryBand[];
      const dedRows = (d.data ?? []) as Deduction[];

      setGrades(gradeRows);
      setCompleteness(compRows);
      setBands(bandRows);
      setDeductions(dedRows);
      setGradeDraft(Object.fromEntries(gradeRows.map((r) => [r.grade, String(r.deduction)])));
      setCompletenessDraft(Object.fromEntries(compRows.map((r) => [r.key, String(r.value)])));
      setBandDraft(Object.fromEntries(bandRows.map((r) => [r.id, String(r.percent)])));
      setDeductionDraft(Object.fromEntries(dedRows.map((r) => [r.id, String(r.amount)])));
    } catch (e: unknown) {
      toast({
        title: "Gagal memuat pengaturan",
        description: e instanceof Error ? e.message : "Terjadi kesalahan",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const seriList = useMemo(
    () => Array.from(new Set(deductions.map((d) => d.seri))),
    [deductions],
  );
  const [seriDipilih, setSeriDipilih] = useState("");
  useEffect(() => {
    if (!seriDipilih && seriList.length) setSeriDipilih(seriList[0]);
  }, [seriList, seriDipilih]);

  const deductionOf = useCallback(
    (seri: string, part: PartKey) =>
      deductions.find((d) => d.seri === seri && d.part_key === part),
    [deductions],
  );

  const parseRupiah = (raw: string) => {
    const value = Number(raw.replace(/\D/g, ""));
    return Number.isFinite(value) && value >= 0 ? value : null;
  };

  // ─── Simpan ───────────────────────────────────────────────
  const saveGrades = async () => {
    setSaving(true);
    try {
      for (const g of grades) {
        const value = parseRupiah(gradeDraft[g.grade] ?? "");
        if (value === null || value === g.deduction) continue;
        const { error } = await supabase
          .from("trade_in_physical_grades")
          .update({ deduction: value })
          .eq("grade", g.grade);
        if (error) throw error;
      }
      toast({ title: "Grade fisik disimpan" });
      load();
    } catch (e: unknown) {
      toast({
        title: "Gagal menyimpan grade fisik",
        description: e instanceof Error ? e.message : "Terjadi kesalahan",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const saveCompleteness = async () => {
    setSaving(true);
    try {
      for (const c of completeness) {
        const value = parseRupiah(completenessDraft[c.key] ?? "");
        if (value === null || value === c.value) continue;
        const { error } = await supabase
          .from("trade_in_completeness")
          .update({ value })
          .eq("key", c.key);
        if (error) throw error;
      }
      toast({ title: "Kelengkapan disimpan" });
      load();
    } catch (e: unknown) {
      toast({
        title: "Gagal menyimpan kelengkapan",
        description: e instanceof Error ? e.message : "Terjadi kesalahan",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const saveBands = async () => {
    setSaving(true);
    try {
      for (const b of bands) {
        const raw = (bandDraft[b.id] ?? "").replace(",", ".");
        const value = Number(raw);
        if (!Number.isFinite(value) || value < 0 || value === b.percent) continue;
        const { error } = await supabase
          .from("trade_in_battery_bands")
          .update({ percent: value })
          .eq("id", b.id);
        if (error) throw error;
      }
      toast({ title: "Rentang battery disimpan" });
      load();
    } catch (e: unknown) {
      toast({
        title: "Gagal menyimpan rentang battery",
        description: e instanceof Error ? e.message : "Terjadi kesalahan",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const saveDeductions = async () => {
    setSaving(true);
    try {
      for (const d of deductions) {
        const value = parseRupiah(deductionDraft[d.id] ?? "");
        if (value === null || value === d.amount) continue;
        const { error } = await supabase
          .from("trade_in_deductions")
          .update({ amount: value })
          .eq("id", d.id);
        if (error) throw error;
      }
      toast({ title: "Pengurang per seri disimpan" });
      load();
    } catch (e: unknown) {
      toast({
        title: "Gagal menyimpan pengurang",
        description: e instanceof Error ? e.message : "Terjadi kesalahan",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout pageTitle="Aturan Trade-In">
      <div className="space-y-5 pb-20">
        <PageHeader
          title="Aturan Trade-In"
          subtitle="Nilai yang dipakai kalkulator trade-in: parameter, grade fisik, kelengkapan, rentang battery, dan pengurang per seri"
        />

        <Tabs defaultValue="parameter">
          <TabsList>
            <TabsTrigger value="parameter">Parameter</TabsTrigger>
            <TabsTrigger value="fisik">Fisik &amp; Kelengkapan</TabsTrigger>
            <TabsTrigger value="battery">Battery per BH</TabsTrigger>
            <TabsTrigger value="pengurang">Pengurang per Seri</TabsTrigger>
          </TabsList>

          {/* ── Parameter ── */}
          <TabsContent value="parameter" className="mt-4 space-y-4">
            <TradeInParameterCard canEdit={canEdit} />
            <p className="text-xs text-muted-foreground">
              Sheet “Data Servis” (pricelist acuan i-Moji) tidak diedit di sini karena
              nilainya sudah diturunkan ke tab “Pengurang per Seri”.
            </p>
          </TabsContent>

          {/* ── Fisik & Kelengkapan ── */}
          <TabsContent value="fisik" className="mt-4 space-y-4">
            <div className="rounded-xl border border-border bg-card p-4">
              <CardHeader
                title="Grade fisik"
                subtitle="Pengurang kondisi fisik unit (sheet Fisik dan Kelengkapan)"
                onSave={canEdit ? saveGrades : undefined}
                saving={saving}
              />
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Grade</th>
                      <th className="px-3 py-2 font-medium">Kondisi</th>
                      <th className="px-3 py-2 w-48 text-right font-medium">Pengurang (Rp)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {loading
                      ? Array.from({ length: 5 }).map((_, i) => (
                          <TableRow key={i}>
                            <TableCell colSpan={3}>
                              <Skeleton className="h-4 w-full" />
                            </TableCell>
                          </TableRow>
                        ))
                      : grades.map((g) => (
                          <TableRow key={g.grade}>
                            <TableCell className="font-semibold">{g.grade}</TableCell>
                            <TableCell>{g.label}</TableCell>
                            <TableCell className="text-right">
                              <Input
                                type="number"
                                className="h-9 text-right tabular-nums"
                                disabled={!canEdit}
                                value={gradeDraft[g.grade] ?? ""}
                                onChange={(e) =>
                                  setGradeDraft((d) => ({ ...d, [g.grade]: e.target.value }))
                                }
                              />
                            </TableCell>
                          </TableRow>
                        ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4">
              <CardHeader
                title="Kelengkapan"
                subtitle="Pengurang box/charger dan tambahan garansi aktif"
                onSave={canEdit ? saveCompleteness : undefined}
                saving={saving}
              />
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Kelengkapan</th>
                      <th className="px-3 py-2 w-40 font-medium">Jenis</th>
                      <th className="px-3 py-2 w-48 text-right font-medium">Nilai (Rp)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {loading
                      ? Array.from({ length: 3 }).map((_, i) => (
                          <TableRow key={i}>
                            <TableCell colSpan={3}>
                              <Skeleton className="h-4 w-full" />
                            </TableCell>
                          </TableRow>
                        ))
                      : completeness.map((c) => (
                          <TableRow key={c.key}>
                            <TableCell className="font-medium">{c.label}</TableCell>
                            <TableCell>
                              <span
                                className={
                                  c.kind === "bonus"
                                    ? "inline-flex items-center rounded-full border border-success/30 bg-success-bg px-2 py-0.5 text-xs font-medium text-success"
                                    : "inline-flex items-center rounded-full border border-error/30 bg-error-bg px-2 py-0.5 text-xs font-medium text-error"
                                }
                              >
                                {c.kind === "bonus" ? "Tambahan" : "Pengurang"}
                              </span>
                            </TableCell>
                            <TableCell className="text-right">
                              <Input
                                type="number"
                                className="h-9 text-right tabular-nums"
                                disabled={!canEdit}
                                value={completenessDraft[c.key] ?? ""}
                                onChange={(e) =>
                                  setCompletenessDraft((d) => ({ ...d, [c.key]: e.target.value }))
                                }
                              />
                            </TableCell>
                          </TableRow>
                        ))}
                  </tbody>
                </table>
              </div>
            </div>
          </TabsContent>

          {/* ── Battery per BH ── */}
          <TabsContent value="battery" className="mt-4">
            <div className="rounded-xl border border-border bg-card p-4">
              <CardHeader
                title="Rentang Battery Health"
                subtitle="Persen biaya ganti baterai genuine yang dikurangkan menurut BH"
                onSave={canEdit ? saveBands : undefined}
                saving={saving}
              />
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Rentang BH</th>
                      <th className="px-3 py-2 w-32 font-medium">BH minimum</th>
                      <th className="px-3 py-2 w-32 font-medium">BH maksimum</th>
                      <th className="px-3 py-2 w-40 text-right font-medium">% biaya ganti</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {loading
                      ? Array.from({ length: 6 }).map((_, i) => (
                          <TableRow key={i}>
                            <TableCell colSpan={4}>
                              <Skeleton className="h-4 w-full" />
                            </TableCell>
                          </TableRow>
                        ))
                      : bands.map((b) => (
                          <TableRow key={b.id}>
                            <TableCell className="font-medium">{b.label}</TableCell>
                            <TableCell className="tabular-nums">{b.min_bh}%</TableCell>
                            <TableCell className="tabular-nums">
                              {b.max_bh === null ? "tak terbatas" : `${b.max_bh}%`}
                            </TableCell>
                            <TableCell className="text-right">
                              <Input
                                type="number"
                                step="0.01"
                                className="h-9 text-right tabular-nums"
                                disabled={!canEdit}
                                value={bandDraft[b.id] ?? ""}
                                onChange={(e) =>
                                  setBandDraft((d) => ({ ...d, [b.id]: e.target.value }))
                                }
                              />
                            </TableCell>
                          </TableRow>
                        ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Persen dikalikan harga baterai genuine per seri. Baterai non-original dipotong
                harga baterai penuh.
              </p>
            </div>
          </TabsContent>

          {/* ── Pengurang per Seri ── */}
          <TabsContent value="pengurang" className="mt-4">
            <div className="rounded-xl border border-border bg-card p-4">
              <CardHeader
                title="Pengurang per Seri"
                subtitle="Harga servis part yang dipotong saat ada titik QC gagal"
                onSave={canEdit ? saveDeductions : undefined}
                saving={saving}
              />

              <div className="mt-4 flex items-center gap-3">
                <Label className="text-xs text-muted-foreground">Seri</Label>
                <Select value={seriDipilih} onValueChange={setSeriDipilih}>
                  <SelectTrigger className="h-9 w-64">
                    <SelectValue placeholder="Pilih seri" />
                  </SelectTrigger>
                  <SelectContent>
                    {seriList.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {!loading && seriList.length === 0 ? (
                <div className="mt-4">
                  <EmptyState
                    icon={AlertCircle}
                    title="Belum ada data pengurang"
                    description="Jalankan migrasi seed trade-in engine untuk mengisi tabel pengurang."
                  />
                </div>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 font-medium">Part</th>
                        <th className="px-3 py-2 w-48 text-right font-medium">Pengurang (Rp)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {PART_KEYS.map((part) => {
                        const row = deductionOf(seriDipilih, part);
                        return (
                          <TableRow key={part}>
                            <TableCell className="font-medium">{PART_LABELS[part]}</TableCell>
                            <TableCell className="text-right">
                              {row ? (
                                <Input
                                  type="number"
                                  className="h-9 text-right tabular-nums"
                                  disabled={!canEdit}
                                  value={deductionDraft[row.id] ?? ""}
                                  onChange={(e) =>
                                    setDeductionDraft((d) => ({ ...d, [row.id]: e.target.value }))
                                  }
                                />
                              ) : (
                                <span className="text-xs text-muted-foreground italic">
                                  tidak ada harga
                                </span>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
}

function CardHeader({
  title,
  subtitle,
  onSave,
  saving,
}: {
  title: string;
  subtitle: string;
  onSave?: () => void;
  saving?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3 flex-wrap">
      <div>
        <p className="text-sm font-semibold text-foreground">{title}</p>
        <p className="text-xs text-muted-foreground">{subtitle}</p>
      </div>
      {onSave && (
        <Button size="sm" className="gap-1.5" onClick={onSave} disabled={saving}>
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          Simpan
        </Button>
      )}
    </div>
  );
}
