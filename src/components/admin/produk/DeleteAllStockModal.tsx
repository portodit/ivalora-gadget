import { useCallback, useEffect, useState } from "react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertTriangle, Trash2, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/shared/use-toast";
import { cn } from "@/lib/utils";
import { NIL_UUID, fetchLockedUnitIds, deleteStockUnitsById } from "@/lib/admin/produk/stock-delete";

const CONFIRM_WORD = "HAPUS";

export type DeleteAllScope = "unit" | "accessory" | "sparepart";

interface ScopeMeta {
  title: string;
  noun: string;
  /** Baris yang dihapus, ditampilkan di blok "Yang terpengaruh". */
  affected: string;
  /** Data yang dijamin tidak tersentuh. */
  untouched: string;
}

const SCOPE_META: Record<DeleteAllScope, ScopeMeta> = {
  unit: {
    title: "Hapus Semua Unit Stok",
    noun: "unit stok",
    affected: "Unit stok · riwayat stok (stock_unit_logs) · klaim garansi",
    untouched: "master produk, katalog, aksesoris, dan sparepart servis.",
  },
  accessory: {
    title: "Hapus Semua Stok Aksesoris",
    noun: "SKU aksesoris",
    affected: "Seluruh riwayat mutasi stok aksesoris (accessory_stock_ledger)",
    untouched: "master produk, katalog, unit stok, dan sparepart servis.",
  },
  sparepart: {
    title: "Hapus Semua Data Sparepart",
    noun: "item sparepart",
    affected: "Data sparepart & jasa servis beserta stoknya",
    untouched: "master produk, katalog, unit stok, dan stok aksesoris.",
  },
};

interface Impact {
  total: number;
  locked: number;
  loaded: boolean;
  /** Keterangan tambahan per scope (mis. total unit aksesoris). */
  detail?: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  scope?: DeleteAllScope;
}

/**
 * Hapus massal data stok sesuai scope aktif.
 *
 * Unit yang sudah punya riwayat transaksi/opname/garansi tidak bisa dihapus —
 * FK-nya RESTRICT, jadi unit itu dipertahankan agar riwayat tetap utuh.
 * Master produk, katalog, dan data sparepart servis tidak tersentuh.
 */
