// ── Checklist QC (Quality Control) unit stok ────────────────────────────
//
// Sumber tunggal untuk daftar butir pemeriksaan. ID butir dipakai sebagai
// kunci di `stock_unit_qc.results` (JSONB), jadi ID jangan diubah
// setelah data QC tersimpan.
//
// severity: 0 = Normal, 1 = minor, 2 = mayor
// - Unit yang punya temuan minor/mayor otomatis berstatus Minus.
// - Kesehatan baterai wajib diisi saat QC, tapi TIDAK menentukan kondisi unit
//   (hanya dicatat sebagai acuan garansi baterai).

export type QcSeverity = 0 | 1 | 2;
export type QcCondition = "no_minus" | "minus";
export type QcSeverityLabel = "minor" | "mayor";

export interface QcOption {
  label: string;
  severity: QcSeverity;
}

export interface QcItem {
  id: string;
  section: string;
  title: string;
  hint: string;
  options: QcOption[];
  /** Boleh pilih lebih dari satu opsi (selain "Normal"). */
  multi?: boolean;
  /** Hanya/unit dengan LiDAR — hanya muncul untuk seri "Pro". */
  proOnly?: boolean;
  /** Judul & petunjuk khusus untuk perangkat tanpa Face ID. */
  touchIdTitle?: string;
  touchIdHint?: string;
}

export const QC_SECTIONS = [
  "Layar dan Bodi",
  "Sensor dan Kamera",
  "Audio dan Konektivitas",
] as const;

export const BATTERY_ITEM_ID = "bat";

