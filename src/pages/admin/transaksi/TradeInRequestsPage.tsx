import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  TRADE_IN_AUDIO_ITEMS,
  TRADE_IN_GROUPS,
  TRADE_IN_SENSOR_ITEMS,
} from "@/components/trade-in/questionnaire";
import {
  listTradeInRequests,
  updateTradeInRequestStatus,
  type TradeInRequestStatus,
} from "@/integrations/supabase/trade-in";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  AlertTriangle,
  Loader2,
  MessageCircle,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Smartphone,
} from "lucide-react";

const STATUS_META: Record<
  TradeInRequestStatus,
  { label: string; className: string }
> = {
  pending: {
    label: "Baru",
    className: "bg-info-bg text-info border-info/30",
  },
  in_review: {
    label: "Ditinjau",
    className: "bg-warning-bg text-warning border-warning/30",
  },
  contacted: {
    label: "Sudah Dihubungi",
    className: "bg-warning-bg text-warning border-warning/30",
  },
  approved: {
    label: "Disetujui",
    className: "bg-success-bg text-success border-success/30",
  },
  rejected: {
    label: "Ditolak",
    className: "bg-error-bg text-error border-error/30",
  },
  cancelled: {
    label: "Dibatalkan",
    className: "bg-muted text-muted-foreground border-border",
  },
};

const STATUS_OPTIONS: TradeInRequestStatus[] = [
  "pending",
  "in_review",
  "contacted",
  "approved",
  "rejected",
  "cancelled",
];

interface RequestRow {
  id: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  product_type: string;
  purpose: string | null;
  warranty_type: string | null;
  model: string;
  has_original_box: boolean | null;
  imei1: string | null;
  imei2: string | null;
  icloud_status: string | null;
  battery_health: number | null;
  notes: string | null;
  answers: Record<string, string | string[]>;
  findings: { label: string }[];
  finding_count: number;
  status: TradeInRequestStatus;
  created_at: string;
  estimate_status: string | null;
  estimate_amount: number | null;
  estimate_range_low: number | null;
  estimate_range_high: number | null;
  physical_grade: string | null;
  battery_is_original: boolean | null;
  has_original_charger: boolean | null;
  warranty_active: boolean | null;
  bought_at_ivalora: boolean | null;
  device_turns_on: boolean | null;
}

/** Format rupiah untuk estimasi harga trade-in. */
function rupiah(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  return `Rp ${Math.round(value).toLocaleString("id-ID")}`;
}

/** Label status unit dari form trade-in (bukan garansi unit yang kami jual). */
const TRADE_IN_TYPE_LABELS: Record<string, string> = {
  id: "Resmi Indonesia",
  bc: "Resmi Bea Cukai",
  inter: "Inter / lainnya",
};

/** Label grade fisik A-E. */
const GRADE_LABELS: Record<string, string> = {
  A: "A — Mulus / No Minus",
  B: "B — Bekas Ringan",
  C: "C — Bekas Normal",
  D: "D — Bekas Berat",
  E: "E — Rusak / Crack",
};

/** Label tujuan trade-in untuk ditampilkan di tabel & detail. */
const PURPOSE_LABELS: Record<string, string> = {
  tukar_tambah: "Tukar Tambah",
  jual_putus: "Jual Putus",
};

const ALL_ITEMS = [
  ...TRADE_IN_GROUPS,
  ...TRADE_IN_SENSOR_ITEMS,
  ...TRADE_IN_AUDIO_ITEMS,
];

