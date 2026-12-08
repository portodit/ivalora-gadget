export type TradeInFocus = "top" | "body" | "bot";

export interface TradeInOption {
  value: string;
  label: string;
  /** penjelasan singkat di bawah judul opsi */
  note?: string;
  /** kalimat konfirmasi yang tampil saat opsi dipilih */
  confirm?: string;
}

export interface TradeInGroup {
  id: string;
  title: string;
  description: string;
  /** true = boleh pilih lebih dari satu (hanya "Fungsi layar") */
  multiple?: boolean;
  options: TradeInOption[];
}

export interface TradeInItem {
  id: string;
  title: string;
  how: string;
  focus: TradeInFocus;
  options: TradeInOption[];
}

export const TRADE_IN_PRODUCTS = [
  "iPhone",
  "MacBook",
  "iPad",
  "Apple Watch",
  "AirPods",
  "Aksesoris",
] as const;

export const TRADE_IN_WARRANTY_TYPES = [
  { value: "id", label: "Resmi Indonesia" },
  { value: "bc", label: "Resmi Bea Cukai" },
  { value: "inter", label: "Inter / lainnya" },
] as const;

/**
 * Grade fisik unit, mengikuti sheet 'Fisik dan Kelengkapan' pada
 * Simulator_Trade_In_Ivalora-3.xlsx.
 */
export const TRADE_IN_PHYSICAL_GRADES = [
  { value: "A", label: "Mulus / No Minus", desc: "Tidak ada lecet sama sekali." },
  { value: "B", label: "Bekas Ringan", desc: "Sekitar 1 titik lecet." },
  { value: "C", label: "Bekas Normal", desc: "2 sampai 5 titik lecet." },
  { value: "D", label: "Bekas Berat", desc: "Lebih dari 5 titik lecet." },
  { value: "E", label: "Rusak / Crack", desc: "Ada retak atau kerusakan fisik berat." },
] as const;

export const TRADE_IN_STEPS = [
  { key: "unit", title: "Data unit" },
  { key: "screen", title: "Layar dan bodi" },
  { key: "sensor", title: "Sensor, kamera, dan sistem" },
  { key: "audio", title: "Suara dan konektivitas" },
] as const;

