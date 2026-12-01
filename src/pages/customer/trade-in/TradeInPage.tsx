import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { User } from "@supabase/supabase-js";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  ChevronRight,
  Loader2,
  LogIn,
  MonitorSmartphone,
  RotateCcw,
  Smartphone,
  UserCheck,
  Volume2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TradeInDevice } from "@/components/trade-in/TradeInDevice";
import {
  TRADE_IN_AUDIO_ITEMS,
  TRADE_IN_GROUPS,
  TRADE_IN_MODELS,
  TRADE_IN_PRODUCTS,
  TRADE_IN_SENSOR_ITEMS,
  TRADE_IN_STEPS,
  TRADE_IN_WARRANTY_TYPES,
  hasTouchId,
  isProSeries,
  sensorItemsFor,
  type TradeInGroup,
  type TradeInItem,
} from "@/components/trade-in/questionnaire";
import { useCustomerAuth } from "@/contexts/customer/CustomerAuthContext";
import { submitTradeInRequest } from "@/integrations/supabase/trade-in";
import { supabaseCustomer } from "@/integrations/supabase/customer-client";
import { cn } from "@/lib/utils";

interface TradeInForm {
  nama: string;
  email: string;
  wa: string;
  tujuan: string;
  produk: string;
  tipe: string;
  seri: string;
  dus: string;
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
  dus: "",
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


/** Ikon step di topbar. */
const STEP_ICONS = {
  unit: Smartphone,
  screen: MonitorSmartphone,
  sensor: Camera,
  audio: Volume2,
} as const;

const CAPTIONS = [
  "Isi data unit. Ilustrasi ikut berubah mengikuti pilihanmu.",
  "Arahkan kursor ke pilihan untuk melihat contohnya.",
  "Bagian yang dites akan disorot di ilustrasi.",
  "Hampir selesai. Tinggal suara dan konektivitas.",
];

export default function TradeInPage() {
  const { user, isLoading: authLoading } = useCustomerAuth();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<TradeInForm>(EMPTY_FORM);
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({});
  const [preview, setPreview] = useState<{ group: string; value: string } | null>(null);
  const [modelQuery, setModelQuery] = useState("");
  const [modelOpen, setModelOpen] = useState(false);
  const [unsupportedOpen, setUnsupportedOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);

  const set = <K extends keyof TradeInForm>(key: K, value: TradeInForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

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

  const sensorItems = useMemo(() => sensorItemsFor(form.seri), [form.seri]);

  /** Belum login: form disembunyikan sepenuhnya, hanya ajakan login yang tampil. */
  const gated = !authLoading && !user;

  const missing = useMemo(() => {
    const list: string[] = [];
    if (step === 0) {
      if (!user) list.push("login");
      if (!form.tujuan) list.push("tujuan trade-in");
      if (!form.nama.trim()) list.push("nama");
      if (!/^(\+?62|0)8\d{7,12}$/.test(form.wa.replace(/[\s-]/g, "")))
        list.push("nomor WhatsApp");
      if (form.produk !== "iPhone") list.push("jenis produk");
      if (!form.tipe) list.push("tipe");
      if (!form.seri) list.push("seri produk");
      if (form.icloud !== "ya")
        list.push(form.icloud ? "akses iCloud" : "kondisi iCloud");
      if (form.tipe === "id" && !form.dus) list.push("dus resmi");
      if (
        form.tipe === "bc" &&
        !(/^\d{15}$/.test(form.imei1) && /^\d{15}$/.test(form.imei2))
      )
        list.push("IMEI 1 dan 2 (15 digit)");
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
  }, [step, form, answers, sensorItems, user]);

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
  };

  const modelMatches = useMemo(() => {
    const query = modelQuery.trim().toLowerCase();
    if (!query) return [];
    return TRADE_IN_MODELS.filter((m) => m.toLowerCase().includes(query)).slice(0, 12);
  }, [modelQuery]);

  const device = useMemo(() => {
    let group = preview?.group ?? "";
    let value = preview?.value ?? "ok";
    let focus = "";

    if (group) {
      const selected = answers[group];
      if (Array.isArray(selected)) value = selected.join(" ");
    } else if (step === 1) {
      const firstGroup = TRADE_IN_GROUPS.find((g) => answers[g.id]);
      if (firstGroup) {
        const selected = answers[firstGroup.id];
        group = firstGroup.id;
        value = Array.isArray(selected) ? selected.join(" ") : String(selected);
      }
    }

    if (step === 2 || step === 3) {
      const items = step === 2 ? sensorItems : TRADE_IN_AUDIO_ITEMS;
      const item = items.find((i) => answers[i.id]);
      if (item && !group) {
        group = item.id;
        value = String(answers[item.id]);
        if (!["faceid", "prox", "tt", "cam", "flash", "gyro", "vib"].includes(item.id))
          focus = item.focus;
      }
    }

    return {
      group,
      value: value || "ok",
      focus,
      model: (form.seri
        ? hasTouchId(form.seri)
          ? "home"
          : /(14 Pro|1[5-9])/.test(form.seri)
            ? "island"
            : "notch"
        : "island") as "home" | "island" | "notch",
      pro: isProSeries(form.seri),
    };
  }, [preview, step, answers, sensorItems, form.seri]);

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

  const goNext = async () => {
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

  const reset = () => {
    setForm(EMPTY_FORM);
    setAnswers({});
    setStep(0);
    setSubmitted(false);
    setPreview(null);
    setModelQuery("");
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
    <div className="min-h-screen bg-background text-foreground">
      <div ref={topbarRef} className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2 text-sm font-semibold hover:underline"
          >
            <span className="h-5 w-5 rounded-full bg-primary" />
            <span className="hidden sm:inline">Ivalora Gadget</span>
            <span className="font-medium text-muted-foreground">Trade-In</span>
          </Link>

          <nav className="hidden shrink-0 items-center gap-1 md:flex">
            {[
              { label: "Beranda", href: "/" },
              { label: "Katalog", href: "/katalog" },
              { label: "Trade-In", href: "/trade-in" },
            ].map((l) => (
              <Link
                key={l.href}
                to={l.href}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors hover:bg-accent",
                  l.href === "/trade-in"
                    ? "bg-accent text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {l.label}
              </Link>
            ))}
          </nav>

          <ol className="ml-auto flex min-w-0 items-center gap-1.5 overflow-x-auto">
            {TRADE_IN_STEPS.map((s, index) => {
              const isDone = submitted || index < step;
              const isActive = !submitted && index === step;
              const Icon = STEP_ICONS[s.key];
              return (
                <li key={s.key} className="flex shrink-0 items-center gap-1.5">
                  {index > 0 && (
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50" />
                  )}
                  <span
                    className={cn(
                      "flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors",
                      isActive
                        ? "border-primary bg-primary text-primary-foreground"
                        : isDone
                          ? "border-success/40 bg-success-bg text-success"
                          : "border-border bg-card text-muted-foreground",
                    )}
                  >
                    {isDone ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Icon className="h-3.5 w-3.5" />
                    )}
                    <span className="hidden sm:inline">{s.title}</span>
                    <span className="sm:hidden">{index + 1}</span>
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
              <p className="text-xs text-muted-foreground">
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
                {step === 2 && "Sensor dan kamera"}
                {step === 3 && "Suara dan konektivitas"}
              </h1>
              <p className="mt-2 max-w-prose text-muted-foreground">
                {gated &&
                  "Pengecekan unit butuh akun supaya data pemohon dan kontakmu langsung terisi."}
                {step === 0 && !gated &&
                  "Isi data singkat dulu. Harga pasti ditentukan teknisi setelah unit dicek, dan estimasinya tidak mengikat."}
                {step === 1 && "Arahkan kursor ke pilihan untuk melihat contohnya di ilustrasi."}
                {step === 2 &&
                  `Tes tiap fungsi dengan cara yang tertulis, lalu pilih hasilnya.${
                    isProSeries(form.seri)
                      ? ""
                      : " LIDAR tidak ditampilkan karena seri kamu bukan Pro."
                  }`}
                {step === 3 && "Tinggal beberapa tes lagi."}
              </p>

              <div className="mt-8 space-y-8">
                {step === 0 && (
                  <StepUnit
                    form={form}
                    set={set}
                    modelQuery={modelQuery}
                    setModelQuery={setModelQuery}
                    modelOpen={modelOpen}
                    setModelOpen={setModelOpen}
                    modelMatches={modelMatches}
                    onUnsupported={() => setUnsupportedOpen(true)}
                    user={user}
                    authLoading={authLoading}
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
                    renameFaceId={hasTouchId(form.seri)}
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
                        id="bh"
                        type="number"
                        min={1}
                        max={100}
                        value={form.bh}
                        onChange={(e) => set("bh", e.target.value)}
                        className="max-w-[140px]"
                      />
                      <p className="text-xs text-muted-foreground">
                        Pengaturan &gt; Baterai &gt; Kesehatan Baterai.
                      </p>
                    </div>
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
          <div className="rounded-xl border border-border bg-muted p-5">
            <div className="mx-auto max-w-[220px]">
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
              ) : (
                CAPTIONS[step]
              )}
            </p>
          </div>
        </aside>
        )}
      </div>

      {!submitted && !gated && (
        <div className="sticky bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
            <Button
              variant="outline"
              onClick={() => {
                setStep(Math.max(0, step - 1));
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              disabled={step === 0}
              className="gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Kembali
            </Button>
            <div
              className={cn(
                "flex-1 rounded-lg border px-3 py-2 text-center text-xs font-semibold",
                missing.length > 0
                  ? "border-destructive/40 bg-destructive/10 text-destructive"
                  : "border-success/40 bg-success/10 text-success",
              )}
            >
              {missing.length > 0
                ? `Lengkapi: ${missing.slice(0, 3).join(", ")}${
                    missing.length > 3 ? ` dan ${missing.length - 3} lainnya` : ""
                  }`
                : "Siap lanjut."}
            </div>
            <Button onClick={goNext} disabled={missing.length > 0 || submitting} className="gap-2">
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {step === TRADE_IN_STEPS.length - 1 ? "Kirim pengecekan" : "Lanjut"}
              {!submitting && step < TRADE_IN_STEPS.length - 1 && (
                <ArrowRight className="h-4 w-4" />
              )}
            </Button>
          </div>
          {submitError && (
            <div className="mx-auto max-w-6xl px-4 pb-3">
              <p className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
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
  modelOpen,
  setModelOpen,
  modelMatches,
  onUnsupported,
  user,
  authLoading,
}: {
  form: TradeInForm;
  set: <K extends keyof TradeInForm>(key: K, value: TradeInForm[K]) => void;
  modelQuery: string;
  setModelQuery: (value: string) => void;
  modelOpen: boolean;
  setModelOpen: (value: boolean) => void;
  modelMatches: string[];
  onUnsupported: () => void;
  user: User | null;
  authLoading: boolean;
}) {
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
      {/* ── Data pemohon ── */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Data pemohon</h2>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-success-bg px-2.5 py-1 text-xs font-medium text-success">
            <UserCheck className="h-3.5 w-3.5" />
            Sudah login
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="nama">Nama</Label>
            <Input
              id="nama"
              value={form.nama}
              onChange={(e) => set("nama", e.target.value)}
              autoComplete="name"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="wa">Nomor WhatsApp</Label>
            <Input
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
            id="email"
            type="email"
            value={form.email}
            onChange={(e) => set("email", e.target.value)}
            autoComplete="email"
          />
        </div>

        <p className="text-xs text-muted-foreground">
          Terisi otomatis dari akun {user.email}. Ubah bila datanya tidak sesuai.
        </p>
      </section>

      <Divider />

      {/* ── Tujuan trade-in ── */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold">Tujuan Trade-In</h2>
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
                  "flex flex-col gap-3 rounded-xl border p-4 text-left transition-colors",
                  active
                    ? "border-primary bg-primary/5 ring-1 ring-primary"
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
                  <p className="text-xs text-muted-foreground">{option.hint}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <Divider />

      {/* ── Produk ── */}
      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-semibold">Jenis produk</legend>
        <div className="flex flex-wrap gap-2">
          {TRADE_IN_PRODUCTS.map((product) => (
            <Chip
              key={product}
              active={form.produk === product}
              onClick={() => {
                set("produk", product);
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
        <legend className="mb-2 text-sm font-semibold">Tipe produk</legend>
        <div className="flex flex-wrap gap-2">
          {TRADE_IN_WARRANTY_TYPES.map((warranty) => (
            <Chip
              key={warranty.value}
              active={form.tipe === warranty.value}
              onClick={() => {
                set("tipe", warranty.value);
                set("seri", "");
                setModelQuery("");
              }}
            >
              {warranty.label}
            </Chip>
          ))}
        </div>
      </fieldset>

      <Divider />

      <div className="relative space-y-2">
        <Label htmlFor="seri">Seri produk</Label>
        <Input
          id="seri"
          autoComplete="off"
          disabled={!form.tipe}
          value={form.seri}
          placeholder={form.tipe ? "Cari model, contoh: iPhone 13" : "Pilih tipe produk dulu"}
          onChange={(e) => {
            setModelQuery(e.target.value);
            setModelOpen(true);
          }}
          onFocus={() => setModelOpen(true)}
        />
        {modelOpen && form.tipe && (
          <ul className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-lg border border-border bg-card p-1 shadow-lg">
            {modelMatches.length === 0 ? (
              <li className="px-3 py-2 text-sm text-muted-foreground">
                Tidak ditemukan
              </li>
            ) : (
              modelMatches.map((model) => (
                <li key={model}>
                  <button
                    type="button"
                    className="w-full rounded-md px-3 py-2 text-left text-sm hover:bg-accent"
                    onClick={() => {
                      set("seri", model);
                      setModelQuery("");
                      setModelOpen(false);
                    }}
                  >
                    {model}
                  </button>
                </li>
              ))
            )}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">
          Ketik iPhone + nomor seri (11/12/13) + storage + warna. Contoh: iPhone 11
          64GB Green. Cek di Pengaturan &gt; Umum &gt; Tentang.
        </p>
      </div>

      {form.tipe === "id" && (
        <>
          <Divider />
          <fieldset className="space-y-3">
            <legend className="mb-2 text-sm font-semibold">
              Apakah masih ada dus resmi (bukan OEM)?
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                {
                  value: "ya",
                  title: "Ya, ada dus resmi (iBox)",
                  desc: "Dus bertekstur di bagian depan dan ada stiker IMEI.",
                },
                {
                  value: "tidak",
                  title: "Dus OEM atau tidak ada",
                  desc: "Dus polos tanpa tekstur dan tanpa stiker IMEI.",
                },
              ].map((option) => (
                <OptionCard
                  key={option.value}
                  title={option.title}
                  description={option.desc}
                  checked={form.dus === option.value}
                  onChange={() => set("dus", option.value)}
                />
              ))}
            </div>
          </fieldset>
        </>
      )}

      {form.tipe === "bc" && (
        <>
          <Divider />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="imei1">IMEI 1</Label>
              <Input
                id="imei1"
                inputMode="numeric"
                maxLength={15}
                value={form.imei1}
                onChange={(e) => set("imei1", e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="imei2">IMEI 2</Label>
              <Input
                id="imei2"
                inputMode="numeric"
                maxLength={15}
                value={form.imei2}
                onChange={(e) => set("imei2", e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <p className="text-xs text-muted-foreground sm:col-span-2">
              Ketik *#06# di aplikasi Telepon untuk melihat IMEI. Harus 15 digit.
            </p>
          </div>
        </>
      )}

      <Divider />

      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-semibold">Kondisi iCloud</legend>
        <p className="text-sm text-muted-foreground">
          Unit harus bisa logout dari iCloud dan di-reset pabrik, apa pun alasannya.
        </p>
        <OptionCard
          title="Saya tahu email dan kata sandi Apple ID"
          description="Jadi bisa logout akun dan reset pabrik."
          checked={form.icloud === "ya"}
          onChange={() => set("icloud", "ya")}
        />
        <OptionCard
          title="Saya tidak tahu email dan atau kata sandinya"
          description="Belum bisa logout dan reset pabrik."
          checked={form.icloud === "tidak"}
          onChange={() => set("icloud", "tidak")}
        />
        {form.icloud === "tidak" && (
          <p className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            Trade-In belum bisa dilanjutkan. Pulihkan akses Apple ID di
            iforgot.apple.com, lalu isi form ini lagi.
          </p>
        )}
      </fieldset>
    </div>
  );
}

/** Ajakan login — satu-satunya isi halaman trade-in sebelum customer masuk. */
function LoginGate() {
  return (
    <div className="mx-auto max-w-md space-y-4 rounded-xl border border-border bg-card p-5">
      <div className="space-y-1.5">
        <h2 className="text-base font-semibold">Data pemohon</h2>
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
      {TRADE_IN_GROUPS.map((group) => (
        <fieldset key={group.id} id={`qc-${group.id}`} className="scroll-mt-32 space-y-3">
          <legend className="text-sm font-semibold">{group.title}</legend>
          <p className="text-sm text-muted-foreground">{group.description}</p>
          <div className="space-y-2">
            {group.options.map((option) => {
              const selected = answers[group.id];
              const checked = Array.isArray(selected)
                ? selected.includes(option.value)
                : selected === option.value;
              return (
                <OptionCard
                  key={option.value}
                  title={option.label}
                  description={option.note}
                  confirm={option.confirm}
                  checked={checked}
                  multiple={group.multiple}
                  onMouseEnter={() =>
                    onPreview({ group: group.id, value: option.value })
                  }
                  onMouseLeave={() => onPreview(null)}
                  onFocus={() => onPreview({ group: group.id, value: option.value })}
                  onChange={() => onChange(group.id, option.value, group.multiple)}
                />
              );
            })}
          </div>
        </fieldset>
      ))}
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
      {items.map((item) => (
        <fieldset key={item.id} id={`qc-${item.id}`} className="scroll-mt-32 space-y-3">
          <legend className="text-sm font-semibold">
            {renameFaceId && item.id === "faceid" ? "Touch ID" : item.title}
          </legend>
          <p className="text-sm text-muted-foreground">{item.how}</p>
          <div className="flex flex-wrap gap-2">
            {item.options.map((option) => {
              const selected = answers[item.id];
              const checked = Array.isArray(selected)
                ? selected.includes(option.value)
                : selected === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => onChange(item.id, option.value)}
                  onMouseEnter={() =>
                    onPreview({ group: item.id, value: option.value })
                  }
                  onMouseLeave={() => onPreview(null)}
                  onFocus={() => onPreview({ group: item.id, value: option.value })}
                  onBlur={() => onPreview(null)}
                  className={cn(
                    "min-h-[34px] rounded-lg border px-3.5 py-1.5 text-sm font-medium transition-colors",
                    checked
                      ? option.value === "ok"
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-warning bg-warning text-warning-foreground"
                      : "border-border bg-card hover:border-muted-foreground/50",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
    </>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "min-h-[34px] rounded-lg border px-3.5 py-1.5 text-sm font-medium transition-colors",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card hover:border-muted-foreground/50",
      )}
    >
      {children}
    </button>
  );
}

function OptionCard({
  title,
  description,
  confirm,
  checked,
  multiple,
  onChange,
  onMouseEnter,
  onMouseLeave,
  onFocus,
}: {
  title: string;
  description?: string;
  confirm?: string;
  checked: boolean;
  multiple?: boolean;
  onChange: () => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  onFocus?: () => void;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer gap-3 rounded-lg border p-3 transition-colors",
        checked ? "border-primary bg-accent" : "border-border bg-card hover:border-muted-foreground/50",
      )}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onFocus={onFocus}
    >
      {multiple ? (
        <Checkbox
          checked={checked}
          onCheckedChange={onChange}
          className="mt-0.5"
          aria-label={title}
        />
      ) : (
        <input
          type="radio"
          checked={checked}
          onChange={onChange}
          className="mt-1 h-4 w-4 shrink-0 accent-[hsl(var(--primary))]"
          aria-label={title}
        />
      )}
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{title}</span>
        {description && (
          <span className="block text-xs leading-relaxed text-muted-foreground">
            {description}
          </span>
        )}
        {checked && confirm && (
          <span className="mt-2 block rounded-md bg-info-bg px-2.5 py-1.5 text-xs text-foreground">
            {confirm}
          </span>
        )}
      </span>
    </label>
  );
}