export const QC_ITEMS: QcItem[] = [
  // ── Layar dan Bodi ──────────────────────────────────────────
  {
    id: "k",
    section: "Layar dan Bodi",
    title: "Kondisi kaca layar",
    hint: "Lepas pelindung layar, lalu periksa pada tempat dengan pencahayaan yang baik.",
    options: [
      { label: "Mulus", severity: 0 },
      { label: "Goresan halus", severity: 1 },
      { label: "Goresan dalam, terasa pada kuku", severity: 1 },
      { label: "Retak atau pecah", severity: 2 },
    ],
  },
  {
    id: "f",
    section: "Layar dan Bodi",
    title: "Fungsi layar",
    hint: "Dapat memilih lebih dari satu. Uji dengan layar abu-abu atau putih penuh, lalu geser ikon ke seluruh area layar.",
    multi: true,
    options: [
      { label: "Normal", severity: 0 },
      { label: "Burn-in (bayangan permanen)", severity: 1 },
      { label: "Area sentuh tidak responsif", severity: 1 },
      { label: "White spot", severity: 1 },
      { label: "Garis pada layar", severity: 1 },
      { label: "Green screen", severity: 1 },
      { label: "Layar mati", severity: 2 },
    ],
  },
  {
    id: "t",
    section: "Layar dan Bodi",
    title: "Tombol fisik",
    hint: "Periksa tombol power, volume atas, volume bawah, dan silent.",
    options: [
      { label: "Normal", severity: 0 },
      { label: "Keras, tetapi masih berfungsi", severity: 1 },
      { label: "Tidak berfungsi", severity: 2 },
    ],
  },
  {
    id: "p",
    section: "Layar dan Bodi",
    title: "Port pengisian daya",
    hint: "Sambungkan pengisi daya, lalu pastikan proses pengisian berlangsung stabil.",
    options: [
      { label: "Normal", severity: 0 },
      { label: "Tidak stabil", severity: 1 },
      { label: "Tidak berfungsi", severity: 2 },
    ],
  },
  {
    id: "s",
    section: "Layar dan Bodi",
    title: "Pembacaan SIM",
    hint: "Pasang kartu SIM, lalu pastikan sinyal operator terdeteksi.",
    options: [
      { label: "Normal", severity: 0 },
      { label: "Bermasalah", severity: 2 },
    ],
  },

  // ── Sensor dan Kamera ───────────────────────────────────────
  {
    id: "fid",
    section: "Sensor dan Kamera",
    title: "Face ID",
    hint: "Buka Pengaturan > Face ID & Kode Sandi, lalu uji pembukaan kunci dengan wajah.",
    touchIdTitle: "Touch ID",
    touchIdHint: "Uji pembukaan kunci menggunakan sidik jari pada tombol Home.",
    options: [
      { label: "Normal", severity: 0 },
      { label: "Gagal atau tidak tersedia", severity: 2 },
    ],
  },
  {
    id: "prx",
    section: "Sensor dan Kamera",
    title: "Sensor jarak",
    hint: "Lakukan panggilan dan dekatkan unit ke telinga. Layar harus mati secara otomatis.",
    options: [
      { label: "Normal", severity: 0 },
      { label: "Bermasalah", severity: 1 },
    ],
  },
  {
    id: "tt",
    section: "Sensor dan Kamera",
    title: "True Tone",
    hint: "Buka Pengaturan > Layar & Kecerahan. True Tone harus dapat diaktifkan.",
    options: [
      { label: "Normal", severity: 0 },
      { label: "Tidak tersedia atau bermasalah", severity: 1 },
    ],
  },
  {
    id: "gy",
    section: "Sensor dan Kamera",
    title: "Gyroscope",
    hint: "Buka aplikasi Kompas atau Pengukur, lalu putar unit. Tampilan harus mengikuti arah putaran.",
    options: [
      { label: "Normal", severity: 0 },
      { label: "Bermasalah", severity: 1 },
    ],
  },
  {
    id: "ld",
    section: "Sensor dan Kamera",
    title: "LiDAR",
    hint: "Buka aplikasi Pengukur dan arahkan ke permukaan. Titik pengukuran harus muncul dengan cepat.",
    proOnly: true,
    options: [
      { label: "Normal", severity: 0 },
      { label: "Bermasalah", severity: 1 },
    ],
  },
  {
    id: "cm",
    section: "Sensor dan Kamera",
    title: "Kamera",
    hint: "Uji kamera depan dan belakang pada seluruh lensa: foto, video, dan fokus.",
    options: [
      { label: "Normal", severity: 0 },
      { label: "Blur atau tidak dapat fokus", severity: 1 },
      { label: "Jamur atau bekas laser pada lensa", severity: 1 },
      { label: "Gambar bergetar", severity: 1 },
      { label: "Tidak menyala atau lensa pecah", severity: 2 },
    ],
  },
  {
    id: "fl",
    section: "Sensor dan Kamera",
    title: "Flash dan senter",
    hint: "Nyalakan senter melalui Pusat Kontrol, lalu uji flash saat memotret.",
    options: [
      { label: "Normal", severity: 0 },
      { label: "Menyala, tingkat terang tidak dapat diatur", severity: 1 },
      { label: "Tidak menyala", severity: 2 },
    ],
  },

  // ── Audio dan Konektivitas ──────────────────────────────────
  {
    id: "sp",
    section: "Audio dan Konektivitas",
    title: "Speaker",
    hint: "Putar musik atau video pada volume sedang, lalu periksa kualitas suara.",
    options: [
      { label: "Normal", severity: 0 },
      { label: "Pecah atau pelan", severity: 1 },
      { label: "Mati", severity: 2 },
    ],
  },
  {
    id: "mc",
    section: "Audio dan Konektivitas",
    title: "Mikrofon",
    hint: "Rekam suara pada aplikasi Memo Suara, lalu putar kembali.",
    options: [
      { label: "Normal", severity: 0 },
      { label: "Pelan atau terputus-putus", severity: 1 },
      { label: "Mati", severity: 2 },
    ],
  },
  {
    id: "vb",
    section: "Audio dan Konektivitas",
    title: "Getar",
    hint: "Geser tombol silent. Unit harus bergetar.",
    options: [
      { label: "Normal", severity: 0 },
      { label: "Lemah", severity: 1 },
      { label: "Mati", severity: 2 },
    ],
  },
  {
    id: "nf",
    section: "Audio dan Konektivitas",
    title: "NFC",
    hint: "Uji melalui Apple Pay atau pembacaan kartu NFC.",
    options: [
      { label: "Normal", severity: 0 },
      { label: "Bermasalah", severity: 1 },
    ],
  },
  {
    id: "wf",
    section: "Audio dan Konektivitas",
    title: "Wi-Fi dan Bluetooth",
    hint: "Hubungkan ke jaringan Wi-Fi, lalu pasangkan satu perangkat Bluetooth.",
    options: [
      { label: "Normal", severity: 0 },
      { label: "Bermasalah", severity: 1 },
    ],
  },
];