export const TRADE_IN_GROUPS: TradeInGroup[] = [
  {
    id: "k",
    title: "Kondisi kaca layar",
    description:
      "Pilih satu yang paling mirip. Lepas anti-gores dulu dan cek di tempat terang.",
    options: [
      {
        value: "ok",
        label: "Mulus",
        note: "Tidak ada goresan yang terlihat pada layar.",
        confirm:
          "Dengan memilih ini, kamu memastikan kaca layar tidak memiliki masalah.",
      },
      {
        value: "sl",
        label: "Goresan halus",
        note: "Tipis, tidak begitu terlihat, dan jumlahnya sedikit.",
        confirm:
          "Dengan memilih ini, kamu memastikan goresan hanya halus dan nyaris tidak terasa di kuku.",
      },
      {
        value: "sd",
        label: "Goresan dalam",
        note: "Terlihat jelas dan terasa menjorok ke dalam saat diraba kuku.",
        confirm:
          "Dengan memilih ini, kamu memastikan ada goresan yang terlihat jelas dan terasa saat disentuh.",
      },
      {
        value: "cr",
        label: "Retak atau pecah",
        note: "Ada retakan pada satu atau beberapa sisi kaca layar.",
        confirm:
          "Dengan memilih ini, kamu memastikan kaca layar retak atau pecah.",
      },
    ],
  },
  {
    id: "f",
    title: "Fungsi layar",
    description: "Boleh pilih lebih dari satu jika ada beberapa masalah.",
    multiple: true,
    options: [
      {
        value: "ok",
        label: "Tidak ada masalah",
        note: "Layar normal dan sentuhan responsif di seluruh area.",
        confirm: "Dengan memilih ini, kamu memastikan layar berfungsi normal.",
      },
      {
        value: "bi",
        label: "Burn-in atau bayangan",
        note: "Ada bayangan samar ikon atau tampilan yang menetap.",
        confirm: "Cek dengan membuka gambar abu-abu atau putih penuh.",
      },
      {
        value: "dt",
        label: "Area tidak bisa disentuh",
        note: "Sebagian layar tidak merespons.",
        confirm:
          "Cek dengan menggeser ikon ke seluruh area atau menggambar di aplikasi Catatan.",
      },
      {
        value: "ws",
        label: "White spot",
        note: "Ada bercak putih di satu atau beberapa titik layar.",
        confirm: "Paling terlihat pada layar hitam atau gelap.",
      },
      {
        value: "ln",
        label: "Garis vertikal atau horizontal",
        note: "Ada garis dengan warna apa pun di layar.",
      },
      {
        value: "gs",
        label: "Green screen",
        note: "Layar tampak kehijauan.",
        confirm:
          "Cek dengan meredupkan kecerahan sampai paling rendah, lalu lihat apakah layar gelap berwarna hijau.",
      },
      {
        value: "off",
        label: "Layar mati",
        note: "Layar tidak menyala atau tidak menampilkan gambar.",
      },
    ],
  },
  {
    id: "t",
    title: "Kondisi tombol fisik",
    description: "Power, volume naik, volume turun, dan tombol silent.",
    options: [
      {
        value: "ok",
        label: "Semua tombol normal",
        note: "Tidak ada yang mendem dan enak ditekan.",
        confirm:
          "Tombol memantul kembali saat ditekan, tidak seret dan tidak mengganjal.",
      },
      {
        value: "hard",
        label: "Keras atau mendem, tapi masih berfungsi",
        note: "Sulit ditekan atau tertahan, fungsinya tetap jalan.",
        confirm:
          "Tombol terasa keras atau tidak memantul sempurna, tetapi tetap menjalankan fungsinya.",
      },
      {
        value: "bad",
        label: "Tidak berfungsi normal",
        note: "Tidak merespons walau ditekan.",
        confirm:
          "Contoh: layar tidak menyala saat power ditekan, volume tidak berubah, atau tombol longgar dan tidak bisa ditekan.",
      },
    ],
  },
  {
    id: "p",
    title: "Port pengisian daya",
    description: "Colok charger dan perhatikan apakah pengisian stabil.",
    options: [
      {
        value: "ok",
        label: "Normal",
        note: "Kabel terpasang kencang dan pengisian stabil.",
      },
      {
        value: "mid",
        label: "Kurang stabil",
        note: "Kabel perlu diposisikan tertentu atau kadang putus-sambung.",
        confirm:
          "Contoh: perlu ditekan atau digeser, atau sesekali muncul notifikasi aksesori tidak didukung.",
      },
      {
        value: "bad",
        label: "Tidak berfungsi",
        note: "Tidak bisa mengisi daya atau tidak terdeteksi.",
        confirm:
          "Coba dengan kabel dan charger lain sebelum memilih opsi ini.",
      },
    ],
  },
  {
    id: "s",
    title: "Pembacaan SIM",
    description: "Pasang SIM card lalu cek apakah sinyal muncul.",
    options: [
      {
        value: "ok",
        label: "Normal",
        note: "SIM terdeteksi dan sinyal muncul.",
      },
      {
        value: "bad",
        label: "Bermasalah",
        note: "SIM tidak terdeteksi atau sinyal tidak muncul.",
        confirm: "Coba dengan SIM lain sebelum memilih opsi ini.",
      },
    ],
  },
];

function item(
  id: string,
  title: string,
  how: string,
  focus: TradeInFocus,
  ...bad: TradeInOption[]
): TradeInItem {
  return {
    id,
    title,
    how,
    focus,
    options: [{ value: "ok", label: "Normal" }, ...bad],
  };
}

