import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/shared/use-toast";
import { Coins, Loader2, Settings2 } from "lucide-react";
import {
  PARAM_KEYS,
  TradeInParameter,
  formatPersen,
  formatRupiahPlain,
} from "@/lib/admin/produk/harga-produk";

const PARAM_ROWS: { key: string; step: number; kind: "percent" | "rp" }[] = [
  { key: PARAM_KEYS.rasio, step: 1, kind: "percent" },
  { key: PARAM_KEYS.rentang, step: 0.5, kind: "percent" },
  { key: PARAM_KEYS.batas, step: 1, kind: "percent" },
  { key: PARAM_KEYS.bonusIva, step: 10000, kind: "rp" },
  { key: PARAM_KEYS.bonusTradeIn, step: 10000, kind: "rp" },
];

export function TradeInParameterCard({ canEdit }: { canEdit: boolean }) {
  const { toast } = useToast();
  const [params, setParams] = useState<TradeInParameter[]>([]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("trade_in_parameters")
      .select("*")
      .order("key");
    if (error) {
      toast({ title: "Gagal memuat parameter", description: error.message, variant: "destructive" });
      return;
    }
    const list = (data ?? []) as TradeInParameter[];
    setParams(list);
    setDraft(Object.fromEntries(list.map((p) => [p.key, String(p.value)])));
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const rasio = params.find((p) => p.key === PARAM_KEYS.rasio)?.value ?? 0.8;

  const save = async () => {
    setSaving(true);
    try {
      const updates = params
        .map((p) => {
          const raw = draft[p.key];
          if (raw === undefined || raw === "") return null;
          const value = Number(raw.replace(",", "."));
          if (!Number.isFinite(value) || value < 0) return null;
          if (value === p.value) return null;
          return { key: p.key, value };
        })
        .filter(Boolean) as { key: string; value: number }[];

      if (updates.length === 0) {
        toast({ title: "Tidak ada perubahan parameter" });
        return;
      }
      for (const u of updates) {
        const { error } = await supabase
          .from("trade_in_parameters")
          .update({ value: u.value })
          .eq("key", u.key);
        if (error) throw error;
      }
      toast({ title: "Parameter berhasil disimpan" });
      load();
    } catch (e: unknown) {
      toast({
        title: "Gagal menyimpan parameter",
        description: e instanceof Error ? e.message : "Terjadi kesalahan",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center">
            <Settings2 className="w-4 h-4 text-muted-foreground" />
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">Parameter Harga Trade-In</p>
            <p className="text-xs text-muted-foreground">
              Rasio {formatPersen(rasio)} dari harga jual dipakai untuk menghitung harga
              trade-in otomatis. Nilai lain dipakai simulator trade-in.
            </p>
          </div>
        </div>
        {canEdit && (
          <Button size="sm" className="gap-1.5" onClick={save} disabled={saving}>
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            Simpan Parameter
          </Button>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 mt-4">
        {PARAM_ROWS.map((p) => {
          const meta = params.find((x) => x.key === p.key);
          if (!meta) return null;
          const isRatio = p.key === PARAM_KEYS.rasio;
          return (
            <div key={p.key} className="space-y-1">
              <label className="text-xs font-medium text-foreground flex items-center gap-1">
                {isRatio && <Coins className="w-3 h-3 text-muted-foreground" />}
                {meta.label}
              </label>
              <Input
                type="number"
                step={p.kind === "percent" ? p.step / 100 : p.step}
                disabled={!canEdit}
                className="h-9"
                value={draft[p.key] ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, [p.key]: e.target.value }))}
              />
              <p className="text-[11px] text-muted-foreground">
                {p.kind === "percent"
                  ? `Isi sebagai desimal (0,8 = 80%) · kini ${formatPersen(meta.value)}`
                  : `Dalam rupiah · kini ${formatRupiahPlain(meta.value)}`}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
