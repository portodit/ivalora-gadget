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
] as const;

export const TRADE_IN_MODELS = [
  "iPhone 11 64GB Green",
  "iPhone 11 128GB Black",
  "iPhone 12 128GB Blue",
  "iPhone 13 128GB Midnight",
  "iPhone 13 Pro 256GB Graphite",
  "iPhone 14 128GB Purple",
  "iPhone 14 Pro 256GB Deep Purple",
  "iPhone 15 128GB Black",
  "iPhone 15 Pro Max 256GB Natural Titanium",
  "iPhone 16 Pro 256GB Black Titanium",
  "iPhone SE 3rd Gen 64GB Midnight",
  "iPhone 8 64GB Space Gray",
];

export const TRADE_IN_STEPS = [
  { key: "unit", title: "Data unit" },
  { key: "screen", title: "Layar dan bodi" },
  { key: "sensor", title: "Sensor dan kamera" },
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
    "cam",
    "Kamera",
    "Tes kamera depan dan belakang, semua lensa, foto, video, dan fokus.",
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
];

export const TRADE_IN_AUDIO_ITEMS: TradeInItem[] = [
  item(
    "spk",
    "Speaker",
    "Putar musik atau video dan dengarkan di volume sedang.",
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
