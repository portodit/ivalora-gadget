import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/admin/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { TablePagination } from "@/components/ui/table-pagination";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { AdminDataTable } from "@/components/shared/AdminDataTable";
import { useToast } from "@/hooks/shared/use-toast";
import {
  AlertCircle,
  Loader2,
  PackageOpen,
  Pencil,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import {
  PARAM_KEYS,
  PriceMasterRow,
  SOURCE_LABELS,
  TIPE_LABELS,
  TradeInParameter,
  formatPersen,
  formatRupiah,
  hitungTradeIn,
} from "@/lib/admin/produk/harga-produk";

const PAGE_SIZE_OPTIONS = [15, 25, 50, 100];
const DEFAULT_PAGE_SIZE = 25;

export default function HargaProdukPage() {
  const { toast } = useToast();
  const { role } = useAuth();
  const navigate = useNavigate();
  const canEdit = role === "super_admin" || role === "admin_branch";

  const [rows, setRows] = useState<PriceMasterRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [params, setParams] = useState<TradeInParameter[]>([]);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [filterTipe, setFilterTipe] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  const [editing, setEditing] = useState<PriceMasterRow | null>(null);
  const [hargaJualDraft, setHargaJualDraft] = useState("");
  const [overrideEnabled, setOverrideEnabled] = useState(false);
  const [overrideDraft, setOverrideDraft] = useState("");
  const [savingRow, setSavingRow] = useState(false);

  const filterBarRef = useRef<HTMLDivElement>(null);
  const [thTop, setThTop] = useState(0);
  useEffect(() => {
    const el = filterBarRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setThTop(el.offsetHeight));
    ro.observe(el);
    setThTop(el.offsetHeight);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, filterTipe, pageSize]);

  const rasio = useMemo(
    () => params.find((p) => p.key === PARAM_KEYS.rasio)?.value ?? 0.8,
    [params],
  );

  // ─── Fetch parameter ─────────────────────────────────────
  const fetchParams = useCallback(async () => {
    const { data, error: err } = await supabase
      .from("trade_in_parameters")
      .select("*")
      .order("key");
    if (err) {
      setError(err.message);
      return;
    }
    const list = (data ?? []) as TradeInParameter[];
    setParams(list);
  }, []);

  useEffect(() => {
    fetchParams();
  }, [fetchParams]);

  // ─── Fetch harga ─────────────────────────────────────────
  const fetchRows = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let query = supabase
        .from("trade_in_price_master")
        .select("*", { count: "exact" })
        .order("seri", { ascending: true })
        .order("storage", { ascending: true })
        .order("tipe", { ascending: true })
        .range((page - 1) * pageSize, page * pageSize - 1);

      if (debouncedSearch.trim()) {
        query = query.ilike("seri", `%${debouncedSearch.trim()}%`);
      }
      if (filterTipe !== "all") query = query.eq("tipe", filterTipe);

      const { data, error: err, count } = await query;
      if (err) throw err;
      setRows((data ?? []) as PriceMasterRow[]);
      setTotalCount(count ?? 0);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Gagal memuat data");
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, debouncedSearch, filterTipe]);

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  // ─── Simpan baris harga ──────────────────────────────────
  const openEditor = (row: PriceMasterRow) => {
    setEditing(row);
    setHargaJualDraft(row.harga_jual === null ? "" : String(row.harga_jual));
    setOverrideEnabled(row.trade_in_override !== null);
    setOverrideDraft(
      row.trade_in_override !== null ? String(row.trade_in_override) : "",
    );
  };

  const handleSaveRow = async () => {
    if (!editing) return;
    const hargaJual = hargaJualDraft.trim() === "" ? null : Number(hargaJualDraft.replace(/\D/g, ""));
    if (hargaJual !== null && (!Number.isFinite(hargaJual) || hargaJual <= 0)) {
      toast({ title: "Harga jual tidak valid", variant: "destructive" });
      return;
    }
    let override: number | null = null;
    if (overrideEnabled) {
      const nominal = Number(overrideDraft.replace(/\D/g, ""));
      if (!Number.isFinite(nominal) || nominal < 0) {
        toast({ title: "Nilai trade-in manual tidak valid", variant: "destructive" });
        return;
      }
      override = nominal;
    }

    setSavingRow(true);
    try {
      const { error: err } = await supabase
        .from("trade_in_price_master")
        .update({ harga_jual: hargaJual, trade_in_override: override })
        .eq("id", editing.id);
      if (err) throw err;
      toast({ title: "Harga berhasil disimpan" });
      setEditing(null);
      fetchRows();
    } catch (e: unknown) {
      toast({
        title: "Gagal menyimpan harga",
        description: e instanceof Error ? e.message : "Terjadi kesalahan",
        variant: "destructive",
      });
    } finally {
      setSavingRow(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const renderSkeleton = () =>
    Array.from({ length: 8 }).map((_, i) => (
      <TableRow key={i}>
        {Array.from({ length: 5 }).map((_, j) => (
          <TableCell key={j}>
            <Skeleton className="h-4 w-full" />
          </TableCell>
        ))}
      </TableRow>
    ));

  return (
    <DashboardLayout pageTitle="Harga Produk">
      <div className="pb-20">
        {/* ── Sticky: header + filter ── */}
        <div
          ref={filterBarRef}
          className="sticky top-16 z-20 bg-background -mx-4 sm:-mx-6 px-4 sm:px-6 border-b border-border"
        >
          <div className="pt-3 pb-2">
            <PageHeader
              title="Harga Produk"
              subtitle="Master harga jual dan harga trade-in per seri, storage, dan tipe unit"
            />
          </div>

          <div className="hidden lg:flex flex-wrap gap-3 pb-2">
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Cari seri..."
                className="pl-9 h-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select value={filterTipe} onValueChange={setFilterTipe}>
              <SelectTrigger className="h-9 w-48">
                <SelectValue placeholder="Tipe Unit" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Tipe</SelectItem>
                <SelectItem value="ibox">{TIPE_LABELS.ibox}</SelectItem>
                <SelectItem value="bc">{TIPE_LABELS.bc}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex lg:hidden gap-2 pb-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Cari seri..."
                className="pl-9 h-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="w-40 shrink-0">
              <Select value={filterTipe} onValueChange={setFilterTipe}>
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="Tipe" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Tipe</SelectItem>
                  <SelectItem value="ibox">{TIPE_LABELS.ibox}</SelectItem>
                  <SelectItem value="bc">{TIPE_LABELS.bc}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {/* ── Rasio trade-in ──
            Nilainya hanya ditampilkan di sini karena dipakai menghitung kolom
            Harga Trade In. Mengubahnya ada di "Aturan Trade-In" supaya tidak
            ada dua tempat untuk nilai yang sama. */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
          <p className="text-sm text-muted-foreground">
            Rasio harga trade-in{" "}
            <span className="font-semibold text-foreground">{formatPersen(rasio)}</span>{" "}
            dari harga jual
          </p>
          <Button
            variant="outline"
            size="sm"
            className="gap-2"
            onClick={() => navigate("/admin/pengaturan-trade-in")}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Atur di Aturan Trade-In
          </Button>
        </div>

        {/* ── Tabel ── */}
        <div className="mt-4">
          <AdminDataTable
            filterBarHeight={thTop}
            infoBar={
              <>
                <span>Menampilkan</span>
                <span className="font-semibold text-foreground">{totalCount} baris harga</span>
                <span>·</span>
                <span>rasio trade-in {formatPersen(rasio)}</span>
              </>
            }
            headerRow={
              <>
                <TableHead className="bg-muted font-bold text-sm uppercase tracking-wider text-foreground/70">Seri / Storage / Tipe</TableHead>
                <TableHead className="bg-muted font-bold text-sm uppercase tracking-wider text-foreground/70 w-36 text-right">Harga Jual</TableHead>
                <TableHead className="bg-muted font-bold text-sm uppercase tracking-wider text-foreground/70 w-40 text-right">Harga Trade In</TableHead>
                <TableHead className="bg-muted w-12" />
              </>
            }
          >
            {loading ? renderSkeleton() : error ? (
              <TableRow>
                <TableCell colSpan={4}>
                  <EmptyState
                    icon={AlertCircle}
                    title="Gagal memuat data"
                    description={error ?? undefined}
                    action={
                      <Button size="sm" variant="outline" onClick={fetchRows}>
                        Coba Lagi
                      </Button>
                    }
                  />
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4}>
                  <EmptyState
                    icon={PackageOpen}
                    title={debouncedSearch || filterTipe !== "all" ? "Tidak ada harga yang cocok" : "Belum ada data harga"}
                    description={
                      debouncedSearch || filterTipe !== "all"
                        ? "Coba ubah filter atau kata kunci pencarian"
                        : "Isi master harga dari sheet Harga Ambil"
                    }
                  />
                </TableCell>
              </TableRow>
            ) : (
              rows.map((r) => {
                const tradeIn = hitungTradeIn(r.harga_jual, r.trade_in_override, rasio);
                const manual = r.trade_in_override !== null;
                return (
                  <TableRow key={r.id} className="border-b border-border hover:bg-muted/30 transition-colors">
                    <TableCell className="text-sm">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-foreground">
                          {r.seri} {r.storage} {TIPE_LABELS[r.tipe] ?? r.tipe}
                        </span>
                        {r.source === "master" && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-violet-100 text-violet-700 border border-violet-200 dark:bg-violet-900/40 dark:text-violet-300 dark:border-violet-700">
                            {SOURCE_LABELS.master}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right text-sm font-medium tabular-nums">
                      {r.harga_jual === null ? (
                        <span className="text-xs text-muted-foreground italic">belum diisi</span>
                      ) : (
                        formatRupiah(r.harga_jual)
                      )}
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      <span className="font-semibold text-foreground">{formatRupiah(tradeIn)}</span>
                      {manual && (
                        <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-700 border border-amber-200 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-700">
                          manual
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="w-12">
                      {canEdit && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="w-8 h-8"
                          title="Edit harga"
                          onClick={() => openEditor(r)}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </AdminDataTable>
        </div>

        {!loading && totalCount > 0 && (
          <TablePagination
            page={page}
            totalPages={totalPages}
            totalCount={totalCount}
            pageSize={pageSize}
            pageSizeOptions={PAGE_SIZE_OPTIONS}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="baris"
          />
        )}
      </div>

      {/* ── Editor harga ── */}
      <Sheet open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <SheetContent className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Edit Harga Produk</SheetTitle>
            <SheetDescription>
              {editing ? `${editing.seri} · ${editing.storage} · ${TIPE_LABELS[editing.tipe] ?? editing.tipe}` : ""}
            </SheetDescription>
          </SheetHeader>

          {editing && (
            <div className="space-y-4 px-4 pb-6">
              <div className="space-y-1">
                <label className="text-sm font-medium text-foreground">Harga Jual (Rp)</label>
                <Input
                  inputMode="numeric"
                  value={hargaJualDraft}
                  onChange={(e) => setHargaJualDraft(e.target.value.replace(/\D/g, ""))}
                />
              </div>

              <Separator />

              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="override"
                    checked={overrideEnabled}
                    onCheckedChange={(c) => setOverrideEnabled(c === true)}
                  />
                  <label htmlFor="override" className="text-sm font-medium text-foreground">
                    Harga trade-in manual
                  </label>
                </div>
                <p className="text-xs text-muted-foreground">
                  Jika tidak dicentang, harga trade-in dihitung otomatis dari rasio{" "}
                  {formatPersen(rasio)}.
                </p>
                {overrideEnabled && (
                  <Input
                    inputMode="numeric"
                    placeholder="Nominal rupiah"
                    value={overrideDraft}
                    onChange={(e) => setOverrideDraft(e.target.value.replace(/\D/g, ""))}
                  />
                )}
                <p className="text-xs text-muted-foreground">
                  Otomatis saat ini:{" "}
                  <span className="font-semibold text-foreground">
                    {formatRupiah(
                      hitungTradeIn(
                        hargaJualDraft.trim() === "" ? null : Number(hargaJualDraft),
                        null,
                        rasio,
                      ),
                    )}
                  </span>
                </p>
              </div>

              <div className="flex gap-2 pt-2">
                <Button
                  className="flex-1 gap-2"
                  onClick={handleSaveRow}
                  disabled={savingRow}
                >
                  {savingRow ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  Simpan
                </Button>
                <Button variant="outline" onClick={() => setEditing(null)} disabled={savingRow}>
                  Batal
                </Button>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </DashboardLayout>
  );
}