export function DeleteAllStockModal({ open, onClose, onSuccess, scope = "unit" }: Props) {
  const { toast } = useToast();
  const meta = SCOPE_META[scope];
  const [impact, setImpact] = useState<Impact>({ total: 0, locked: 0, loaded: false });
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

  const checkImpact = useCallback(async () => {
    setImpact({ total: 0, locked: 0, loaded: false });
    try {
      if (scope === "unit") {
        const [totalRes, lockedIds] = await Promise.all([
          supabase.from("stock_units").select("id", { count: "exact", head: true }),
          fetchLockedUnitIds(),
        ]);
        setImpact({ total: totalRes.count ?? 0, locked: lockedIds.size, loaded: true });
        return;
      }

      if (scope === "accessory") {
        const { data, error } = await supabase
          .from("accessory_stock_ledger")
          .select("master_product_id, qty");
        if (error) throw error;
        const skuIds = new Set<string>();
        let totalQty = 0;
        for (const row of (data ?? []) as { master_product_id: string | null; qty: number | null }[]) {
          if (row.master_product_id) skuIds.add(row.master_product_id);
          totalQty += row.qty ?? 0;
        }
        setImpact({
          total: skuIds.size,
          locked: 0,
          loaded: true,
          detail: `Total stok saat ini: ${totalQty.toLocaleString("id-ID")} unit — akan kembali ke 0.`,
        });
        return;
      }

      const { count } = await supabase
        .from("service_spareparts")
        .select("id", { count: "exact", head: true });
      setImpact({ total: count ?? 0, locked: 0, loaded: true });
    } catch {
      setImpact({ total: 0, locked: 0, loaded: true });
    }
  }, [scope]);

  useEffect(() => {
    if (!open) {
      setConfirmText("");
      return;
    }
    checkImpact();
  }, [open, checkImpact]);

  const deletable = Math.max(0, impact.total - impact.locked);
  const confirmReady = confirmText.trim().toUpperCase() === CONFIRM_WORD;
  const nothingToDelete = impact.total === 0 || (scope === "unit" && deletable === 0);

  const handleDelete = async () => {
    if (!confirmReady || deleting) return;
    setDeleting(true);

    try {
      if (scope === "unit") {
        const lockedIds = await fetchLockedUnitIds();
        const { data: allUnits, error: listErr } = await supabase
          .from("stock_units")
          .select("id");
        if (listErr) throw listErr;

        const freeIds = ((allUnits ?? []) as { id: string }[])
          .map((u) => u.id)
          .filter((id) => id !== NIL_UUID && !lockedIds.has(id));

        const deleted = await deleteStockUnitsById(freeIds);

        toast({
          title: `${deleted} unit stok dihapus`,
          description:
            lockedIds.size > 0
              ? `${lockedIds.size} unit dengan riwayat transaksi/opname/garansi tetap dipertahankan.`
              : "Seluruh data unit stok sudah dibersihkan.",
        });
      } else if (scope === "accessory") {
        const { error, count } = await supabase
          .from("accessory_stock_ledger")
          .delete({ count: "exact" })
          .neq("id", NIL_UUID);
        if (error) throw error;
        toast({
          title: "Stok aksesoris dihapus",
          description: `${count ?? 0} catatan mutasi dihapus — stok aksesoris sekarang 0.`,
        });
      } else {
        const { error, count } = await supabase
          .from("service_spareparts")
          .delete({ count: "exact" })
          .neq("id", NIL_UUID);
        if (error) throw error;
        toast({
          title: "Data sparepart dihapus",
          description: `${count ?? 0} item sparepart & jasa servis dihapus.`,
        });
      }

      setConfirmText("");
      onSuccess();
    } catch (e: any) {
      toast({
        title: "Gagal menghapus data stok",
        description: e?.message ?? "Terjadi kesalahan saat menghapus data.",
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={(v) => !v && !deleting && onClose()}>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <Trash2 className="h-4 w-4 text-destructive" />
            {meta.title}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3 pt-1">
              <p>
                Tindakan ini menghapus <strong>{deletable.toLocaleString("id-ID")}</strong> {meta.noun}
                beserta riwayat terkaitnya. <strong>Tidak bisa dibatalkan.</strong>
              </p>

              {!impact.loaded ? (
                <p className="text-xs text-muted-foreground">Menghitung dampaknya…</p>
              ) : impact.total === 0 ? (
                <p className="text-xs text-muted-foreground">Tidak ada data untuk dihapus.</p>
              ) : impact.locked > 0 ? (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="text-xs text-foreground leading-relaxed">
                    <strong>{impact.locked} unit</strong> sudah pernah terjual atau dipakai di opname,
                    jadi tidak bisa dihapus dan tetap dipertahankan agar riwayat transaksi tetap utuh.
                  </p>
                </div>
              ) : null}

              {impact.detail && (
                <p className="text-xs text-muted-foreground">{impact.detail}</p>
              )}

              <div className="rounded-lg border border-border bg-muted/40 p-3 space-y-1">
                <p className="text-xs font-semibold text-foreground">Yang terpengaruh</p>
                <p className="text-xs text-muted-foreground">{meta.affected}</p>
                <p className="text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">Tidak terpengaruh:</span> {meta.untouched}
                </p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-muted-foreground">
                  Ketik <span className="font-mono text-foreground">{CONFIRM_WORD}</span> untuk mengonfirmasi
                </Label>
                <Input
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder={CONFIRM_WORD}
                  disabled={deleting || nothingToDelete}
                  className="h-9 text-sm font-mono"
                  autoComplete="off"
                />
              </div>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter className="gap-2">
          <AlertDialogCancel disabled={deleting}>Batal</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              handleDelete();
            }}
            disabled={!confirmReady || deleting || nothingToDelete}
            className={cn("gap-1.5", confirmReady && !nothingToDelete && "bg-destructive text-destructive-foreground hover:bg-destructive/90")}
          >
            {deleting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Menghapus…
              </>
            ) : nothingToDelete ? (
              "Tidak ada yang bisa dihapus"
            ) : (
              <>
                <Trash2 className="h-3.5 w-3.5" /> Hapus {deletable.toLocaleString("id-ID")} {meta.noun}
              </>
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