export const TRADE_IN_SENSOR_ITEMS: TradeInItem[] = [
  item(
    "faceid",
    "Face ID",
    "Buka Pengaturan > Face ID & Kode Sandi, atau coba buka kunci dengan wajah.",
    "top",
    { value: "bad", label: "Gagal atau tidak tersedia" },
  ),
  item(
    "prox",
    "Sensor jarak",
    "Dekatkan iPhone ke telinga saat menelepon. Layar harus mati sendiri.",
    "top",
    { value: "bad", label: "Bermasalah" },
  ),
  item(
    "tt",
    "True Tone",
    "Buka Pengaturan > Layar & Kecerahan. True Tone harus bisa diaktifkan.",
    "top",
    { value: "bad", label: "Tidak muncul atau bermasalah" },
  ),
  item(
    "gyro",
    "Gyroscope",
    "Buka Kompas atau Pengukur, lalu putar iPhone. Tampilan harus mengikuti.",
    "body",
    { value: "bad", label: "Bermasalah" },
  ),
  item(
    "lidar",
    "LIDAR",
    "Buka Pengukur dan arahkan ke meja. Titik pengukur harus muncul cepat.",
    "body",
    { value: "bad", label: "Bermasalah" },
  ),
  item(
    "camfront",
    "Kamera depan",
    "Tes kamera depan: foto, video, zoom, dan fokus. Lihat ke cermin saat membuka aplikasi Kamera.",
    "body",
    { value: "blur", label: "Blur atau tidak bisa fokus" },
    { value: "fungus", label: "Jamur atau bekas laser di lensa" },
    { value: "shake", label: "Gambar bergetar" },
    { value: "bad", label: "Tidak menyala atau lensa pecah" },
  ),
  item(
    "camback",
    "Kamera belakang",
    "Tes semua kamera belakang: wide, ultra wide, dan tele. Ambil foto dekat lalu zoom untuk cek fokus.",
    "body",
    { value: "blur", label: "Blur atau tidak bisa fokus" },
    { value: "fungus", label: "Jamur atau bekas laser di lensa" },
    { value: "shake", label: "Gambar bergetar" },
    { value: "bad", label: "Tidak menyala atau lensa pecah" },
  ),
  item(
    "flash",
    "Flash dan senter",
    "Nyalakan senter di Pusat Kontrol, lalu tes flash saat memotret.",
    "body",
    { value: "dim", label: "Menyala, tapi terang tidak bisa diatur" },
    { value: "bad", label: "Tidak mau menyala" },
  ),
  item(
    "part",
    "Part original Apple",
    "Cek bagian yang biasa diganti: layar, baterai, kamera, dan Taptic. Apakah semuanya masih bawaan Apple?",
    "body",
    { value: "bad", label: "Ada yang sudah diganti (non-original)" },
  ),
  item(
    "modem",
    "Firmware modem",
    "Buka Pengaturan > Umum > About. Kalau baris modem kosong atau pernah di-flash, firmware bisa bukan original.",
    "body",
    { value: "bad", label: "Pernah di-repair atau di-upgrade" },
  ),
  item(
    "panic",
    "Log panic",
    "Buka Pengaturan > Privasi & Keamanan > Analitik > Analytics Data. Banyak panic log berarti iPhone pernah restart sendiri.",
    "body",
    { value: "some", label: "Ada beberapa" },
    { value: "many", label: "Banyak" },
  ),
];

