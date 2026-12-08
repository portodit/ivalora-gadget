import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { User } from "@supabase/supabase-js";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CircleDot,
  Loader2,
  LogIn,
  MonitorSmartphone,
  RotateCcw,
  Smartphone,
  UserCheck,
  Volume2,
} from "lucide-react";

import logoHorizontal from "@/assets/logo-horizontal.svg";
import logoIcon from "@/assets/logo-icon.svg";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TradeInDevice } from "@/components/trade-in/TradeInDevice";
import { QcQuestionCard } from "@/components/trade-in/QcQuestionCard";
import { TRADE_IN_QUESTION_ICONS } from "@/components/trade-in/question-icons";
import {
  TRADE_IN_AUDIO_ITEMS,
  TRADE_IN_GROUPS,
  TRADE_IN_PHYSICAL_GRADES,
  TRADE_IN_PRODUCTS,
  TRADE_IN_SENSOR_ITEMS,
  TRADE_IN_STEPS,
  TRADE_IN_WARRANTY_TYPES,
  buildQcFlags,
  hasTouchId,
  isProSeries,
  sensorItemsFor,
  type TradeInGroup,
  type TradeInItem,
} from "@/components/trade-in/questionnaire";
import { useCustomerAuth } from "@/contexts/customer/CustomerAuthContext";
import { submitTradeInRequest } from "@/integrations/supabase/trade-in";
import { supabaseCustomer } from "@/integrations/supabase/customer-client";
import {
  estimateTradeIn,
  type TradeInEstimate,
} from "@/lib/trade-in/estimate";
import { cn } from "@/lib/utils";

interface TradeInForm {
  nama: string;
  email: string;
  wa: string;
  tujuan: string;
  produk: string;
  tipe: string;
  /** Nama lengkap model yang dipilih, mis. "iPhone 16 Pro Max 256GB Hitam". */
  seri: string;
  /** Seri saja (tanpa storage dan warna), untuk lookup harga ambil. */
  series: string;
  /** Storage, mis. "256 GB". */
  storage: string;
  dus: string;
  charger: string;
  garansi: string;
  menyala: string;
  bateraiOri: string;
  grade: string;
  imeiStatus: string;
  beliIvalora: string;
  imei1: string;
  imei2: string;
  icloud: string;
  bh: string;
  cat: string;
  tos: boolean;
}

type AnswerValue = string | string[];

const EMPTY_FORM: TradeInForm = {
  nama: "",
  email: "",
  wa: "",
  tujuan: "",
  produk: "iPhone",
  tipe: "",
  seri: "",
  series: "",
  storage: "",
  dus: "",
  charger: "",
  garansi: "",
  menyala: "",
  bateraiOri: "",
  grade: "",
  imeiStatus: "",
  beliIvalora: "",
  imei1: "",
  imei2: "",
  icloud: "",
  bh: "",
  cat: "",
  tos: false,
};

/** Pilihan tujuan trade-in. */
const PURPOSE_OPTIONS = [
  {
    value: "tukar_tambah",
    title: "Tukar Tambah",
    desc: "Metode trade-in: kamu menyerahkan iPhone kamu dan menukarnya dengan iPhone yang tersedia di Ivalora Gadget, lalu langsung dipakai.",
    hint: "Nilai device kamu dipotong dari harga unit pengganti.",
  },
  {
    value: "jual_putus",
    title: "Jual Putus",
    desc: "Murni menjual iPhone kamu tanpa menukar. Device langsung dibeli outright oleh Ivalora Gadget.",
    hint: "Harga dibayar penuh sesuai hasil pengecekan unit.",
  },
] as const;


/** Ikon untuk tiap langkah utama, dipakai di topbar. */
const STEP_ICONS = {
  unit: Smartphone,
  screen: MonitorSmartphone,
  sensor: Camera,
  audio: Volume2,
} as const;

type MasterModel = {
  name: string;
  category: string;
  series: string;
  storageGb: number | null;
};

/** Label storage untuk lookup harga ambil: 256 -> "256 GB", 1024 -> "1 TB". */
function storageLabel(gb: number | null | undefined) {
  if (!gb) return "";
  return gb >= 1024 ? `${gb / 1024} TB` : `${gb} GB`;
}

/** Kategori di master_products untuk tiap "Jenis produk" di form trade-in. */
const PRODUCT_CATEGORY: Record<string, string> = {
  iPhone: "iphone",
  MacBook: "macbook",
  iPad: "ipad",
  "Apple Watch": "watch",
  AirPods: "airpods",
  Aksesoris: "accessory",
};

/** Tinggi satu baris daftar model + padding dan border daftar. */
const MODEL_ROW_HEIGHT = 36;
const MODEL_LIST_CHROME = 10;

/** Sub-bagian di dalam Step 0 — isi satu per satu supaya tidak perlu scroll jauh. */
const UNIT_STAGES = ["Data pemohon", "Tujuan", "Unit", "Syarat"] as const;
const UNIT_STAGE_COPY = [
  "Isi data singkat dulu. Harga pasti ditentukan teknisi setelah unit dicek, dan estimasinya tidak mengikat.",
  "Pilih dulu mau tukar tambah atau jual outright. Pilihan ini menentukan cara kami menghitung harga.",
  "Tentukan jenis, tipe, dan seri unit yang kamu bawa. Semua unit yang kami terima wajib lolos pengecekan IMEI.",
  "Terakhir, pastikan unitmu siap kami terima: ada dus resmi bila perlu, IMEI tercatat, dan iCloud bisa dilepas.",
] as const;

const CAPTIONS = [
  "Isi data unit. Ilustrasi ikut berubah mengikuti pilihanmu.",
  "Arahkan kursor ke pilihan untuk melihat contohnya.",
  "Bagian yang dites akan disorot di ilustrasi.",
  "Hampir selesai. Tinggal suara dan konektivitas.",
];

