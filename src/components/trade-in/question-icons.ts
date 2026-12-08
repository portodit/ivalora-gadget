import {
  BatteryCharging,
  Camera,
  CircleDot,
  Cloud,
  Cpu,
  CreditCard,
  Flashlight,
  Gauge,
  Mic,
  MonitorSmartphone,
  Nfc,
  Package,
  Power,
  Radio,
  Scan,
  ScanFace,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  Sun,
  TriangleAlert,
  Vibrate,
  Volume2,
  Wifi,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";

/**
 * Ikon per butir pemeriksaan di form trade-in.
 *
 * memakai ikon yang sama dengan checklist QC admin supaya customer dan
 * teknisi membaca butir yang sama dengan visual yang sama.
 */
export const TRADE_IN_QUESTION_ICONS: Record<string, LucideIcon> = {
  // Syarat unit
  dus: Package,
  imei: ScanLine,
  menyala: Power,
  imeiStatus: ShieldCheck,
  bateraiOri: BatteryCharging,
  grade: Sparkles,
  charger: Zap,
  garansi: ShieldCheck,
  beliIvalora: Store,
  icloud: Cloud,

  // Layar, bodi, dan port
  k: Smartphone,
  f: MonitorSmartphone,
  t: CircleDot,
  p: Zap,
  s: CreditCard,

  // Sensor, kamera, dan sistem
  faceid: ScanFace,
  prox: Radio,
  tt: Sun,
  gyro: Gauge,
  lidar: Scan,
  camfront: Camera,
  camback: Camera,
  flash: Flashlight,
  part: Wrench,
  modem: Cpu,
  panic: TriangleAlert,

  // Suara dan konektivitas
  spktop: Volume2,
  spkbot: Volume2,
  mic: Mic,
  vib: Vibrate,
  nfc: Nfc,
  wifi: Wifi,
};