export interface QcValue {
  /** Butir id → indeks opsi yang dipilih. */
  results: Record<string, number[]>;
  /** Persentase kesehatan baterai (1–100). */
  batteryHealth: string;
  notes: string;
}

export function emptyQcValue(): QcValue {
  return { results: {}, batteryHealth: "", notes: "" };
}

export function isProSeries(series: string): boolean {
  return /\bpro\b/i.test(series);
}

/** iPhone 5–8 & SE pertama pakai Touch ID, bukan Face ID. */
export function hasTouchId(series: string): boolean {
  return /^iPhone\s*(SE\b|[5-8]\b)/i.test(series.trim());
}

/** Butir QC yang berlaku untuk produk ini (LiDAR hanya seri Pro, dst). */
export function getVisibleQcItems(series: string): QcItem[] {
  const pro = isProSeries(series);
  const touchId = hasTouchId(series);
  return QC_ITEMS.filter((item) => !item.proOnly || pro).map((item) =>
    touchId && item.touchIdTitle
      ? { ...item, title: item.touchIdTitle, hint: item.touchIdHint ?? item.hint }
      : item,
  );
}

export interface QcEvaluation {
  /** Jumlah butir yang sudah terisi (termasuk baterai). */
  done: number;
  /** Total butir yang harus diperiksa (butir + baterai). */
  total: number;
  complete: boolean;
  /** Daftar temuan, format "Judul butir: opsi". */
  findings: string[];
  condition: QcCondition;
  severity: QcSeverityLabel | null;
}

export function evaluateQc(items: QcItem[], value: QcValue): QcEvaluation {
  const findings: string[] = [];
  let maxSeverity: QcSeverity = 0;
  let done = 0;

  for (const item of items) {
    const selected = value.results[item.id] ?? [];
    if (selected.length > 0) done++;
    for (const index of selected) {
      const option = item.options[index];
      if (!option || option.severity === 0) continue;
      findings.push(`${item.title}: ${option.label}`);
      if (option.severity > maxSeverity) maxSeverity = option.severity;
    }
  }

  const battery = parseInt(value.batteryHealth, 10);
  if (Number.isFinite(battery) && battery >= 1 && battery <= 100) done++;

  return {
    done,
    total: items.length + 1,
    complete: done === items.length + 1,
    findings,
    condition: findings.length > 0 ? "minus" : "no_minus",
    severity: findings.length === 0 ? null : maxSeverity === 2 ? "mayor" : "minor",
  };
}

/** Pilih / batal pilih satu opsi (multi-select dstenyakan "Normal"). */
export function toggleQcOption(value: QcValue, item: QcItem, optionIndex: number): QcValue {
  const current = value.results[item.id] ?? [];
  let next: number[];

  if (item.multi) {
    if (optionIndex === 0) {
      next = [0];
    } else {
      const withoutNormal = current.filter((i) => i !== 0);
      next = withoutNormal.includes(optionIndex)
        ? withoutNormal.filter((i) => i !== optionIndex)
        : [...withoutNormal, optionIndex];
    }
  } else {
    next = [optionIndex];
  }

  const results = { ...value.results };
  if (next.length === 0) delete results[item.id];
  else results[item.id] = next;
  return { ...value, results };
}

/** Isi butir yang masih kosong dengan "Normal". */
export function fillEmptyWithNormal(items: QcItem[], value: QcValue): QcValue {
  const results = { ...value.results };
  for (const item of items) {
    if (!results[item.id]?.length) results[item.id] = [0];
  }
  return { ...value, results };
}

/** Salin hasil QC ke unit lain yang belum diisi sama sekali. */
export function copyQcToEmpty(value: QcValue, target: QcValue): QcValue {
  return {
    results: { ...value.results },
    batteryHealth: target.batteryHealth,
    notes: value.notes,
  };
}

/** Ringkasan temuan untuk disimpan sebagai minus_description. */
export function formatFindings(findings: string[]): string | null {
  if (findings.length === 0) return null;
  return findings.join("\n");
}
