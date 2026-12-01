import { useCallback, useEffect, useMemo, useState } from "react";
import { Search, Plus, Pencil, Trash2, Wrench, Package2, X, RefreshCw, AlertCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/admin/AuthContext";
import { useToast } from "@/hooks/shared/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared";
import { DeleteAllStockModal } from "@/components/admin/produk/DeleteAllStockModal";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/admin/produk/stock-units";

interface Sparepart {
  id: string;
  jenis: string;
  series: string;
  grade: string;
  stock_total: number;
  harga_jual: number | null;
  tgl_update_stok: string;
  notes: string | null;
}

interface Grade {
  grade: string;
  description: string | null;
  sort_order: number;
}

const PAGE_SIZE = 20;

export function ServiceSparepartPanel() {
  const { role } = useAuth();
  const { toast } = useToast();
  const isSuperAdmin = role === "super_admin";

  const [items, setItems] = useState<Sparepart[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterJenis, setFilterJenis] = useState("all");
  const [filterGrade, setFilterGrade] = useState("all");
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Sparepart | null>(null);
  const [formJenis, setFormJenis] = useState("");
  const [formSeries, setFormSeries] = useState("");
  const [formGrade, setFormGrade] = useState("");
  const [formStock, setFormStock] = useState("0");
  const [formPrice, setFormPrice] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Sparepart | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteAllOpen, setDeleteAllOpen] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [spRes, gradeRes] = await Promise.all([
      supabase
        .from("service_spareparts")
        .select("id, jenis, series, grade, stock_total, harga_jual, tgl_update_stok, notes")
        .order("jenis")
        .order("series"),
      supabase
        .from("service_sparepart_grades")
        .select("grade, description, sort_order")
        .order("sort_order"),
    ]);
    if (spRes.error) {
      toast({ title: "Gagal memuat data", description: spRes.error.message, variant: "destructive" });
    }
    setItems((spRes.data as Sparepart[]) ?? []);
    setGrades((gradeRes.data as Grade[]) ?? []);
    setLoading(false);
  }, [toast]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const jenisOptions = useMemo(
    () => [...new Set(items.map((i) => i.jenis))].sort((a, b) => a.localeCompare(b)),
    [items]
  );

  const gradeOptions = useMemo(() => {
    const known = grades.map((g) => g.grade);
    const fromData = items.map((i) => i.grade).filter((g) => !known.includes(g));
    return [...known, ...[...new Set(fromData)].sort()];
  }, [grades, items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((i) => {
      if (filterJenis !== "all" && i.jenis !== filterJenis) return false;
      if (filterGrade !== "all" && i.grade !== filterGrade) return false;
      if (!q) return true;
      return (
        i.series.toLowerCase().includes(q) ||
        i.jenis.toLowerCase().includes(q) ||
        i.grade.toLowerCase().includes(q)
      );
    });
  }, [items, search, filterJenis, filterGrade]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => { setPage(1); }, [search, filterJenis, filterGrade]);

  const stats = useMemo(() => {
    const total = items.length;
    const tersedia = items.filter((i) => i.stock_total > 0).length;
    const habis = items.filter((i) => i.stock_total === 0).length;
    const totalStok = items.reduce((sum, i) => sum + i.stock_total, 0);
    return { total, tersedia, habis, totalStok };
  }, [items]);

  const openCreate = () => {
    setEditing(null);
    setFormJenis("");
    setFormSeries("");
    setFormGrade(grades[0]?.grade ?? "");
    setFormStock("0");
    setFormPrice("");
    setFormNotes("");
    setFormOpen(true);
  };

  const openEdit = (row: Sparepart) => {
    setEditing(row);
    setFormJenis(row.jenis);
    setFormSeries(row.series);
    setFormGrade(row.grade);
    setFormStock(String(row.stock_total));
    setFormPrice(row.harga_jual != null ? String(row.harga_jual) : "");
    setFormNotes(row.notes ?? "");
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (!formJenis.trim() || !formSeries.trim() || !formGrade) {
      toast({ title: "Lengkapi jenis, series, dan grade", variant: "destructive" });
      return;
    }
    setSaving(true);
    const payload = {
      jenis: formJenis.trim(),
      series: formSeries.trim(),
      grade: formGrade,
      stock_total: Math.max(0, parseInt(formStock, 10) || 0),
      harga_jual: formPrice ? Math.round(Number(formPrice.replace(/\D/g, "")) || 0) : null,
      tgl_update_stok: new Date().toISOString().slice(0, 10),
      notes: formNotes.trim() || null,
    };

    const { error } = editing
      ? await supabase.from("service_spareparts").update(payload).eq("id", editing.id)
      : await supabase.from("service_spareparts").insert(payload);

    setSaving(false);
    if (error) {
      toast({ title: "Gagal menyimpan", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: editing ? "Sparepart diperbarui" : "Sparepart ditambahkan" });
    setFormOpen(false);
    fetchData();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await supabase.from("service_spareparts").delete().eq("id", deleteTarget.id);
    setDeleting(false);
    if (error) {
      toast({ title: "Gagal menghapus", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Sparepart dihapus" });
    setDeleteTarget(null);
    fetchData();
  };

  return (
    <div className="mt-5 space-y-4">
      {/* ── Summary Cards ── */}
      {!loading && items.length > 0 && (
        <div className="flex gap-2 sm:gap-2.5 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 scrollbar-hide">
          {[
            { label: "Total SKU", count: stats.total, color: "text-foreground" },
            { label: "Stok Tersedia", count: stats.tersedia, color: "text-emerald-600" },
            { label: "Habis", count: stats.habis, color: "text-red-600" },
            { label: "Unit Stok", count: stats.totalStok, color: "text-foreground" },
          ].map(card => (
            <div key={card.label} className="min-w-[80px] sm:flex-1 shrink-0 rounded-xl border border-border bg-card px-3 py-3 sm:px-4 sm:py-3.5">
              <p className={cn("text-xl sm:text-2xl font-bold leading-none", card.color)}>{card.count}</p>
              <p className="text-[10px] mt-1.5 font-semibold uppercase tracking-wider text-muted-foreground truncate">{card.label}</p>
            </div>
          ))}
        </div>
      )}

      {/* ── Search + filter + aksi ── */}
      <div className="bg-card rounded-xl border border-border p-3 sm:p-4 shadow-sm">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Cari series / jenis / grade…"
              className="pl-9 pr-9 h-9 text-sm"
            />
            {search && (
              <button onClick={() => setSearch("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <Select value={filterJenis} onValueChange={setFilterJenis}>
            <SelectTrigger className="h-9 text-sm sm:w-44"><SelectValue placeholder="Semua Jenis" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Jenis</SelectItem>
              {jenisOptions.map((j) => <SelectItem key={j} value={j}>{j}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filterGrade} onValueChange={setFilterGrade}>
            <SelectTrigger className="h-9 text-sm sm:w-44"><SelectValue placeholder="Semua Grade" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Grade</SelectItem>
              {gradeOptions.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}
            </SelectContent>
          </Select>
          <div className="flex gap-1.5 shrink-0">
            <Button variant="outline" size="sm" className="h-9 w-9 p-0" onClick={fetchData} title="Muat ulang">
              <RefreshCw className="w-3.5 h-3.5" />
            </Button>
            {isSuperAdmin && (
              <Button
                variant="outline"
                size="sm"
                className="h-9 w-9 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                onClick={() => setDeleteAllOpen(true)}
                title="Hapus semua data sparepart"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            )}
            {isSuperAdmin && (
              <Button size="sm" className="h-9 gap-1.5 text-xs" onClick={openCreate}>
                <Plus className="w-3.5 h-3.5" /> Tambah
              </Button>
            )}
          </div>
        </div>
        {!loading && (
          <p className="text-xs text-muted-foreground mt-2">
            {search.trim() || filterJenis !== "all" || filterGrade !== "all"
              ? `${filtered.length} dari ${items.length} data cocok`
              : `${items.length} sparepart & jas servis terdaftar`}
          </p>
        )}
      </div>

      {/* ── Table ── */}
      {loading ? (
        <div className="bg-card rounded-xl border border-border p-4 space-y-3">
          {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-card rounded-xl border border-border">
          <EmptyState
            icon={search.trim() ? Search : Package2}
            title={search.trim() ? "Tidak Ditemukan" : "Belum Ada Sparepart"}
            description={search.trim() || filterJenis !== "all" || filterGrade !== "all"
              ? "Tidak ada sparepart yang cocok dengan filter."
              : "Tambahkan sparepart servis untuk mulai mencatat stok dan harga jual."}
            action={
              isSuperAdmin && !search.trim() && filterJenis === "all" && filterGrade === "all"
                ? <Button size="sm" onClick={openCreate}><Plus className="w-3.5 h-3.5" /> Tambah Sparepart</Button>
                : undefined
            }
          />
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-card overflow-x-auto">
          <table className="w-full text-sm min-w-[720px]">
            <thead>
              <tr className="bg-muted">
                <th className="px-3 sm:px-4 py-3 text-left font-bold text-[11px] uppercase tracking-wider text-foreground/60">Jenis</th>
                <th className="px-3 sm:px-4 py-3 text-left font-bold text-[11px] uppercase tracking-wider text-foreground/60">Series</th>
                <th className="px-3 sm:px-4 py-3 text-left font-bold text-[11px] uppercase tracking-wider text-foreground/60">Grade</th>
                <th className="px-3 sm:px-4 py-3 text-center font-bold text-[11px] uppercase tracking-wider text-foreground/60 w-20">Stok</th>
                <th className="px-3 sm:px-4 py-3 text-right font-bold text-[11px] uppercase tracking-wider text-foreground/60 w-32">Harga Jual</th>
                <th className="px-3 sm:px-4 py-3 text-left font-bold text-[11px] uppercase tracking-wider text-foreground/60 hidden md:table-cell">Update</th>
                {isSuperAdmin && (
                  <th className="px-3 sm:px-4 py-3 text-right font-bold text-[11px] uppercase tracking-wider text-foreground/60 w-20">Aksi</th>
                )}
              </tr>
            </thead>
            <tbody>
              {paged.map((row) => {
                const habis = row.stock_total === 0;
                return (
                  <tr key={row.id} className="border-t border-border hover:bg-muted/30">
                    <td className="px-3 sm:px-4 py-3">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                        <Wrench className="w-3 h-3 shrink-0" />{row.jenis}
                      </span>
                    </td>
                    <td className="px-3 sm:px-4 py-3 font-medium text-foreground">{row.series}</td>
                    <td className="px-3 sm:px-4 py-3">
                      <span className="inline-flex px-2 py-0.5 rounded-md text-xs font-semibold border border-border bg-muted/50 text-foreground/80">
                        {row.grade}
                      </span>
                    </td>
                    <td className={cn(
                      "px-3 sm:px-4 py-3 text-center font-bold tabular-nums",
                      habis ? "text-red-600" : row.stock_total <= 5 ? "text-amber-600" : "text-emerald-600"
                    )}>{row.stock_total}</td>
                    <td className="px-3 sm:px-4 py-3 text-right tabular-nums">
                      {row.harga_jual != null ? formatCurrency(row.harga_jual) : <span className="text-muted-foreground">—</span>}
                    </td>
                    <td className="px-3 sm:px-4 py-3 hidden md:table-cell text-muted-foreground text-xs">
                      {row.tgl_update_stok}
                    </td>
                    {isSuperAdmin && (
                      <td className="px-3 sm:px-4 py-3 text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => openEdit(row)} title="Edit">
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            variant="ghost" size="sm" className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                            onClick={() => setDeleteTarget(row)} title="Hapus"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Paginasi ── */}
      {!loading && filtered.length > PAGE_SIZE && (
        <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>
            Menampilkan {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} dari {filtered.length} data
          </span>
          <div className="flex items-center gap-1.5">
            <Button variant="outline" size="sm" className="h-7 text-xs" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Sebelumnya</Button>
            <span className="tabular-nums px-1">{page} / {totalPages}</span>
            <Button variant="outline" size="sm" className="h-7 text-xs" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Berikutnya</Button>
          </div>
        </div>
      )}

      {/* ── Form dialog ── */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Sparepart" : "Tambah Sparepart"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3.5 py-1">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-muted-foreground">Jenis Barang/Jasa</Label>
                <Input
                  value={formJenis}
                  onChange={(e) => setFormJenis(e.target.value)}
                  placeholder="Contoh: LCD, Baterai, Speaker"
                  list="jenis-sparepart-list"
                  className="h-9 text-sm"
                />
                <datalist id="jenis-sparepart-list">
                  {jenisOptions.map((j) => <option key={j} value={j} />)}
                </datalist>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-muted-foreground">Grade</Label>
                <Select value={formGrade} onValueChange={setFormGrade}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Pilih grade" /></SelectTrigger>
                  <SelectContent>
                    {grades.map((g) => <SelectItem key={g.grade} value={g.grade}>{g.grade}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-muted-foreground">Series / Nama Sparepart</Label>
              <Input
                value={formSeries}
                onChange={(e) => setFormSeries(e.target.value)}
                placeholder="Contoh: iPhone 13 Pro Max"
                className="h-9 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-muted-foreground">Stok</Label>
                <Input
                  type="number" min="0" value={formStock}
                  onChange={(e) => setFormStock(e.target.value)}
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-muted-foreground">Harga Jual</Label>
                <Input
                  type="number" min="0" value={formPrice}
                  onChange={(e) => setFormPrice(e.target.value)}
                  placeholder="Rp 0"
                  className="h-9 text-sm"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-muted-foreground">Catatan (opsional)</Label>
              <Input
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                className="h-9 text-sm"
              />
            </div>
          </div>
          <DialogFooter className="gap-2 pt-1">
            <Button variant="outline" onClick={() => setFormOpen(false)}>Batal</Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? "Menyimpan..." : "Simpan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Hapus dialog ── */}
      <Dialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Hapus Sparepart</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
              <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
              <p className="text-xs text-foreground leading-relaxed">
                Hapus <span className="font-semibold">{deleteTarget?.series}</span> ({deleteTarget?.jenis} · {deleteTarget?.grade})?
                Tindakan ini tidak bisa dibatalkan.
              </p>
            </div>
          </div>
          <DialogFooter className="gap-2 pt-1">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Batal</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting ? "Menghapus..." : "Hapus"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Hapus semua sparepart ── */}
      <DeleteAllStockModal
        open={deleteAllOpen}
        scope="sparepart"
        onClose={() => setDeleteAllOpen(false)}
        onSuccess={() => {
          setDeleteAllOpen(false);
          fetchData();
        }}
      />
    </div>
  );
}