export default function TradeInPage() {
  const { user, isLoading: authLoading } = useCustomerAuth();
  const [step, setStep] = useState(0);
  const [unitStage, setUnitStage] = useState(0);
  const [form, setForm] = useState<TradeInForm>(EMPTY_FORM);
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({});
  const [preview, setPreview] = useState<{ group: string; value: string } | null>(null);
  /** Butir pertanyaan terakhir yang dijawab — ilustrasi ikut ke sana. */
  const [recentId, setRecentId] = useState("");
  const [modelQuery, setModelQuery] = useState("");
  const [modelFilter, setModelFilter] = useState("");
  const [modelOpen, setModelOpen] = useState(false);
  const [unsupportedOpen, setUnsupportedOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [estimate, setEstimate] = useState<TradeInEstimate | null>(null);
  const [estimateError, setEstimateError] = useState<string | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  /** Pertanyaan terakhir yang dijawab — dipakai untuk auto-scroll ke berikutnya. */
  const lastAnsweredKey = useRef<string | null>(null);
  /** Opsi terakhir yang diklik — ilustrasi harus langsung menunjukkan itu. */
  const clicked = useRef<{ id: string; value: string } | null>(null);

  const set = <K extends keyof TradeInForm>(key: K, value: TradeInForm[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (key === "imei1" || key === "imei2") {
      // IMEI baru dianggap selesai kalau keduanya sudah 15 digit.
      const imei1 = key === "imei1" ? String(value) : form.imei1;
      const imei2 = key === "imei2" ? String(value) : form.imei2;
      lastAnsweredKey.current =
        /^\d{15}$/.test(imei1) && /^\d{15}$/.test(imei2) ? "imei" : null;
      return;
    }
    lastAnsweredKey.current = key as string;
  };

  /** Data unit diisi otomatis dari akun yang sedang login, cukup sekali. */
  const prefilledFor = useRef<string | null>(null);
  useEffect(() => {
    if (!user || authLoading) return;
    if (prefilledFor.current === user.id) return;
    prefilledFor.current = user.id;

    const fullName = (user.user_metadata?.full_name as string) || "";
    setForm((prev) => ({
      ...prev,
      nama: prev.nama || fullName,
      email: prev.email || user.email || "",
    }));

    // Nomor WhatsApp diambil dari alamat default customer.
    void supabaseCustomer
      .from("customer_addresses")
      .select("phone")
      .eq("user_id", user.id)
      .eq("is_default", true)
      .limit(1)
      .then(({ data }) => {
        const phone = (data?.[0] as { phone?: string } | undefined)?.phone;
        if (phone) setForm((prev) => ({ ...prev, wa: prev.wa || phone }));
      });
  }, [user, authLoading]);

  const sensorItems = useMemo(
    () => sensorItemsFor(form.series || form.seri),
    [form.series, form.seri],
  );

  /** Belum login: form disembunyikan sepenuhnya, hanya ajakan login yang tampil. */
  const gated = !authLoading && !user;

  /**
   * Sisa yang harus diisi per sub-bagian step 0. Dipisah dari `missing` supaya
   * bisa dicek per sub-bagian (untuk geser otomatis) sekaligus untuk halaman.
   */
  const unitMissing = useMemo(() => {
    const stages: string[][] = [[], [], [], []];
    if (!form.nama.trim()) stages[0].push("nama");
    if (!/^(\+?62|0)8\d{7,12}$/.test(form.wa.replace(/[\s-]/g, "")))
      stages[0].push("nomor WhatsApp");
    if (!form.tujuan) stages[1].push("tujuan trade-in");
    if (form.produk !== "iPhone") stages[2].push("jenis produk");
    if (!form.tipe) stages[2].push("tipe");
    // Unit inter ditolak: berhenti di sini, jangan minta isian lain.
    if (form.tipe === "inter") {
      stages[2].push("status unit");
      return stages;
    }
    if (!form.seri) stages[2].push("seri produk");
    if (form.icloud !== "ya")
      stages[3].push(form.icloud ? "akses iCloud" : "kondisi iCloud");
    if (form.tipe) {
      if (!form.dus) stages[3].push("box original");
      if (
        form.tipe === "bc" &&
        !(/^\d{15}$/.test(form.imei1) && /^\d{15}$/.test(form.imei2))
      )
        stages[3].push("IMEI 1 dan 2 (15 digit)");
      if (!form.menyala) stages[3].push("unit menyala normal");
      if (!form.bateraiOri) stages[3].push("baterai original");
      if (!form.grade) stages[3].push("grade fisik");
      if (!form.charger) stages[3].push("charger original");
      if (!form.garansi) stages[3].push("garansi masih aktif");
      if (!form.imeiStatus) stages[3].push("status IMEI");
      if (!form.beliIvalora) stages[3].push("unit dulu dibeli di Ivalora");
    }
    return stages;
  }, [form]);

  const missing = useMemo(() => {
    const list: string[] = [];
    if (step === 0) {
      if (!user) list.push("login");
      // Step 0 dipecah jadi beberapa sub-bagian: hanya bagian yang sedang
      // ditampilkan ikut divalidasi.
      list.push(...unitMissing[unitStage]);
    }
    if (step === 1) {
      TRADE_IN_GROUPS.forEach((group) => {
        const value = answers[group.id];
        if (!value || (Array.isArray(value) && value.length === 0))
          list.push(group.title.toLowerCase());
      });
    }
    if (step === 2) {
      sensorItems.forEach((item) => {
        if (!answers[item.id]) list.push(item.title.toLowerCase());
      });
    }
    if (step === 3) {
      TRADE_IN_AUDIO_ITEMS.forEach((item) => {
        if (!answers[item.id]) list.push(item.title.toLowerCase());
      });
      const battery = Number(form.bh);
      if (!(battery >= 1 && battery <= 100)) list.push("kesehatan baterai");
      if (!form.tos) list.push("persetujuan");
    }
    return list;
  }, [step, unitStage, unitMissing, form, answers, sensorItems, user]);

  /** Semua sub-bagian step 0 sudah terisi -> tombol "Lanjut" membuka halaman berikutnya. */
  const unitPageDone = useMemo(
    () => unitMissing.every((list) => list.length === 0),
    [unitMissing],
  );

  /** Yang masih perlu dilengkapi di layar ini — dipakai banner bottom bar. */
  const pending = useMemo(() => {
    if (step !== 0) return missing;
    if (missing.length > 0) return missing;
    if (unitPageDone) return [];
    return UNIT_STAGES.filter((_, index) => unitMissing[index].length > 0);
  }, [step, missing, unitMissing, unitPageDone]);

  const setAnswer = (id: string, value: string, multiple?: boolean) => {
    setAnswers((prev) => {
      const next = { ...prev };
      if (multiple) {
        const current = Array.isArray(prev[id]) ? [...(prev[id] as string[])] : [];
        if (value === "ok") {
          next[id] = current.includes("ok") ? [] : ["ok"];
        } else if (current.includes(value)) {
          next[id] = current.filter((v) => v !== value);
        } else {
          next[id] = [...current.filter((v) => v !== "ok"), value];
        }
      } else {
        next[id] = value;
      }
      return next;
    });
    setRecentId(id);
    // Ilustrasi harus langsung menunjukkan opsi yang baru diklik.
    clicked.current = { id, value };
    // Pertanyaan multi-pilih tidak digulir: user masih bisa mencentang opsi lain.
    if (!multiple) lastAnsweredKey.current = id;
  };

  /** Apakah pertanyaan dengan kunci ini sudah terisi. */
  const questionAnswered = useCallback(
    (key: string): boolean => {
      if (step === 0) {
        switch (key) {
          case "dus":
            return !!form.dus;
          case "imei":
            return /^\d{15}$/.test(form.imei1) && /^\d{15}$/.test(form.imei2);
          case "menyala":
            return !!form.menyala;
          case "imeiStatus":
            return !!form.imeiStatus;
          case "bateraiOri":
            return !!form.bateraiOri;
          case "grade":
            return !!form.grade;
          case "charger":
            return !!form.charger;
          case "garansi":
            return !!form.garansi;
          case "beliIvalora":
            return !!form.beliIvalora;
          case "icloud":
            return !!form.icloud;
          default:
            return true;
        }
      }
      const value = answers[key];
      return Array.isArray(value) ? value.length > 0 : !!value;
    },
    [step, form, answers],
  );

  /**
   * Auto-scroll: begitu satu pertanyaan dijawab, gulir ke pertanyaan
   * berikutnya yang belum dijawab.
   */
  useEffect(() => {
    const key = lastAnsweredKey.current;
    if (!key) return;
    lastAnsweredKey.current = null;
    const nodes = Array.from(
      document.querySelectorAll<HTMLElement>("[data-qc-question]"),
    );
    const index = nodes.findIndex((node) => node.dataset.qcQuestion === key);
    if (index < 0) return;
    for (let i = index + 1; i < nodes.length; i += 1) {
      const nextKey = nodes[i].dataset.qcQuestion;
      if (!nextKey || questionAnswered(nextKey)) continue;
      nodes[i].scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
  }, [form, answers, step, unitStage, questionAnswered]);

  // Daftar seri diambil dari master_products (tabel yang sama dipakai /admin/master-produk),
  // bukan daftar statis, supaya model yang muncul selalu sama dengan yang dijual di toko.
  const [masterModels, setMasterModels] = useState<MasterModel[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState(false);

  useEffect(() => {
    if (!user || authLoading) return;
    let active = true;
    setModelsLoading(true);
    setModelsError(false);
    supabaseCustomer
      .from("master_products")
      .select("series, storage_gb, color, category")
      .eq("is_active", true)
      .is("deleted_at", null)
      .then(({ data, error }) => {
        if (!active) return;
        if (!error && data) {
          const seen = new Map<string, MasterModel>();
          for (const row of data) {
            const parts = [row.series];
            if (row.storage_gb) {
              parts.push(row.storage_gb >= 1024 ? `${row.storage_gb / 1024}TB` : `${row.storage_gb}GB`);
            }
            if (row.color) parts.push(row.color);
            const name = parts.join(" ");
            if (!seen.has(name))
              seen.set(name, {
                name,
                category: row.category,
                series: row.series,
                storageGb: row.storage_gb,
              });
          }
          setMasterModels(
            [...seen.values()].sort((a, b) => a.name.localeCompare(b.name, "id")),
          );
        }
        if (error) setModelsError(true);
        setModelsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, authLoading]);

  const modelMatches = useMemo(() => {
    const query = modelFilter.trim().toLowerCase();
    const category = PRODUCT_CATEGORY[form.produk];
    const scoped = category ? masterModels.filter((m) => m.category === category) : masterModels;
    const pool = scoped.length ? scoped : masterModels;
    return pool
      .filter((m) => m.name.toLowerCase().includes(query))
      .slice(0, 12);
  }, [modelFilter, masterModels, form.produk]);

  /**
   * Butir yang sedang diilustrasikan. Kalau satu butir punya beberapa masalah
   * (mis. "Fungsi layar" yang bisa dipilih lebih dari satu), nilainya
   * ditampilkan bergantian — satu per satu — bukan ditumpuk semua.
   */
  const focused = useMemo(() => {
    if (preview) return { id: preview.group, values: [preview.value], focus: "" };

    if (step === 1) {
      const pool = TRADE_IN_GROUPS;
      const group =
        pool.find((g) => g.id === recentId && answers[g.id]) ??
        pool.find((g) => answers[g.id]);
      if (!group) return { id: "", values: [], focus: "" };
      const raw = answers[group.id];
      return {
        id: group.id,
        values: Array.isArray(raw) ? raw : [String(raw)],
        focus: "",
      };
    }

    if (step === 2 || step === 3) {
      const items = step === 2 ? sensorItems : TRADE_IN_AUDIO_ITEMS;
      const item =
        items.find((i) => i.id === recentId && answers[i.id]) ??
        items.find((i) => answers[i.id]);
      if (!item) return { id: "", values: [], focus: "" };
      const raw = answers[item.id];
      const hasOwnScene = [
        "faceid",
        "prox",
        "tt",
        "camfront",
        "camback",
        "flash",
        "gyro",
        "vib",
      ].includes(item.id);
      return {
        id: item.id,
        values: Array.isArray(raw) ? raw : [String(raw)],
        focus: hasOwnScene ? "" : item.focus,
      };
    }

    return { id: "", values: [], focus: "" };
  }, [preview, step, answers, sensorItems, recentId]);

  /** Indeks nilai yang sedang ditampilkan dari butir multi-pilih. */
  const [rotation, setRotation] = useState(0);

  useEffect(() => {
    // Selama kursor di atas sebuah opsi, ilustrasi mengikuti kursor.
    if (preview) return;

    // Opsi yang baru diklik langsung jadi yang ditampilkan, lalu sisanya
    // bergantian. Tanpa ini ilustrasi masih menunjukkan efek lama sehingga
    // terlihat seperti animasinya tidak berjalan.
    const target = clicked.current;
    let start = 0;
    if (target && target.id === focused.id) {
      clicked.current = null;
      const index = focused.values.indexOf(target.value);
      if (index >= 0) start = index;
    }
    setRotation(start);

    if (focused.values.length <= 1) return;
    const timer = window.setInterval(
      () => setRotation((i) => (i + 1) % focused.values.length),
      2400,
    );
    return () => window.clearInterval(timer);
  }, [focused.id, focused.values.length, focused.values, preview]);

  const device = useMemo(() => {
    const seri = form.series || form.seri;
    const value = focused.values[rotation % focused.values.length] ?? "ok";
    return {
      group: focused.id,
      value: value || "ok",
      focus: focused.focus,
      model: (seri
        ? hasTouchId(seri)
          ? "home"
          : /(14 Pro|1[5-9])/.test(seri)
            ? "island"
            : "notch"
        : "island") as "home" | "island" | "notch",
      pro: isProSeries(seri),
    };
  }, [focused, rotation, form.series, form.seri]);


  const issues = useMemo(() => {
    const notes: string[] = [];
    TRADE_IN_GROUPS.forEach((group) => {
      const value = answers[group.id];
      const selected = Array.isArray(value) ? value : value ? [value] : [];
      selected
        .filter((v) => v !== "ok")
        .forEach((v) => {
          const option = group.options.find((o) => o.value === v);
          if (option) notes.push(`${group.title}: ${option.label}`);
        });
    });
    [...sensorItems, ...TRADE_IN_AUDIO_ITEMS].forEach((item) => {
      const value = answers[item.id];
      const selected = Array.isArray(value) ? value : value ? [value] : [];
      selected
        .filter((v) => v !== "ok")
        .forEach((v) => {
          const option = item.options.find((o) => o.value === v);
          if (option) notes.push(`${item.title}: ${option.label}`);
        });
    });
    return notes;
  }, [answers, sensorItems]);

  /** Titik QC yang bermasalah, mengikuti sheet 'Pemetaan QC' Excel. */
  const qcFlags = useMemo(
    () =>
      buildQcFlags(answers, {
        appleId: form.icloud === "tidak",
        imei: form.imeiStatus === "tidak",
      }),
    [answers, form.icloud, form.imeiStatus],
  );

  /** Masukan untuk fungsi estimate_trade_in (lihat sheet 'Trade-In Simulator'). */
  const estimateInput = useMemo(() => {
    if (!form.series) return null;
    const bh = Number(form.bh);
    return {
      seri: form.series,
      storage: form.storage,
      tipe:
        form.tipe === "bc"
          ? ("bc" as const)
          : form.tipe === "inter"
            ? ("inter" as const)
            : ("ibox" as const),
      menyala: form.menyala !== "tidak",
      baterai_ori: form.bateraiOri !== "tidak",
      bh: bh >= 1 && bh <= 100 ? bh : 100,
      grade: form.grade || "A",
      box: form.dus === "ya",
      charger: form.charger === "ya",
      garansi: form.garansi === "ya",
      beli_di_ivalora: form.beliIvalora === "ya",
      rencana_tukar_tukar: form.tujuan === "tukar_tambah",
      qc: qcFlags,
    };
  }, [
    form.series,
    form.storage,
    form.tipe,
    form.menyala,
    form.bateraiOri,
    form.bh,
    form.grade,
    form.dus,
    form.charger,
    form.garansi,
    form.beliIvalora,
    form.tujuan,
    qcFlags,
  ]);

  /**
   * Estimasi harga diambil dari database (RPC estimate_trade_in) supaya
   * rumus dan data harga ambil tetap satu sumber dengan file Excel.
   * Hanya dihitung di langkah terakhir, setelah semua isian tersedia.
   */
  useEffect(() => {
    if (step !== 3 || !estimateInput) {
      setEstimate(null);
      setEstimateError(null);
      return;
    }
    const bh = Number(form.bh);
    if (!(bh >= 1 && bh <= 100)) {
      setEstimate(null);
      return;
    }
    let active = true;
    void estimateTradeIn(estimateInput)
      .then((result) => {
        if (!active) return;
        setEstimate(result);
        setEstimateError(null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setEstimate(null);
        setEstimateError(
          error instanceof Error ? error.message : "Estimasi gagal dihitung",
        );
      });
    return () => {
      active = false;
    };
  }, [step, estimateInput, form.bh]);

  /**
   * Geser otomatis: begitu sub-bagian yang aktif sudah lengkap, pindah ke
   * sub-bagian berikutnya tanpa perlu menekan "Lanjut". `slideLock` menahan
   * geser untuk sub-bagian yang dituju navigasi manual (tombol Kembali atau
   * ketuk sub-bagian), supaya tidak langsung balik lagi.
   */
  const slideLock = useRef<number | null>(null);
  useEffect(() => {
    if (step !== 0) return;
    if (unitMissing[unitStage].length > 0) {
      if (slideLock.current === unitStage) slideLock.current = null;
      return;
    }
    if (slideLock.current === unitStage) return;
    // Selector model masih terbuka: tunggu user selesai memilih.
    if (modelOpen) return;
    if (unitStage >= UNIT_STAGES.length - 1) return;
    const timer = window.setTimeout(() => {
      setUnitStage((current) => Math.min(current + 1, UNIT_STAGES.length - 1));
      window.scrollTo({ top: 0, behavior: "smooth" });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [step, unitStage, unitMissing, modelOpen]);

  const goNext = async () => {
    // "Lanjut" hanya untuk pindah halaman; perpindahan sub-bagian otomatis.
    if (step === 0) {
      if (!unitPageDone) return;
      setStep(1);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (step < TRADE_IN_STEPS.length - 1) {
      setStep(step + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      await submitTradeInRequest({
        form,
        answers,
        issues,
        estimate,
        userId: user?.id ?? null,
      });
      setSubmitted(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Gagal mengirim pengecekan. Coba lagi beberapa saat.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const goBack = () => {
    if (step === 0 && unitStage > 0) {
      slideLock.current = unitStage - 1;
      setUnitStage(unitStage - 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    // Kembali dari halaman berikutnya mendarat di sub-bagian terakhir halaman
    // pertama, bukan di awal.
    const targetStep = Math.max(0, step - 1);
    if (targetStep === 0) {
      slideLock.current = UNIT_STAGES.length - 1;
      setUnitStage(UNIT_STAGES.length - 1);
    }
    setStep(targetStep);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const reset = () => {
    setForm(EMPTY_FORM);
    setAnswers({});
    setStep(0);
    setUnitStage(0);
    setSubmitted(false);
    setPreview(null);
    setModelQuery("");
    setModelFilter("");
    setModelOpen(false);
  };

  const warrantyLabel =
    TRADE_IN_WARRANTY_TYPES.find((w) => w.value === form.tipe)?.label ?? "-";

  // ── Sidebar anchor: daftar butir QC per langkah ──────────────────
  const tocItems = useMemo(() => {
    if (step === 1)
      return TRADE_IN_GROUPS.map((g) => ({ id: g.id, label: g.title }));
    if (step === 2) return sensorItems.map((i) => ({ id: i.id, label: i.title }));
    if (step === 3)
      return TRADE_IN_AUDIO_ITEMS.map((i) => ({ id: i.id, label: i.title }));
    return [];
  }, [step, sensorItems]);

  const [tocVisible, setTocVisible] = useState(false);
  const [activeItem, setActiveItem] = useState<string>("");
  const [topbarHeight, setTopbarHeight] = useState(0);
  const topbarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = topbarRef.current;
    if (!el) return;
    const update = () => setTopbarHeight(el.offsetHeight);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onScroll = () => setTocVisible(window.scrollY > 240);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const targets = tocItems
      .map((item) => document.getElementById(`qc-${item.id}`))
      .filter((el): el is HTMLElement => !!el);
    if (targets.length === 0) {
      setActiveItem("");
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActiveItem(visible[0].target.id.replace("qc-", ""));
      },
      { rootMargin: "-30% 0px -55% 0px" },
    );
    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [tocItems]);

  const scrollToItem = (id: string) => {
    document
      .getElementById(`qc-${id}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <div className="min-h-screen bg-muted text-foreground">
      <div ref={topbarRef} className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3 sm:gap-3">
          <Link to="/" className="flex shrink-0 items-center" aria-label="Ivalora Gadget">
            {/* Logo horizontal terlalu lebar (213px) untuk layar kecil, jadi pakai ikon. */}
            <img src={logoIcon} alt="Ivalora Gadget" className="h-7 w-7 sm:hidden" />
            <img src={logoHorizontal} alt="Ivalora Gadget" className="hidden h-7 w-auto sm:block" />
          </Link>
          <span className="hidden shrink-0 text-sm font-medium text-muted-foreground xl:inline">
            Trade-In
          </span>

          <ol className="ml-auto flex min-w-0 items-center gap-1">
            {TRADE_IN_STEPS.map((s, index) => {
              const isDone = submitted || index < step;
              const isActive = !submitted && index === step;
              const Icon = STEP_ICONS[s.key];
              return (
                <li key={s.key} className="flex shrink-0 items-center gap-1">
                  {index > 0 && (
                    <span
                      aria-hidden
                      className={cn(
                        "hidden h-px w-4 sm:block lg:w-6",
                        index <= step ? "bg-primary" : "bg-border",
                      )}
                    />
                  )}
                  <span
                    title={s.title}
                    aria-current={isActive ? "step" : undefined}
                    className={cn(
                      "flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                      isActive
                        ? "border-primary bg-primary text-primary-foreground"
                        : isDone
                          ? "border-success/40 bg-success-bg text-success"
                          : "border-border bg-muted/50 text-muted-foreground hover:bg-muted",
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="hidden lg:inline">{s.title}</span>
                    {isDone && !isActive && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      {tocItems.length > 0 && !submitted && (
        <div
          className="sticky z-20 border-b border-border bg-background/95 backdrop-blur xl:hidden"
          style={{ top: topbarHeight }}
        >
          <div className="mx-auto flex max-w-6xl gap-2 overflow-x-auto px-4 py-2">
            {tocItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToItem(item.id)}
                className={cn(
                  "shrink-0 rounded-full border px-3 py-1 text-xs transition-colors",
                  activeItem === item.id
                    ? "border-primary bg-primary font-semibold text-primary-foreground"
                    : "border-border text-muted-foreground",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {tocVisible && tocItems.length > 0 && !submitted && (
        <nav className="fixed left-5 top-1/2 z-40 hidden -translate-y-1/2 xl:block">
          <div className="rounded-2xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur">
            <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
              Langsung ke
            </p>
            <ul className="space-y-0.5">
              {tocItems.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => scrollToItem(item.id)}
                    className={cn(
                      "block w-full rounded-lg px-2 py-1.5 text-left text-xs transition-colors",
                      activeItem === item.id
                        ? "bg-primary font-semibold text-primary-foreground"
                        : "text-muted-foreground hover:bg-accent hover:text-foreground",
                    )}
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      )}

      <div
        className={cn(
          "mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-8",
          !gated && "lg:grid-cols-[minmax(0,1fr)_minmax(300px,420px)]",
          !submitted && !gated && "pb-36",
        )}
      >
        <main>
          {submitted ? (
            <div ref={resultRef} className="space-y-6">
              <h1 className="text-3xl font-bold leading-tight">Pengecekan selesai</h1>
              <p className="max-w-prose text-muted-foreground">
                Terima kasih, {form.nama.trim().split(" ")[0]}. Tim Ivalora akan
                menghubungi kamu lewat WhatsApp untuk konfirmasi dan jadwal
                pengecekan di toko.
              </p>
              <dl className="divide-y divide-border rounded-xl border border-border bg-card">
                {[
                  ["Unit", form.seri],
                  ["Tipe", warrantyLabel],
                  ["Kesehatan baterai", form.bh ? `${form.bh}%` : "-"],
                  [
                    "Kondisi menurut isianmu",
                    issues.length
                      ? `Minus (${issues.length} catatan)`
                      : "No Minus",
                  ],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-4 p-4">
                    <dt className="text-sm text-muted-foreground">{label}</dt>
                    <dd className="text-sm font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
              {issues.length > 0 && (
                <>
                  <p className="text-sm font-semibold">Catatan kondisi</p>
                  <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                    {issues.map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                </>
              )}
              <EstimateCard estimate={estimate} error={estimateError} />
              <p className="text-sm text-muted-foreground">
                Harga pasti ditentukan teknisi setelah pengecekan langsung dan bisa
                berbeda jika kondisi unit tidak sesuai isian.
              </p>
              <div className="flex flex-wrap gap-3">
                <Button variant="outline" onClick={reset} className="gap-2">
                  <RotateCcw className="h-4 w-4" />
                  Isi pengecekan baru
                </Button>
                <Button asChild>
                  <Link to="/katalog">Lihat katalog</Link>
                </Button>
              </div>
            </div>
          ) : (
            <>
              <h1 className="text-3xl font-bold leading-tight">
                {gated && "Trade-In iPhone"}
                {step === 0 && !gated && "Ceritakan iPhone kamu"}
                {step === 1 && "Layar, bodi, dan port"}
                {step === 2 && "Sensor, kamera, dan sistem"}
                {step === 3 && "Suara dan konektivitas"}
              </h1>
              <p className="mt-2 max-w-prose text-muted-foreground">
                {gated &&
                  "Pengecekan unit butuh akun supaya data pemohon dan kontakmu langsung terisi."}
                {step === 0 && !gated && UNIT_STAGE_COPY[unitStage]}
                {step === 1 && "Arahkan kursor ke pilihan untuk melihat contohnya di ilustrasi."}
                {step === 2 &&
                  `Tes tiap fungsi dengan cara yang tertulis, lalu pilih hasilnya.${
                    isProSeries(form.seri)
                      ? ""
                      : " LIDAR tidak ditampilkan karena seri kamu bukan Pro."
                  }`}
                {step === 3 && "Tinggal beberapa tes lagi."}
              </p>

              {step === 0 && !gated && (
                <ol className="mt-6 flex w-fit max-w-full flex-wrap items-center gap-1 rounded-2xl border border-border bg-card p-1.5 shadow-sm">
                  {UNIT_STAGES.map((label, index) => {
                    const done = unitMissing[index].length === 0;
                    return (
                      <li key={label} className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (index === unitStage) return;
                            slideLock.current = index;
                            setUnitStage(index);
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                          className={cn(
                            "flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors",
                            index === unitStage
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : done
                                ? "bg-success-bg text-success hover:bg-success/20"
                                : "text-muted-foreground hover:bg-muted",
                          )}
                        >
                          <span
                            className={cn(
                              "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                              index === unitStage
                                ? "bg-primary-foreground/20 text-primary-foreground"
                                : done
                                  ? "bg-success/15 text-success"
                                  : "bg-muted text-muted-foreground",
                            )}
                          >
                            {done ? <Check className="h-3 w-3" /> : index + 1}
                          </span>
                          {label}
                        </button>
                        {index < UNIT_STAGES.length - 1 && (
                          <span aria-hidden className="h-px w-3 bg-border" />
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}

              <div className="mt-8 space-y-8">
                {step === 0 && (
                  <StepUnit
                    form={form}
                    set={set}
                    modelQuery={modelQuery}
                    setModelQuery={setModelQuery}
                    modelFilter={modelFilter}
                    setModelFilter={setModelFilter}
                    modelOpen={modelOpen}
                    setModelOpen={setModelOpen}
                    modelMatches={modelMatches}
                    modelsLoading={modelsLoading}
                    modelsError={modelsError}
                    onUnsupported={() => setUnsupportedOpen(true)}
                    user={user}
                    authLoading={authLoading}
                    stage={unitStage}
                  />
                )}
                {step === 1 && (
                  <StepGroups
                    answers={answers}
                    onChange={setAnswer}
                    onPreview={setPreview}
                  />
                )}
                {step === 2 && (
                  <StepItems
                    items={sensorItems}
                    answers={answers}
                    onChange={setAnswer}
                    onPreview={setPreview}
                    renameFaceId={hasTouchId(form.series || form.seri)}
                  />
                )}
                {step === 3 && (
                  <StepItems
                    items={TRADE_IN_AUDIO_ITEMS}
                    answers={answers}
                    onChange={setAnswer}
                    onPreview={setPreview}
                  />
                )}
                {step === 3 && (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="bh">Kesehatan baterai (%)</Label>
                      <Input
                        inputSize="xl"
                        id="bh"
                        type="number"
                        min={1}
                        max={100}
                        value={form.bh}
                        onChange={(e) => set("bh", e.target.value)}
                        className="max-w-[140px]"
                      />
                      <p className="text-sm text-muted-foreground">
                        Pengaturan &gt; Baterai &gt; Kesehatan Baterai.
                      </p>
                    </div>
                    <EstimateCard estimate={estimate} error={estimateError} />
                    <div className="space-y-2">
                      <Label htmlFor="cat">Catatan tambahan (opsional)</Label>
                      <Textarea
                        id="cat"
                        value={form.cat}
                        onChange={(e) => set("cat", e.target.value)}
                        rows={3}
                      />
                    </div>
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-card p-4">
                      <Checkbox
                        id="tos"
                        checked={form.tos}
                        onCheckedChange={(checked) => set("tos", checked === true)}
                        className="mt-0.5"
                      />
                      <span className="text-sm font-medium">
                        Saya menyetujui syarat dan ketentuan layanan Trade-In Ivalora
                        Gadget
                      </span>
                    </label>
                  </>
                )}
              </div>
            </>
          )}
        </main>

        {!gated && (
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="mx-auto w-full max-w-[288px]">
              <TradeInDevice
                group={device.group}
                value={device.value}
                focus={device.focus}
                model={device.model}
                pro={device.pro}
              />
            </div>
            <p className="mt-2 min-h-[2.5rem] text-sm text-muted-foreground">
              {preview ? (
                <>
                  {[...TRADE_IN_GROUPS, ...sensorItems, ...TRADE_IN_AUDIO_ITEMS].some(
                    (g) => g.id === preview.group,
                  ) ? (
                    <>
                      Contoh:{" "}
                      <b className="text-foreground">
                        {previewLabel(preview.group, preview.value, answers)}
                      </b>
                    </>
                  ) : (
                    <>
                      Yang dites:{" "}
                      <b className="text-foreground">{preview.group}</b>
                    </>
                  )}
                </>
              ) : focused.id &&
                [...TRADE_IN_GROUPS, ...sensorItems, ...TRADE_IN_AUDIO_ITEMS].some(
                  (g) => g.id === focused.id,
                ) ? (
                <>
                  Contoh:{" "}
                  <b className="text-foreground">
                    {previewLabel(focused.id, device.value, answers)}
                  </b>
                  {focused.values.length > 1 && (
                    <span className="text-xs">
                      {" "}
                      ({focused.values.length} masalah ditampilkan bergantian)
                    </span>
                  )}
                </>
              ) : (
                CAPTIONS[step]
              )}
            </p>
          </div>
        </aside>
        )}
      </div>

      {!submitted && !gated && (
        <div
          data-tradein-bottombar
          className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur"
        >
          <div className="mx-auto grid max-w-6xl grid-cols-2 items-center gap-2 px-4 py-3 sm:flex sm:gap-3 sm:py-4">
            <Button
              variant="outline"
              size="xl"
              onClick={goBack}
              disabled={step === 0 && unitStage === 0}
              className="col-start-1 row-start-2 gap-2 sm:row-start-1"
            >
              <ArrowLeft className="h-5 w-5" />
              Kembali
            </Button>
            <div
              className={cn(
                "col-span-2 row-start-1 rounded-xl border px-3 py-2.5 text-center text-xs font-semibold sm:col-span-1 sm:flex-1 sm:px-4 sm:py-3 sm:text-sm",
                pending.length > 0
                  ? "border-destructive/40 bg-destructive/10 text-destructive"
                  : "border-success/40 bg-success/10 text-success",
              )}
            >
              {form.tipe === "inter"
                ? "Unit inter tidak dapat kami terima."
                : pending.length > 0
                  ? `Lengkapi: ${pending.slice(0, 3).join(", ")}${
                      pending.length > 3 ? ` dan ${pending.length - 3} lainnya` : ""
                    }`
                  : "Siap lanjut."}
            </div>
            <Button
              size="xl"
              onClick={goNext}
              disabled={(step === 0 ? !unitPageDone : missing.length > 0) || submitting}
              className="col-start-2 row-start-2 gap-2 sm:row-start-1"
            >
              {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
              {step === TRADE_IN_STEPS.length - 1 ? "Kirim pengecekan" : "Lanjut"}
              {!submitting && step < TRADE_IN_STEPS.length - 1 && (
                <ArrowRight className="h-5 w-5" />
              )}
            </Button>
          </div>
          {submitError && (
            <div className="mx-auto max-w-6xl px-4 pb-4">
              <p className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
                <AlertCircle className="h-4 w-4" />
                {submitError}
              </p>
            </div>
          )}
        </div>
      )}

      <Dialog open={unsupportedOpen} onOpenChange={setUnsupportedOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Belum tersedia</DialogTitle>
            <DialogDescription>
              Saat ini Trade-In baru tersedia untuk iPhone. Kategori lain menyusul.
              Terima kasih sudah tertarik.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              onClick={() => {
                setUnsupportedOpen(false);
                set("produk", "iPhone");
              }}
            >
              Pilih iPhone
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function previewLabel(
  group: string,
  value: string,
  answers: Record<string, AnswerValue>,
) {
  const all: (TradeInGroup | TradeInItem)[] = [
    ...TRADE_IN_GROUPS,
    ...TRADE_IN_SENSOR_ITEMS,
    ...TRADE_IN_AUDIO_ITEMS,
  ];
  const found = all.find((entry) => entry.id === group);
  const selected = value.split(" ").filter(Boolean);
  const labels = selected
    .map((v) => found?.options.find((o) => o.value === v)?.label)
    .filter(Boolean);
  if (labels.length) return labels.join(", ");
  const answer = answers[group];
  return Array.isArray(answer) ? answer.join(", ") : String(answer ?? "");
}

function StepUnit({
  form,
  set,
  modelQuery,
  setModelQuery,
  modelFilter,
  setModelFilter,
  modelOpen,
  setModelOpen,
  modelMatches,
  modelsLoading,
  modelsError,
  onUnsupported,
  user,
  authLoading,
  stage,
}: {
  form: TradeInForm;
  set: <K extends keyof TradeInForm>(key: K, value: TradeInForm[K]) => void;
  modelQuery: string;
  setModelQuery: (value: string) => void;
  modelFilter: string;
  setModelFilter: (value: string) => void;
  modelOpen: boolean;
  setModelOpen: (value: boolean) => void;
  modelMatches: MasterModel[];
  modelsLoading: boolean;
  modelsError: boolean;
  onUnsupported: () => void;
  user: User | null;
  authLoading: boolean;
  stage: number;
}) {
  const modelBoxRef = useRef<HTMLDivElement>(null);
  const [modelDropUp, setModelDropUp] = useState(false);
  const [modelMaxHeight, setModelMaxHeight] = useState(262);

  // Daftar model harus utuh di layar: ruang di bawah dibatasi oleh bottom bar
  // fixed, jadi tingginya dipotong per baris penuh dan tidak pernah menutupi
  // bar itu. Kalau ruang di bawah tidak kepakai, list dibuka ke atas.
  useEffect(() => {
    if (!modelOpen) return;
    const update = () => {
      const box = modelBoxRef.current;
      if (!box) return;
      const rect = box.getBoundingClientRect();
      const bar = document.querySelector<HTMLElement>("[data-tradein-bottombar]");
      const barTop = bar ? bar.getBoundingClientRect().top : window.innerHeight;
      const below = barTop - rect.bottom - 8;
      const above = rect.top - 12;
      const flip = below < 140 && above > below;
      setModelDropUp(flip);
      const space = flip ? above : below;
      const rows = Math.min(
        7,
        Math.max(1, Math.floor((space - MODEL_LIST_CHROME) / MODEL_ROW_HEIGHT)),
      );
      setModelMaxHeight(rows * MODEL_ROW_HEIGHT + MODEL_LIST_CHROME);
    };
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [modelOpen]);

  if (authLoading) {
    return (
      <div className="rounded-xl border border-border bg-muted/40 p-4">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Memeriksa sesi login...
        </p>
      </div>
    );
  }

  // Tanpa akun, form unit tidak boleh diisi: hanya ajakan login yang ditampilkan.
  if (!user) return <LoginGate />;

  return (
    <div className="space-y-8">
      {stage === 0 && (
        <>
          {/* ── Data pemohon ── */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Data pemohon</h2>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-success-bg px-2.5 py-1 text-xs font-medium text-success">
                <UserCheck className="h-3.5 w-3.5" />
                Sudah login
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="nama">Nama</Label>
                <Input
                  inputSize="xl"
                  id="nama"
                  value={form.nama}
                  onChange={(e) => set("nama", e.target.value)}
                  autoComplete="name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="wa">Nomor WhatsApp</Label>
                <Input
                  inputSize="xl"
                  id="wa"
                  type="tel"
                  inputMode="tel"
                  placeholder="08xxxxxxxxxx"
                  value={form.wa}
                  onChange={(e) => set("wa", e.target.value)}
                  autoComplete="tel"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Email (opsional)</Label>
              <Input
                inputSize="xl"
                id="email"
                type="email"
                value={form.email}
                onChange={(e) => set("email", e.target.value)}
                autoComplete="email"
              />
            </div>

            <p className="text-sm text-muted-foreground">
              Terisi otomatis dari akun {user.email}. Ubah bila datanya tidak sesuai.
            </p>
          </section>
        </>
      )}

      {stage === 1 && (
        <>
          {/* ── Tujuan trade-in ── */}
          <section className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold">Tujuan Trade-In</h2>
              <p className="text-sm text-muted-foreground">
                Pilih apa yang ingin kamu lakukan dengan unit ini.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {PURPOSE_OPTIONS.map((option) => {
                const active = form.tujuan === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => set("tujuan", option.value)}
                    aria-pressed={active}
                    className={cn(
                      "flex flex-col gap-3 rounded-xl border bg-card p-5 text-left transition-colors",
                      active
                        ? "border-primary ring-2 ring-primary"
                        : "border-border hover:border-primary/40 hover:bg-accent/40",
                    )}
                  >
                    <PurposeIllustration value={option.value} active={active} />
                    <div className="space-y-1.5">
                      <p className="flex items-center gap-2 text-sm font-semibold">
                        {option.title}
                        {active && <Check className="h-4 w-4 text-primary" />}
                      </p>
                      <p className="text-sm text-muted-foreground">{option.desc}</p>
                      <p className="text-sm text-muted-foreground">{option.hint}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </>
      )}

      {stage === 2 && (
        <>
          {/* ── Produk ── */}
          <fieldset className="space-y-3">
            <legend className="mb-2 text-base font-semibold">Jenis produk</legend>
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
              {TRADE_IN_PRODUCTS.map((product) => (
                <Chip
                  key={product}
                  active={form.produk === product}
                  className="shrink-0"
                  onClick={() => {
                    set("produk", product);
                    // Model yang cocok berbeda per jenis, jadi pilihan seri lama tidak berlaku.
                    set("seri", "");
                    setModelQuery("");
                    setModelFilter("");
                    setModelOpen(false);
                    if (product !== "iPhone") onUnsupported();
                  }}
                >
                  {product}
                </Chip>
              ))}
            </div>
          </fieldset>

          <Divider />

          <fieldset className="space-y-3">
            <legend className="mb-2 text-base font-semibold">Status unit</legend>
            <p className="text-sm text-muted-foreground">
              Status unit yang kamu bawa, bukan garansi unit yang kami jual.
              &ldquo;Resmi Indonesia&rdquo; mencakup iBox, Digimap, dan Blibli.
              Unit inter tidak kami terima.
            </p>
            <div className="flex flex-wrap gap-2">
              {TRADE_IN_WARRANTY_TYPES.map((warranty) => (
                <Chip
                  key={warranty.value}
                  active={form.tipe === warranty.value}
                  onClick={() => {
                    set("tipe", warranty.value);
                    set("seri", "");
                    set("series", "");
                    set("storage", "");
                    setModelQuery("");
                    setModelFilter("");
                    setModelOpen(false);
                  }}
                >
                  {warranty.label}
                </Chip>
              ))}
            </div>
            {form.tipe === "inter" && (
              <p className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                Unit inter tidak bisa kami terima. Trade-In hanya untuk unit
                Resmi Indonesia atau Resmi Bea Cukai. Pilih status unit yang
                sesuai, atau bawa unitnya ke toko untuk jual outright.
              </p>
            )}
          </fieldset>

          {form.produk === "iPhone" && form.tipe && form.tipe !== "inter" && (
            <>
              <Divider />

              <div className="space-y-2">
                <Label htmlFor="seri">Seri produk</Label>
                <div className="relative" ref={modelBoxRef}>
                  <Input
                    inputSize="xl"
                    id="seri"
                    autoComplete="off"
                    value={modelQuery}
                    placeholder="Cari model dari daftar produk kami"
                    onChange={(e) => {
                      const text = e.target.value;
                      setModelQuery(text);
                      setModelFilter(text);
                      set("seri", text.trim());
                      // Diketik manual: storage tidak diketahui, jadi harga
                      // ambil tidak bisa dihitung dan admin yang menghubungi.
                      set("series", text.trim());
                      set("storage", "");
                      setModelOpen(true);
                    }}
                    onFocus={() => {
                      // Teks yang sudah dipilih dibersihkan supaya mengetik
                      // tidak menyambung di belakang model lama.
                      setModelQuery("");
                      setModelFilter("");
                      setModelOpen(true);
                    }}
                    onClick={(e) => {
                      // Field yang sudah terisi dan diklik lagi: seluruh teks
                      // diseleksi supaya ketikan berikutnya menggantikannya.
                      e.currentTarget.select();
                    }}
                    onBlur={(e) => {
                      const next = e.relatedTarget as Node | null;
                      if (next && modelBoxRef.current?.contains(next)) return;
                      setModelOpen(false);
                      if (!modelQuery.trim()) setModelQuery(form.seri);
                    }}
                  />
                  {modelOpen && (
                    <ul
                      className={cn(
                        "absolute z-40 w-full overflow-auto overscroll-contain rounded-lg border border-border bg-card p-1 shadow-lg",
                        modelDropUp ? "bottom-full mb-1" : "top-full mt-1",
                      )}
                      style={{ maxHeight: modelMaxHeight }}
                    >
                      {modelsLoading ? (
                        <li className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Memuat daftar model...
                        </li>
                      ) : modelsError ? (
                        <li className="px-3 py-2 text-sm text-muted-foreground">
                          Daftar model tidak bisa dimuat. Tulis manual nama unitmu.
                        </li>
                      ) : modelMatches.length === 0 ? (
                        <li className="px-3 py-2 text-sm text-muted-foreground">
                          Model tidak ditemukan di daftar produk kami
                        </li>
                      ) : (
                        modelMatches.map((model) => (
                          <li key={model.name}>
                            <button
                              type="button"
                              // Mousedown dibatalkan supaya input tidak kehilangan
                              // fokus sebelum tombol diklik.
                              onMouseDown={(e) => e.preventDefault()}
                              className="w-full rounded-md px-3 py-2 text-left text-sm hover:bg-accent"
                              onClick={() => {
                                set("seri", model.name);
                                set("series", model.series);
                                set("storage", storageLabel(model.storageGb));
                                setModelQuery(model.name);
                                setModelFilter("");
                                setModelOpen(false);
                              }}
                            >
                              {model.name}
                            </button>
                          </li>
                        ))
                      )}
                    </ul>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">
                  Daftar model diambil dari produk yang kami jual. Ketik sebagian
                  nama, lalu pilih dari daftar yang muncul, atau tulis manual bila
                  modelmu tidak ada di daftar. Cek di Pengaturan &gt; Umum &gt;
                  Tentang.
                </p>
              </div>
            </>
          )}
        </>
      )}

      {stage === 3 && (
        <>
          {form.tipe === "inter" && (
            <p className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              Unit inter tidak bisa kami terima. Trade-In hanya untuk unit
              Resmi Indonesia atau Resmi Bea Cukai. Pilih status unit yang
              sesuai, atau bawa unitnya ke toko untuk jual outright.
            </p>
          )}

          {form.tipe !== "inter" && (
            <>
              {form.tipe === "id" ? (
                <YesNoQuestion
                  title="Apakah masih ada dus resmi (bukan OEM)?"
                  questionKey="dus"
                  description="Dus resmi iBox bertekstur di bagian depan dan ada stiker IMEI."
                  value={form.dus}
                  onChange={(value) => set("dus", value)}
                  yesTitle="Ya, ada dus resmi (iBox)"
                  yesDesc="Ada dus bertekstur beserta stiker IMEI."
                  noTitle="Dus OEM atau tidak ada"
                  noDesc="Dus polos tanpa tekstur dan tanpa stiker IMEI."
                />
              ) : (
                <YesNoQuestion
                  title="Apakah masih ada box original?"
                  questionKey="dus"
                  description="Box asli bawaan saat unit pertama dibeli."
                  value={form.dus}
                  onChange={(value) => set("dus", value)}
                  yesTitle="Ya, ada box original"
                  yesDesc="Box masih lengkap seperti bawaan unit baru."
                  noTitle="Tidak ada atau hanya box biasa"
                  noDesc="Box hilang, atau yang ada cuma box isi ulang."
                />
              )}

              <Divider />

              {form.tipe === "bc" && (
                <>
                  <fieldset className="space-y-2">
                    <legend className="text-sm font-semibold">Nomor IMEI</legend>
                    <p className="text-sm text-muted-foreground">
                      Ketik *#06# di aplikasi Telepon untuk melihat IMEI. Harus 15
                      digit.
                    </p>
                    <div className="mt-2 grid gap-3 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="imei1">IMEI 1</Label>
                        <Input
                          inputSize="xl"
                          id="imei1"
                          inputMode="numeric"
                          maxLength={15}
                          value={form.imei1}
                          onChange={(e) =>
                            set("imei1", e.target.value.replace(/\D/g, ""))
                          }
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="imei2">IMEI 2</Label>
                        <Input
                          inputSize="xl"
                          id="imei2"
                          inputMode="numeric"
                          maxLength={15}
                          value={form.imei2}
                          onChange={(e) =>
                            set("imei2", e.target.value.replace(/\D/g, ""))
                          }
                        />
                      </div>
                    </div>
                  </fieldset>

                  <Divider />
                </>
              )}

              <YesNoQuestion
                title="Apakah unit menyala normal?"
                questionKey="menyala"
                description="Nyalakan dan cek semua fungsi dasar: layar menyala, tombol bekerja, dan tidak restart sendiri."
                value={form.menyala}
                onChange={(value) => set("menyala", value)}
                yesTitle="Ya, menyala normal"
                yesDesc="Semua fungsi dasar berjalan tanpa gangguan."
                noTitle="Tidak, ada yang tidak menyala atau sering restart"
                noDesc="Layar mati, tombol tidak merespons, atau unit restart sendiri."
              />

              <Divider />

              <YesNoQuestion
                title="Apakah IMEI unit ini bersih?"
                questionKey="imeiStatus"
                description="IMEI yang sudah dipakai atau terdaftar di operator lain tidak bisa kami terima."
                value={form.imeiStatus}
                onChange={(value) => set("imeiStatus", value)}
                yesTitle="Ya, IMEI normal dan milik saya"
                yesDesc="Unit ini milik saya dan belum pernah dipakai atau dijual."
                noTitle="Tidak, IMEI pernah dipakai atau terdaftar di operator lain"
                noDesc="IMEI sudah pernah dipakai unit lain atau terdaftar di operator."
              />

              <Divider />

              <YesNoQuestion
                title="Apakah baterainya original Apple?"
                questionKey="bateraiOri"
                description="Baterai pengganti non-original memotong nilai ambil lebih besar."
                value={form.bateraiOri}
                onChange={(value) => set("bateraiOri", value)}
                yesTitle="Ya, baterai original Apple"
                yesDesc="Baterai bawaan unit, sama dengan bawaan pabrik."
                noTitle="Tidak, baterai sudah diganti"
                noDesc="Baterai sudah diganti dengan komponen non-original."
              />

              <Divider />

              <SimpleQuestion
                title="Grade fisik unit"
                name="grade"
                description="Kondisi fisik keseluruhan: lecet, goresan, atau retak di bodi dan kaca layar."
                options={TRADE_IN_PHYSICAL_GRADES.map((grade) => ({
                  value: grade.value,
                  label: grade.label,
                  note: grade.desc,
                }))}
                value={form.grade}
                onChange={(value) => set("grade", value)}
              />

              <Divider />

              <YesNoQuestion
                title="Apakah masih ada charger/adaptor original?"
                questionKey="charger"
                description="Charger asli biasanya sudah ada di dalam box."
                value={form.charger}
                onChange={(value) => set("charger", value)}
                yesTitle="Ya, ada charger original"
                yesDesc="Charger dan kabelnya masih lengkap."
                noTitle="Tidak ada atau bukan original"
                noDesc="Charger hilang, atau yang ada cuma adaptor biasa."
              />

              <Divider />

              <YesNoQuestion
                title="Apakah garansinya masih aktif?"
                questionKey="garansi"
                description="Garansi yang masih aktif menambah nilai ambil unit."
                value={form.garansi}
                onChange={(value) => set("garansi", value)}
                yesTitle="Ya, garansi masih aktif"
                yesDesc="Masih dalam masa garansi resmi."
                noTitle="Tidak, garansi sudah habis"
                noDesc="Sudah lewat masa garansi atau tidak bergaransi."
              />

              <Divider />

              <YesNoQuestion
                title="Apakah unit ini pernah dibeli di Ivalora?"
                questionKey="beliIvalora"
                description="Unit yang dulu dibeli di Ivalora dapat bonus tambahan pada estimasi."
                value={form.beliIvalora}
                onChange={(value) => set("beliIvalora", value)}
                yesTitle="Ya, pernah dibeli di Ivalora"
                yesDesc="Ada bukti pembelian atau riwayat di toko kami."
                noTitle="Tidak, dibeli di tempat lain"
                noDesc="Unit ini dibeli di luar Ivalora."
              />

              <Divider />
            </>
          )}

          <>
            <SimpleQuestion
              title="Kondisi iCloud"
              name="icloud"
              description="Unit harus bisa logout dari iCloud dan di-reset pabrik, apa pun alasannya."
              options={[
                {
                  value: "ya",
                  label: "Saya tahu email dan kata sandi Apple ID",
                  note: "Jadi bisa logout akun dan reset pabrik.",
                },
                {
                  value: "tidak",
                  label: "Saya tidak tahu email dan atau kata sandinya",
                  note: "Belum bisa logout dan reset pabrik.",
                },
              ]}
              value={form.icloud}
              onChange={(value) => set("icloud", value)}
            />
            {form.icloud === "tidak" && (
              <p className="mt-3 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                Trade-In belum bisa dilanjutkan. Pulihkan akses Apple ID di
                iforgot.apple.com, lalu isi form ini lagi.
              </p>
            )}
          </>
        </>
      )}
    </div>
  );
}

/** Ajakan login — satu-satunya isi halaman trade-in sebelum customer masuk. */
function LoginGate() {
  return (
    <div className="mx-auto max-w-md space-y-4 rounded-xl border border-border bg-card p-5">
      <div className="space-y-1.5">
        <h2 className="text-lg font-semibold">Data pemohon</h2>
        <p className="text-sm font-medium">Masuk dulu untuk mengisi data unit</p>
        <p className="text-sm text-muted-foreground">
          Trade-In memakai akun kamu sebagai pemilik unit, jadi nama dan nomor WhatsApp
          bisa terisi otomatis. Setelah login, form di bawah langsung terisi.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild className="gap-2">
          <Link to="/login?redirect=/trade-in">
            <LogIn className="h-4 w-4" />
            Masuk
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/register">Daftar akun</Link>
        </Button>
      </div>
    </div>
  );
}

/** Garis pemisah antar kelompok pertanyaan di form data unit. */
function Divider() {
  return <div className="border-t border-border" />;
}

/**
 * Pertanyaan syarat (bukan butir QC): judul + keterangan, lalu pilihan
 * sebagai daftar radio biasa. Sengaja tidak memakai kartu butir QC supaya
 * halaman data unit tetap ringan dibaca.
 */
function SimpleQuestion({
  title,
  name,
  description,
  options,
  value,
  onChange,
}: {
  title: string;
  name: string;
  description?: string;
  options: { value: string; label: string; note?: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-base font-semibold text-foreground">{title}</legend>
      {description && (
        <p className="rounded-lg border border-border border-l-[3px] border-l-primary bg-card px-3 py-2 text-sm italic leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}
      <div className="space-y-2">
        {options.map((option) => {
          const checked = value === option.value;
          return (
            <label
              key={option.value}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                checked
                  ? "border-primary bg-accent"
                  : "border-border bg-card hover:border-muted-foreground/50",
              )}
            >
              <input
                type="radio"
                name={name}
                checked={checked}
                onChange={() => onChange(option.value)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
              />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">
                  {option.label}
                </span>
                {option.note && (
                  <span className="mt-0.5 block text-sm text-muted-foreground">
                    {option.note}
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Pertanyaan kondisi dengan dua pilihan: ya atau tidak. */
function YesNoQuestion({
  title,
  questionKey,
  description,
  value,
  onChange,
  yesTitle,
  yesDesc,
  noTitle,
  noDesc,
}: {
  title: string;
  questionKey?: string;
  description?: string;
  value: string;
  onChange: (value: string) => void;
  yesTitle: string;
  yesDesc?: string;
  noTitle: string;
  noDesc?: string;
}) {
  return (
    <SimpleQuestion
      title={title}
      name={questionKey ?? title}
      description={description}
      options={[
        { value: "ya", label: yesTitle, note: yesDesc },
        { value: "tidak", label: noTitle, note: noDesc },
      ]}
      value={value}
      onChange={onChange}
    />
  );
}

/** Format rupiah tanpa "Rp" supaya bisa disusun jadi rentang. */
function rupiah(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  return `Rp ${Math.round(value).toLocaleString("id-ID")}`;
}

/**
 * Kartu estimasi harga. Angkanya memakai sel H15 sheet 'Trade-In Simulator'
 * (ESTIMASI HARGA AMBIL, sudah termasuk bonus) — satu nilai, bukan rentang.
 * Kalau unitnya perlu dilihat admin / tidak diterima, kartu ini hanya
 * menampilkan penjelasannya.
 */
function EstimateCard({
  estimate,
  error,
}: {
  estimate: TradeInEstimate | null;
  error?: string | null;
}) {
  if (error) {
    return (
      <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
        Estimasi belum bisa dihitung: {error}
      </div>
    );
  }
  if (!estimate) return null;
  const ditolak = estimate.kode.startsWith("ditolak");
  const tone = ditolak
    ? "border-destructive/40 bg-destructive/10"
    : estimate.kode === "estimasi"
      ? "border-success/40 bg-success-bg"
      : "border-warning/40 bg-warning-bg";
  return (
    <div className={cn("space-y-1 rounded-xl border p-4", tone)}>
      <p className="text-sm font-semibold">Estimasi harga trade-in</p>
      {estimate.kode === "estimasi" ? (
        <p className="text-xl font-bold">{rupiah(estimate.estimasi)}</p>
      ) : null}
      <p className="text-sm text-muted-foreground">{estimate.pesan}</p>
    </div>
  );
}

/** Ilustrasi pilihan tujuan trade-in. */
function PurposeIllustration({ value, active }: { value: string; active: boolean }) {
  const label =
    value === "tukar_tambah"
      ? "Ilustrasi tukar tambah: dua iPhone saling bertukar"
      : "Ilustrasi jual putus: iPhone dijual tanpa tukar";

  if (value === "tukar_tambah") {
    return (
      <svg
        viewBox="0 0 160 96"
        className={cn("h-24 w-full", active ? "text-primary" : "text-muted-foreground")}
        role="img"
        aria-label={label}
      >
        <rect x="10" y="16" width="40" height="62" rx="9" fill="none" stroke="currentColor" strokeWidth="2.5" />
        <rect x="17" y="25" width="26" height="44" rx="3" fill="currentColor" opacity=".2" />
        <circle cx="30" cy="73" r="2.2" fill="currentColor" />
        <rect x="110" y="16" width="40" height="62" rx="9" fill="none" stroke="currentColor" strokeWidth="2.5" />
        <rect x="117" y="25" width="26" height="44" rx="3" fill="currentColor" opacity=".2" />
        <circle cx="130" cy="73" r="2.2" fill="currentColor" />
        <path d="M58 36h38" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M90 30l7 6-7 6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M102 60H64" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M70 54l-7 6 7 6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 160 96"
      className={cn("h-24 w-full", active ? "text-primary" : "text-muted-foreground")}
      role="img"
      aria-label={label}
    >
      <rect x="12" y="16" width="40" height="62" rx="9" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <rect x="19" y="25" width="26" height="44" rx="3" fill="currentColor" opacity=".2" />
      <circle cx="32" cy="73" r="2.2" fill="currentColor" />
      <path d="M60 47h34" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M88 41l7 6-7 6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M110 32h22a5 5 0 0 1 5 5v22a5 5 0 0 1-5 5h-22l-13-13a3 3 0 0 1 0-4z" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="119" cy="48" r="3.5" fill="currentColor" />
    </svg>
  );
}

function StepGroups({
  answers,
  onChange,
  onPreview,
}: {
  answers: Record<string, AnswerValue>;
  onChange: (id: string, value: string, multiple?: boolean) => void;
  onPreview: (preview: { group: string; value: string } | null) => void;
}) {
  return (
    <>
      {TRADE_IN_GROUPS.map((group) => {
        const selected = answers[group.id];
        const selectedValues = Array.isArray(selected)
          ? selected
          : selected
            ? [selected]
            : [];
        return (
          <QcQuestionCard
            key={group.id}
            id={group.id}
            title={group.title}
            hint={group.description}
            icon={TRADE_IN_QUESTION_ICONS[group.id]}
            options={group.options}
            selected={selectedValues}
            multiple={group.multiple}
            onChange={(value) => onChange(group.id, value, group.multiple)}
            onPreview={(value) =>
              onPreview(value ? { group: group.id, value } : null)
            }
          />
        );
      })}
    </>
  );
}

function StepItems({
  items,
  answers,
  onChange,
  onPreview,
  renameFaceId,
}: {
  items: TradeInItem[];
  answers: Record<string, AnswerValue>;
  onChange: (id: string, value: string, multiple?: boolean) => void;
  onPreview: (preview: { group: string; value: string } | null) => void;
  renameFaceId?: boolean;
}) {
  return (
    <>
      {items.map((item) => {
        const selected = answers[item.id];
        const selectedValues = Array.isArray(selected)
          ? selected
          : selected
            ? [selected]
            : [];
        return (
          <QcQuestionCard
            key={item.id}
            id={item.id}
            title={renameFaceId && item.id === "faceid" ? "Touch ID" : item.title}
            hint={item.how}
            icon={TRADE_IN_QUESTION_ICONS[item.id]}
            options={item.options}
            selected={selectedValues}
            onChange={(value) => onChange(item.id, value)}
            onPreview={(value) =>
              onPreview(value ? { group: item.id, value } : null)
            }
          />
        );
      })}
    </>
  );
}

function Chip({
  active,
  onClick,
  children,
  className,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "min-h-[44px] rounded-lg border px-5 py-2.5 text-base font-medium transition-colors",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card hover:border-muted-foreground/50",
        className,
      )}
    >
      {children}
    </button>
  );
}