export default function TradeInRequestsPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [detail, setDetail] = useState<RequestRow | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listTradeInRequests(
        filter === "all" ? undefined : (filter as TradeInRequestStatus),
      );
      setRows(data as unknown as RequestRow[]);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal memuat data Trade-In",
      );
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (row) =>
        row.customer_name.toLowerCase().includes(q) ||
        row.customer_phone.toLowerCase().includes(q) ||
        row.model.toLowerCase().includes(q),
    );
  }, [rows, query]);

  const changeStatus = async (id: string, status: TradeInRequestStatus) => {
    setSaving(true);
    try {
      await updateTradeInRequestStatus(id, status);
      setRows((prev) =>
        prev.map((row) => (row.id === id ? { ...row, status } : row)),
      );
      setDetail((prev) => (prev && prev.id === id ? { ...prev, status } : prev));
      toast.success("Status Trade-In diperbarui");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal memperbarui status",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout pageTitle="Permintaan Trade-In">
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Permintaan Trade-In</h1>
            <p className="text-sm text-muted-foreground">
              Pengajuan pengecekan unit dari halaman Trade-In publik. Tim toko
              menghubungi customer lewat WhatsApp untuk menjadwalkan pengecekan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => navigate("/admin/pengaturan-trade-in")} className="gap-2">
              <SlidersHorizontal className="h-4 w-4" />
              Aturan Trade-In
            </Button>
            <Button variant="outline" onClick={load} disabled={loading} className="gap-2">
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              Muat ulang
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama, WhatsApp, atau model"
              className="w-72 pl-9"
            />
          </div>
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua status</SelectItem>
              {STATUS_OPTIONS.map((status) => (
                <SelectItem key={status} value={status}>
                  {STATUS_META[status].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-sm text-muted-foreground">
            {visible.length} permintaan
          </span>
        </div>

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Unit</th>
                <th className="px-4 py-3 font-medium">Tujuan</th>
                <th className="px-4 py-3 font-medium">Kondisi</th>
                <th className="px-4 py-3 font-medium">Estimasi harga</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Dikirim</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                  </td>
                </tr>
              )}
              {!loading && visible.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                    Belum ada permintaan Trade-In.
                  </td>
                </tr>
              )}
              {!loading &&
                visible.map((row) => (
                  <tr key={row.id} className="hover:bg-muted/40">
                    <td className="px-4 py-3">
                      <p className="font-medium">{row.customer_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {row.customer_phone}
                      </p>
                    </td>                    <td className="px-4 py-3">
                      <p className="font-medium">{row.model}</p>
                      <p className="text-xs text-muted-foreground">
                        {TRADE_IN_TYPE_LABELS[row.warranty_type ?? ""] ??
                          row.warranty_type ?? "-"}
                        {row.battery_health ? ` · Baterai ${row.battery_health}%` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {PURPOSE_LABELS[row.purpose ?? ""] ?? "-"}
                    </td>
                    <td className="px-4 py-3">
                      {row.finding_count > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-warning/30 bg-warning-bg px-2 py-0.5 text-xs font-medium text-warning">
                          <AlertTriangle className="h-3 w-3" />
                          Minus ({row.finding_count})
                        </span>
                      ) : (
                        <span className="rounded-full border border-success/30 bg-success-bg px-2 py-0.5 text-xs font-medium text-success">
                          No Minus
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {row.estimate_amount ? (
                        <>
                          <p className="font-medium">
                            {rupiah(row.estimate_amount)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {row.estimate_status}
                          </p>
                        </>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          {row.estimate_status ?? "-"}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "inline-block rounded-full border px-2 py-0.5 text-xs font-medium",
                          STATUS_META[row.status]?.className,
                        )}
                      >
                        {STATUS_META[row.status]?.label ?? row.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {new Date(row.created_at).toLocaleString("id-ID")}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="outline" size="sm" onClick={() => setDetail(row)}>
                        Detail
                      </Button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      <Dialog open={!!detail} onOpenChange={(open) => !open && setDetail(null)}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Detail permintaan Trade-In</DialogTitle>
          </DialogHeader>
          {detail && (
            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <Detail label="Nama" value={detail.customer_name} />
                <Detail
                  label="WhatsApp"
                  value={
                    <a
                      href={`https://wa.me/${detail.customer_phone.replace(/^0/, "62")}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-primary hover:underline"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      {detail.customer_phone}
                    </a>
                  }
                />
                <Detail label="Email" value={detail.customer_email ?? "-"} />
                <Detail label="Model" value={detail.model} />
                <Detail
                  label="Tujuan"
                  value={PURPOSE_LABELS[detail.purpose ?? ""] ?? "-"}
                />
                <Detail
                  label="Status unit"
                  value={
                    TRADE_IN_TYPE_LABELS[detail.warranty_type ?? ""] ??
                    detail.warranty_type ?? "-"
                  }
                />
                <Detail
                  label="Kesehatan baterai"
                  value={
                    detail.battery_health ? `${detail.battery_health}%` : "-"
                  }
                />
                <Detail
                  label="Dus resmi"
                  value={
                    detail.has_original_box === null
                      ? "-"
                      : detail.has_original_box
                        ? "Ya"
                        : "Tidak"
                  }
                />
                <Detail
                  label="Charger original"
                  value={
                    detail.has_original_charger === null
                      ? "-"
                      : detail.has_original_charger
                        ? "Ya"
                        : "Tidak"
                  }
                />
                <Detail
                  label="Garansi masih aktif"
                  value={
                    detail.warranty_active === null
                      ? "-"
                      : detail.warranty_active
                        ? "Ya"
                        : "Tidak"
                  }
                />
                <Detail
                  label="Baterai original"
                  value={
                    detail.battery_is_original === null
                      ? "-"
                      : detail.battery_is_original
                        ? "Ya"
                        : "Tidak"
                  }
                />
                <Detail
                  label="Unit menyala normal"
                  value={
                    detail.device_turns_on === null
                      ? "-"
                      : detail.device_turns_on
                        ? "Ya"
                        : "Tidak"
                  }
                />
                <Detail
                  label="Grade fisik"
                  value={GRADE_LABELS[detail.physical_grade ?? ""] ?? "-"}
                />
                <Detail
                  label="Dulu dibeli di Ivalora"
                  value={
                    detail.bought_at_ivalora === null
                      ? "-"
                      : detail.bought_at_ivalora
                        ? "Ya"
                        : "Tidak"
                  }
                />
                <Detail
                  label="Estimasi harga"
                  value={
                    detail.estimate_amount
                      ? `${rupiah(detail.estimate_amount)} (${detail.estimate_status})`
                      : (detail.estimate_status ?? "-")
                  }
                />
                <Detail
                  label="Akses iCloud"
                  value={
                    detail.icloud_status === "ya"
                      ? "Bisa logout & reset"
                      : detail.icloud_status === "tidak"
                        ? "Tidak bisa logout"
                        : "-"
                  }
                />
                {detail.imei1 && <Detail label="IMEI 1" value={detail.imei1} />}
                {detail.imei2 && <Detail label="IMEI 2" value={detail.imei2} />}
              </div>

              <div>
                <p className="mb-2 text-sm font-semibold">Jawaban checklist</p>
                <div className="space-y-2">
                  {ALL_ITEMS.map((item) => {
                    const answer = detail.answers?.[item.id];
                    if (!answer) return null;
                    const selected = Array.isArray(answer) ? answer : [answer];
                    const labels = selected
                      .map(
                        (value) =>
                          item.options.find((o) => o.value === value)?.label ??
                          value,
                      )
                      .join(", ");
                    return (
                      <div
                        key={item.id}
                        className="flex items-start justify-between gap-4 border-b border-border py-1.5 text-sm last:border-0"
                      >
                        <span className="text-muted-foreground">{item.title}</span>
                        <span className="text-right font-medium">{labels}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {detail.notes && (
                <div>
                  <p className="mb-1 text-sm font-semibold">Catatan customer</p>
                  <p className="rounded-lg bg-muted px-3 py-2 text-sm">{detail.notes}</p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
                <span className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Smartphone className="h-4 w-4" />
                  Ubah status:
                </span>
                <Select
                  value={detail.status}
                  onValueChange={(value) =>
                    changeStatus(detail.id, value as TradeInRequestStatus)
                  }
                  disabled={saving}
                >
                  <SelectTrigger className="w-52">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_OPTIONS.map((status) => (
                      <SelectItem key={status} value={status}>
                        {STATUS_META[status].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm font-medium">{value}</p>
    </div>
  );
}