export const TRADE_IN_AUDIO_ITEMS: TradeInItem[] = [
  item(
    "spktop",
    "Speaker atas",
    "Putar musik atau video, dengarkan di volume sedang. Suara dari lubang atas.",
    "bot",
    { value: "lo", label: "Pecah atau kecil" },
    { value: "bad", label: "Mati" },
  ),
  item(
    "spkbot",
    "Speaker bawah",
    "Putar musik atau video, dengarkan di volume sedang. Suara dari lubang bawah.",
    "bot",
    { value: "lo", label: "Pecah atau kecil" },
    { value: "bad", label: "Mati" },
  ),
  item(
    "mic",
    "Mikrofon",
    "Rekam suara di Voice Memos lalu putar ulang.",
    "bot",
    { value: "lo", label: "Suara kecil atau putus" },
    { value: "bad", label: "Mati" },
  ),
  item(
    "vib",
    "Getar",
    "Geser tombol silent. iPhone harus bergetar.",
    "body",
    { value: "lo", label: "Lemah" },
    { value: "bad", label: "Mati" },
  ),
  item(
    "nfc",
    "NFC",
    "Tes lewat Apple Pay atau baca kartu NFC.",
    "body",
    { value: "bad", label: "Bermasalah" },
  ),
  item(
    "wifi",
    "Wi-Fi dan Bluetooth",
    "Sambungkan ke Wi-Fi dan pasangkan perangkat Bluetooth.",
    "body",
    { value: "bad", label: "Bermasalah" },
  ),
];

export function isProSeries(seri: string) {
  return /Pro/.test(seri);
}

export function hasTouchId(seri: string) {
  return /iPhone (SE|[5-8])( |$)/.test(seri);
}

/** iPhone SE dan seri lama 5-8 tidak punya Face ID, jadi judulnya menyesuaikan. */
export function sensorItemsFor(seri: string) {
  return TRADE_IN_SENSOR_ITEMS.filter(
    (i) => i.id !== "lidar" || isProSeries(seri),
  );
}

export function findOption(
  groups: TradeInGroup[],
  items: TradeInItem[],
  id: string,
  value: string,
) {
  const source = [...groups, ...items] as (TradeInGroup | TradeInItem)[];
  const found = source.find((entry) => entry.id === id);
  if (!found) return undefined;
  return found.options.find((o) => o.value === value);
}

/**
 * Pemetaan id pertanyaan di form ke titik QC di sheet 'Pemetaan QC' Excel
 * (Simulator_Trade_In_Ivalora-3.xlsx). Satu pertanyaan bisa menyumbang ke
 * beberapa titik, dan beberapa titik bisa datang dari satu pertanyaan.
 */
export const QC_KEYS_BY_ITEM: Record<string, string[]> = {
  k: ["lcd"],
  f: ["lcd"],
  t: ["buttons"],
  p: ["charging"],
  s: ["sim"],
  faceid: ["face_id"],
  prox: ["proximity"],
  tt: ["truetone"],
  gyro: ["gyroscope"],
  lidar: ["lidar"],
  camfront: ["camera_front"],
  camback: ["camera_back"],
  flash: ["flash"],
  part: ["original_part"],
  modem: ["firmware_modem"],
  panic: ["panic_log"],
  spktop: ["speaker_top"],
  spkbot: ["speaker_bottom"],
  mic: ["mic"],
  vib: ["vibrate"],
  nfc: ["nfc"],
  wifi: ["wifi_bt"],
};

/** Titik QC yang berasal dari data unit, bukan dari daftar pertanyaan. */
export const QC_KEYS_FROM_UNIT = {
  appleId: "apple_id",
  imei: "imei",
} as const;

/**
 * Susun peta titik QC -> gagal/tidak. `true` berarti titik itu bermasalah.
 * Nilai selain "ok" (dan "Normal") dianggap gagal, jadi multi-select
 * "Fungsi layar" cukup dicek isinya.
 */
export function buildQcFlags(
  answers: Record<string, string | string[]>,
  unitFlags: { appleId?: boolean; imei?: boolean } = {},
) {
  const flags: Record<string, boolean> = {};
  Object.entries(QC_KEYS_BY_ITEM).forEach(([itemId, qcKeys]) => {
    const value = answers[itemId];
    const selected = Array.isArray(value) ? value : value ? [value] : [];
    const gagal = selected.some((v) => v !== "ok");
    qcKeys.forEach((key) => {
      flags[key] = flags[key] || gagal;
    });
  });
  if (unitFlags.appleId) flags[QC_KEYS_FROM_UNIT.appleId] = true;
  if (unitFlags.imei) flags[QC_KEYS_FROM_UNIT.imei] = true;
  return flags;
}
