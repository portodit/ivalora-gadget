import {
  AlertTriangle,
  BatteryCharging,
  Camera,
  Check,
  CheckCircle2,
  CircleDot,
  ClipboardCheck,
  Copy,
  CreditCard,
  Flashlight,
  Gauge,
  Mic,
  MonitorSmartphone,
  Nfc,
  Radio,
  RotateCcw,
  Scan,
  ScanFace,
  Smartphone,
  Sun,
  Vibrate,
  Volume2,
  Wifi,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  evaluateQc,
  fillEmptyWithNormal,
  toggleQcOption,
  type QcItem,
  type QcValue,
} from "@/lib/admin/produk/qc-checklist";

const ITEM_ICONS: Record<string, LucideIcon> = {
  k: Smartphone,
  f: MonitorSmartphone,
  t: CircleDot,
  p: Zap,
  s: CreditCard,
  fid: ScanFace,
  prx: Radio,
  tt: Sun,
  gy: Gauge,
  ld: Scan,
  cm: Camera,
  fl: Flashlight,
  sp: Volume2,
  mc: Mic,
  vb: Vibrate,
  nf: Nfc,
  wf: Wifi,
};

/** Pil status — mengikuti bentuk badge di mockup (pil, 12px semibold). */
const BADGE = {
  base: "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold",
  muted: "bg-muted text-muted-foreground",
  ok: "bg-success-bg text-success",
  mn: "bg-warning-bg text-warning-foreground",
} as const;

/** Opsi QC terpilih — hijau untuk Normal, amber untuk minor, merah untuk mayor. */
const PILL_SELECTED = {
  0: "bg-success-bg text-success border-success",
  1: "bg-warning-bg text-warning-foreground border-warning",
  2: "bg-error-bg text-destructive border-destructive",
} as const;

/** Aksen kiri + warna ikon kartu butir, mengikuti status butir. */
const ITEM_STATE = {
  idle: { accent: "border-l-border", icon: "bg-muted text-muted-foreground" },
  ok: { accent: "border-l-success", icon: "bg-success-bg text-success" },
  warn: { accent: "border-l-warning", icon: "bg-warning-bg text-warning-foreground" },
  bad: { accent: "border-l-destructive", icon: "bg-error-bg text-destructive" },
} as const;

interface QcChecklistProps {
  items: QcItem[];
  value: QcValue;
  onChange: (value: QcValue) => void;
  /** Bulk: tampilkan tombol salin hasil ke unit yang belum diisi. */
  onCopyToEmpty?: () => void;
  className?: string;
}

