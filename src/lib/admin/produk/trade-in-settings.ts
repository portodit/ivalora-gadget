export interface PhysicalGrade {
  grade: string;
  label: string;
  deduction: number;
  sort_order: number;
}

export interface CompletenessItem {
  key: string;
  label: string;
  kind: "deduction" | "bonus";
  value: number;
  sort_order: number;
}

export interface BatteryBand {
  id: string;
  min_bh: number;
  max_bh: number | null;
  label: string;
  percent: number;
  sort_order: number;
}

export interface Deduction {
  id: string;
  seri: string;
  part_key: string;
  amount: number;
}

/** Bagian/part yang punya harga servis, mengikuti sheet 'Pengurang per Seri'. */
export const PART_KEYS = [
  "lcd",
  "battery",
  "face_id",
  "nfc",
  "tombol_fisik",
  "wifi_bt",
  "kamera_depan",
  "kamera_belakang",
  "speaker_atas",
  "speaker_bawah",
  "mikrofon",
  "charging_port",
  "vibrate",
] as const;

export type PartKey = (typeof PART_KEYS)[number];

export const PART_LABELS: Record<PartKey, string> = {
  lcd: "LCD",
  battery: "Battery",
  face_id: "Face ID",
  nfc: "NFC",
  tombol_fisik: "Tombol Fisik",
  wifi_bt: "Wi-Fi / Bluetooth",
  kamera_depan: "Kamera Depan",
  kamera_belakang: "Kamera Belakang",
  speaker_atas: "Speaker Atas",
  speaker_bawah: "Speaker Bawah",
  mikrofon: "Mikrofon",
  charging_port: "Charging Port",
  vibrate: "Vibrate (Taptic)",
};
