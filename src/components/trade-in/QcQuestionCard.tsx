import { Check, CircleDot, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface QcCardOption {
  value: string;
  label: string;
  /** penjelasan singkat opsi */
  note?: string;
  /** kalimat konfirmasi yang tampil saat opsi dipilih */
  confirm?: string;
}

/** Opsi yang menandakan kerusakan berat. */
const SEVERE_VALUES = new Set(["cr", "off", "bad", "many"]);

/**
 * Tingkat severity opsi: 0 normal, 1 minor, 2 mayor.
 * Menentukan warna pil terpilih.
 */
export function optionSeverity(value: string): 0 | 1 | 2 {
  if (value === "ok") return 0;
  return SEVERE_VALUES.has(value) ? 2 : 1;
}

/** Pil terpilih — hijau untuk normal, amber untuk minor, merah untuk mayor. */
const PILL_SELECTED = {
  0: "bg-success-bg text-success border-success",
  1: "bg-warning-bg text-warning-foreground border-warning",
  2: "bg-error-bg text-destructive border-destructive",
} as const;

/** Aksen kiri + warna ikon kartu, mengikuti status butir. */
const ITEM_STATE = {
  idle: { accent: "border-l-border", icon: "bg-muted text-muted-foreground" },
  ok: { accent: "border-l-success", icon: "bg-success-bg text-success" },
  warn: { accent: "border-l-warning", icon: "bg-warning-bg text-warning-foreground" },
  bad: { accent: "border-l-destructive", icon: "bg-error-bg text-destructive" },
} as const;

interface QcQuestionCardProps {
  /** id pertanyaan, dipakai untuk ikon dan penanda gulir otomatis */
  id: string;
  title: string;
  /** petunjuk singkat di bawah judul */
  hint: string;
  icon?: LucideIcon;
  options: QcCardOption[];
  /** nilai yang sedang terpilih */
  selected: string[];
  /** boleh pilih lebih dari satu */
  multiple?: boolean;
  /**_override_ pemetaan nilai -> tingkat severity */
  severityOf?: (value: string) => 0 | 1 | 2;
  onChange: (value: string) => void;
  /** dipanggil saat kursor masuk/keluar sebuah opsi */
  onPreview?: (value: string | null) => void;
  /** isi tambahan di bawah pilihan (mis. kolom isian) */
  children?: React.ReactNode;
}

/**
 * Satu butir pemeriksaan QC: ikon di kiri, judul + petunjuk, lalu pilihan
 * berbentuk pil. Tampilannya mengikuti daftar QC admin supaya customer dan
 * teknisi membaca butir yang sama dengan visual yang sama.
 */
export function QcQuestionCard({
  id,
  title,
  hint,
  icon,
  options,
  selected,
  multiple,
  severityOf = optionSeverity,
  onChange,
  onPreview,
  children,
}: QcQuestionCardProps) {
  const Icon = icon ?? CircleDot;
  const active = options.filter((option) => selected.includes(option.value));
  const maxSeverity = active.reduce(
    (acc, option) => Math.max(acc, severityOf(option.value)),
    0,
  );
  const state =
    active.length === 0
      ? ITEM_STATE.idle
      : maxSeverity === 2
        ? ITEM_STATE.bad
        : maxSeverity === 1
          ? ITEM_STATE.warn
          : ITEM_STATE.ok;

  const notes = active.map((option) => option.note).filter(Boolean);
  const confirms = active.map((option) => option.confirm).filter(Boolean);

  return (
    <fieldset
      id={`qc-${id}`}
      data-qc-question={id}
      data-qc-multiple={multiple ? "true" : "false"}
      className="scroll-mt-32"
    >
      <legend className="sr-only">{title}</legend>
      <div
        className={cn(
          "grid grid-cols-[36px_1fr] gap-3 rounded-lg border border-l-[3px] border-border bg-background p-3 transition-colors",
          state.accent,
        )}
      >
        <div className={cn("grid h-9 w-9 place-items-center rounded-lg", state.icon)}>
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="text-[15px] font-semibold text-foreground">{title}</p>
          <p className="mb-2 mt-1 text-sm leading-relaxed text-muted-foreground">{hint}</p>
          <div className="flex flex-wrap gap-1.5">
            {options.map((option) => {
              const isActive = selected.includes(option.value);
              const severity = severityOf(option.value);
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => onChange(option.value)}
                  onMouseEnter={() => onPreview?.(option.value)}
                  onMouseLeave={() => onPreview?.(null)}
                  onFocus={() => onPreview?.(option.value)}
                  onBlur={() => onPreview?.(null)}
                  className={cn(
                    "min-h-8 rounded-lg border px-3 py-1 text-xs font-medium transition-colors",
                    isActive
                      ? PILL_SELECTED[severity]
                      : "border-border bg-card text-muted-foreground hover:border-foreground/40 hover:text-foreground",
                  )}
                >
                  {isActive && severity === 0 && (
                    <Check className="mr-1 inline h-3 w-3" />
                  )}
                  {option.label}
                </button>
              );
            })}
          </div>
          {notes.length > 0 && (
            <div className="mt-2 space-y-0.5 text-xs leading-relaxed text-muted-foreground">
              {notes.map((note, index) => (
                <p key={index}>{note}</p>
              ))}
            </div>
          )}
          {confirms.length > 0 && (
            <div className="mt-1.5 space-y-1">
              {confirms.map((confirm, index) => (
                <p
                  key={index}
                  className="rounded-md bg-info-bg px-2.5 py-1.5 text-xs text-foreground"
                >
                  {confirm}
                </p>
              ))}
            </div>
          )}
          {children}
        </div>
      </div>
    </fieldset>
  );
}