export function QcChecklist({
  items,
  value,
  onChange,
  onCopyToEmpty,
  className,
}: QcChecklistProps) {
  const evaluation = evaluateQc(items, value);
  const percent = evaluation.total > 0 ? (evaluation.done / evaluation.total) * 100 : 0;

  const barColor = !evaluation.complete
    ? "hsl(var(--muted-foreground))"
    : evaluation.findings.length > 0
      ? "hsl(var(--warning))"
      : "hsl(var(--success))";

  return (
    <div className={cn("space-y-4", className)}>
      {/* ── Judul & status ─────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-foreground">
          Daftar QC (Quality Control)
        </h2>
        {evaluation.complete ? (
          evaluation.findings.length > 0 ? (
            <span className={cn(BADGE.base, BADGE.mn)}>Minus · {evaluation.findings.length} temuan</span>
          ) : (
            <span className={cn(BADGE.base, BADGE.ok)}>No Minus</span>
          )
        ) : (
          <span className={cn(BADGE.base, BADGE.muted)}>
            QC belum lengkap · {evaluation.done}/{evaluation.total}
          </span>
        )}
      </div>

      {/* ── Keterangan unit ───────────────────────────────────── */}
      <p className="text-xs text-muted-foreground">
        Periksa unit secara langsung, lalu pilih hasil pada setiap butir pemeriksaan. Kondisi unit
        (No Minus atau Minus) <span className="font-semibold text-foreground">ditentukan otomatis</span>{" "}
        berdasarkan hasil QC.
      </p>

      {/* ── Progress ───────────────────────────────────────────── */}
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full transition-all duration-200"
          style={{ width: `${percent}%`, backgroundColor: barColor }}
        />
      </div>

      {/* ── Aksi cepat ─────────────────────────────────────────── */}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-9 gap-1.5 rounded-lg px-3.5 text-[13px] font-medium"
          onClick={() => onChange(fillEmptyWithNormal(items, value))}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          Isi semua butir yang kosong sebagai Normal
        </Button>
        {onCopyToEmpty && (
          <Button
            type="button"
            variant="outline"
            className="h-9 gap-1.5 rounded-lg px-3.5 text-[13px] font-medium"
            onClick={onCopyToEmpty}
          >
            <Copy className="h-3.5 w-3.5" />
            Salin hasil QC ini ke unit yang belum diisi
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          className="h-9 gap-1.5 rounded-lg px-3.5 text-[13px] font-medium text-muted-foreground"
          onClick={() => onChange({ results: {}, batteryHealth: "", notes: value.notes })}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Atur ulang
        </Button>
      </div>

      {/* ── Temuan ─────────────────────────────────────────────── */}
      {evaluation.findings.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {evaluation.findings.map((finding, i) => (
            <span
              key={`${finding}-${i}`}
              className="rounded-md border border-warning/35 bg-warning-bg px-2.5 py-0.5 text-xs font-medium text-warning-foreground"
            >
              {finding}
            </span>
          ))}
        </div>
      )}

      {/* ── Butir per seksi ─────────────────────────────────────── */}
      {Array.from(new Set(items.map((i) => i.section))).map((section) => {
        const sectionItems = items.filter((i) => i.section === section);
        const sectionDone = sectionItems.filter((i) => (value.results[i.id] ?? []).length > 0).length;

        return (
          <div key={section} className="mt-4 border-t border-border pt-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-foreground">
                {section}
              </h3>
              <span className="text-xs font-medium text-muted-foreground">
                {sectionDone}/{sectionItems.length}
              </span>
            </div>

            <div className="mt-2 space-y-2">
              {sectionItems.map((item) => {
                const Icon = ITEM_ICONS[item.id] ?? CircleDot;
                const selected = value.results[item.id] ?? [];
                const maxSeverity = selected.reduce(
                  (acc, index) => Math.max(acc, item.options[index]?.severity ?? 0),
                  0,
                );
                const state =
                  selected.length === 0
                    ? ITEM_STATE.idle
                    : maxSeverity === 2
                      ? ITEM_STATE.bad
                      : maxSeverity === 1
                        ? ITEM_STATE.warn
                        : ITEM_STATE.ok;

                return (
                  <div
                    key={item.id}
                    className={cn(
                      "grid grid-cols-[36px_1fr] gap-3 rounded-lg border border-l-[3px] border-border bg-background p-3 transition-colors",
                      state.accent,
                    )}
                  >
                    <div className={cn("grid h-9 w-9 place-items-center rounded-lg", state.icon)}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-foreground">{item.title}</p>
                      <p className="mb-2 mt-0.5 text-xs leading-relaxed text-muted-foreground">{item.hint}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {item.options.map((option, index) => {
                          const active = selected.includes(index);
                          return (
                            <button
                              key={option.label}
                              type="button"
                              onClick={() => onChange(toggleQcOption(value, item, index))}
                              className={cn(
                                "min-h-8 rounded-lg border px-3 py-1 text-xs font-medium transition-colors",
                                active
                                  ? PILL_SELECTED[option.severity]
                                  : "border-border bg-card text-muted-foreground hover:border-foreground/40 hover:text-foreground",
                              )}
                            >
                              {active && option.severity === 0 && <Check className="mr-1 inline h-3 w-3" />}
                              {option.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* ── Kesehatan baterai ───────────────────────────────────── */}
      <div className="mt-4 grid grid-cols-[36px_1fr] gap-3 rounded-lg border border-l-[3px] border-l-border border-border bg-background p-3">
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-muted text-muted-foreground">
          <BatteryCharging className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-foreground">Kesehatan baterai</p>
          <p className="mb-2 mt-0.5 text-xs leading-relaxed text-muted-foreground">
            Buka Pengaturan &gt; Baterai &gt; Kesehatan Baterai, lalu masukkan persentasenya. Nilai ini
            dicatat sebagai acuan garansi, tidak menentukan status Minus.
          </p>
          <div className="flex items-center gap-2">
            <Input
              type="number"
              min={1}
              max={100}
              value={value.batteryHealth}
              onChange={(e) => onChange({ ...value, batteryHealth: e.target.value })}
              placeholder="100"
              className="h-9 w-28 rounded-lg text-sm"
            />
            <span className="text-[13px] text-muted-foreground">%</span>
          </div>
        </div>
      </div>

      {/* ── Catatan QC ─────────────────────────────────────────── */}
      <div className="space-y-1.5 pt-1">
        <Label className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          Catatan QC
        </Label>
        <Textarea
          value={value.notes}
          onChange={(e) => onChange({ ...value, notes: e.target.value })}
          placeholder="Keterangan tambahan hasil pemeriksaan (opsional)"
          className="h-[72px] resize-none rounded-lg px-3 py-2 text-sm"
        />
      </div>
    </div>
  );
}

interface QcUnitListProps {
  units: { imei: string; evaluation: ReturnType<typeof evaluateQc> }[];
  activeIndex: number;
  onSelect: (index: number) => void;
  productLabel: string;
  /** Satu baris = satu device (satu IMEI = satu baris stok). */
  labelPrefix?: string;
  noun?: string;
}

export function QcUnitList({
  units,
  activeIndex,
  onSelect,
  productLabel,
  labelPrefix = "Unit",
  noun = "unit",
}: QcUnitListProps) {
  const done = units.filter((u) => u.evaluation.complete).length;

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-foreground">
          Daftar {noun === "device" ? "Device" : "Unit"}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {done} dari {units.length} {noun} selesai QC
        </p>
      </div>

      <div className="mt-2.5 space-y-1.5">
        {units.map((unit, index) => {
          const active = index === activeIndex;
          const { evaluation } = unit;
          return (
            <button
              key={unit.imei}
              type="button"
              onClick={() => onSelect(index)}
              className={cn(
                "flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors",
                active ? "border-primary bg-accent" : "border-border bg-card hover:bg-accent/60",
              )}
            >
              <div className="min-w-0">
                <b className="block text-xs font-medium text-muted-foreground">
                  {labelPrefix} {index + 1}
                </b>
                <span className="font-mono text-[13px] text-foreground">{unit.imei}</span>
              </div>
              {evaluation.complete ? (
                evaluation.findings.length > 0 ? (
                  <span className={cn(BADGE.base, BADGE.mn, "shrink-0 whitespace-nowrap px-2 py-0.5 text-[11px]")}>
                    Minus ({evaluation.findings.length})
                  </span>
                ) : (
                  <span className={cn(BADGE.base, BADGE.ok, "shrink-0 whitespace-nowrap px-2 py-0.5 text-[11px]")}>
                    No Minus
                  </span>
                )
              ) : (
                <span className={cn(BADGE.base, BADGE.muted, "shrink-0 whitespace-nowrap px-2 py-0.5 text-[11px]")}>
                  QC {evaluation.done}/{evaluation.total}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <p className="mt-2 text-xs text-muted-foreground">{productLabel}</p>
    </div>
  );
}
