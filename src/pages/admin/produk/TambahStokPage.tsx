import { useState, useEffect, useRef, useCallback, useMemo, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Barcode,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  ClipboardCheck,
  Loader2,
  Layers,
  Package,
  Plus,
  Search,
  ShoppingCart,
  Store,
  Trash2,
  Upload,
  FileText,
  X,
} from "lucide-react";
import { useIsMobile } from "@/hooks/shared/use-mobile";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/admin/AuthContext";
import { useToast } from "@/hooks/shared/use-toast";
import { logActivity } from "@/lib/admin/laporan/activity-log";
import { resolveUploadUrl } from "@/lib/upload";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { QcChecklist, QcUnitList } from "@/components/admin/produk/QcChecklist";
import { ProductCombobox } from "@/components/admin/produk/ProductCombobox";
import {
  MasterProduct,
  WARRANTY_LABELS,
  WARRANTY_LABELS_LONG,
  CATEGORY_LABELS,
  STORAGE_OPTIONS,
  FIXED_RESMI_CATEGORIES,
  FIXED_RESMI_WARRANTY,
  HAS_STORAGE_CATEGORIES,
  HAS_COLOR_CATEGORIES,
  formatProductLabel,
  formatStorage,
  type WarrantyType,
  type ProductCategory,
} from "@/lib/admin/produk/master-products";
import {
  getTrackingType,
  ECOMMERCE_CHANNELS,
  type SoldChannel,
} from "@/lib/admin/produk/stock-units";
import {
  copyQcToEmpty,
  emptyQcValue,
  evaluateQc,
  formatFindings,
  getVisibleQcItems,
  type QcValue,
} from "@/lib/admin/produk/qc-checklist";
import {
  checkBcImeis,
  formatRegisteredAt,
  type BcImeiResult,
} from "@/lib/admin/produk/tasya-imei";
import { useStatusLabels } from "@/hooks/admin/use-status-labels";
import { cn } from "@/lib/utils";

type InputType = "single" | "bulk";
/** Untuk input massal: semua unit satu jenis produk, atau tiap unit beda jenis. */
type BulkProductMode = "same" | "different";
type PriceMode = "same" | "per_unit";
type WizardStep = "data" | "qc";
/** Identifier unit: IMEI (iPhone) atau Serial Number (iPad/MacBook/Watch/AirPods). */
type DeviceKind = "imei" | "serial";

/** Tipe garansi Bea Cukai — hanya tipe ini yang perlu pencocokan IMEI dengan DB. */
const BC_WARRANTY = "resmi_bc";

/** Satu unit = dua IMEI (dua device), jadi satu unit jadi dua baris stok. */
interface UnitGroup {
  key: string;
  imei1: string;
  imei2: string;
  /** Serial Number — dipakai kategori non-iPhone (iPad/MacBook/Watch/AirPods). */
  serialNumber: string;
  /** Jenis produk unit ini (dipakai saat mode bulk "beda jenis"). */
  category: ProductCategory | null;
  productId: string | null;
  /** Masih mengikuti produk default (belum diganti manual). */
  followsDefault: boolean;
  sellingPrice: string;
  costPrice: string;
  /** IMEI yang duplikat di daftar atau sudah terdaftar di DB. */
  badImeis: string[];
  /** Kondisi manual — hanya untuk unit tanpa checklist QC. */
  condition: "no_minus" | "minus";
  minusDescription: string;
}

/** Satu device = satu identifier = satu baris stok + satu checklist QC. */
interface Device {
  key: string;
  /** 1 & 2 = device dalam satu unit, 0 = unit ber-Serial Number. */
  slot: 1 | 2 | 0;
  imei: string;
  kind: DeviceKind;
  group: UnitGroup;
}

interface Branch {
  id: string;
  name: string;
  city: string | null;
}

interface Supplier {
  id: string;
  name: string;
}

interface WarrantyLabel {
  key: string;
  label: string;
}

const makeGroup = (key: string): UnitGroup => ({
  key,
  imei1: "",
  imei2: "",
  serialNumber: "",
  category: null,
  productId: null,
  followsDefault: true,
  sellingPrice: "",
  costPrice: "",
  badImeis: [],
  condition: "no_minus",
  minusDescription: "",
});

const isValidImei = (v: string) => v.length >= 14 && v.length <= 17 && /^\d+$/.test(v);

/** Catatan status registrasi CEIR yang ditampilkan di bawah field IMEI. */
function bcStatusNote(
  info: BcImeiResult | undefined,
  checking: boolean,
  manualConfirmed?: boolean,
): { text: string; className: string } | null {
  if (checking) {
    return { text: "Memeriksa registrasi Bea Cukai…", className: "text-muted-foreground" };
  }
  if (manualConfirmed) {
    return { text: "✓ Terdaftar di CEIR (dicek manual)", className: "text-success" };
  }
  if (!info) return null;
  if (info.status === "registered") {
    const date = formatRegisteredAt(info.registeredAt);
    return {
      text: `✓ Terdaftar di CEIR${date ? ` · ${date}` : ""}`,
      className: "text-success",
    };
  }
  if (info.status === "not_registered") {
    return {
      text: "✕ Tidak ditemukan di database CEIR Bea Cukai",
      className: "text-destructive",
    };
  }
  if (info.status === "invalid") {
    return { text: `✕ ${info.message}`, className: "text-destructive" };
  }
  return { text: `Gagal cek CEIR: ${info.message}`, className: "text-warning-foreground" };
}

/**
 * Card yang bisa diminimize: saat ditutup hanya judul + ringkasan yang terlihat,
 * jadi form utama (input unit) tetap dominan di layar.
 */
function CollapsibleCard({
  icon,
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  icon?: ReactNode;
  title: string;
  summary?: ReactNode;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 p-4 text-left transition-colors hover:bg-accent/50"
      >
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200",
            !open && "-rotate-90",
          )}
        />
        {icon}
        <span className="ds-h6 min-w-0 flex-1 truncate text-foreground">{title}</span>
        {summary ? (
          <span className="shrink-0 text-xs font-medium text-muted-foreground">{summary}</span>
        ) : null}
      </button>
      {open && <div className="space-y-3 border-t border-border p-4">{children}</div>}
    </div>
  );
}

export default function TambahStokPage() {
  const navigate = useNavigate();
  const { role, activeBranch, user } = useAuth();
  const { toast } = useToast();
  const isSuperAdmin = role === "super_admin";
  const isMobile = useIsMobile();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { statusLabels } = useStatusLabels();

  // ── Wizard ──────────────────────────────────────────────────
  const [step, setStep] = useState<WizardStep>("data");

  // ── Product ─────────────────────────────────────────────────
  const [products, setProducts] = useState<MasterProduct[]>([]);
  const [productSearch, setProductSearch] = useState("");
  const [productDropdownOpen, setProductDropdownOpen] = useState(false);
  /** Produk default — dipakai semua unit yang belum diganti manual. */
  const [selectedProduct, setSelectedProduct] = useState<MasterProduct | null>(null);
  const productRef = useRef<HTMLDivElement>(null);

  // ── Inline SKU creation ─────────────────────────────────────
  const [showSkuForm, setShowSkuForm] = useState(false);
  const [skuCategory, setSkuCategory] = useState<ProductCategory>("iphone");
  const [skuSeries, setSkuSeries] = useState("");
  const [skuStorage, setSkuStorage] = useState(128);
  const [skuColor, setSkuColor] = useState("");
  const [skuWarranty, setSkuWarranty] = useState<WarrantyType>("resmi_bc");
  const [skuCreating, setSkuCreating] = useState(false);

  useEffect(() => {
    if (FIXED_RESMI_CATEGORIES.includes(skuCategory)) {
      setSkuWarranty(FIXED_RESMI_WARRANTY);
    } else if (skuWarranty === FIXED_RESMI_WARRANTY) {
      setSkuWarranty("resmi_bc");
    }
  }, [skuCategory]);

  // ── Branch ──────────────────────────────────────────────────
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState(isSuperAdmin ? "" : (activeBranch?.id ?? ""));

  // ── Supplier ────────────────────────────────────────────────
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [warrantyLabels, setWarrantyLabels] = useState<WarrantyLabel[]>([]);
  const [supplierSearch, setSupplierSearch] = useState("");
  const [supplierDropdownOpen, setSupplierDropdownOpen] = useState(false);
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [creatingSupplier, setCreatingSupplier] = useState(false);
  const supplierRef = useRef<HTMLDivElement>(null);
  const [showNewSupplierInput, setShowNewSupplierInput] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState("");

  const [filterCategory, setFilterCategory] = useState<ProductCategory | "all">("all");

  const trackingType = selectedProduct ? getTrackingType(selectedProduct.category) : null;
  const isImeiMode = trackingType === "imei";

  // ── Serial number (serial-tracked categories) ───────────────
  const [serialNumber, setSerialNumber] = useState("");

  // ── Qty (accessory) ─────────────────────────────────────────
  const [qtyAvailable, setQtyAvailable] = useState("");
  const [costPricePerUnit, setCostPricePerUnit] = useState("");

  // ── Input type & harga ─────────────────────────────────────
  /** null = belum ditentukan; jenis input dipilih paling awal. */
  const [inputType, setInputType] = useState<InputType | null>(null);
  /** null = belum ditanya; untuk input massal wajib pilih dulu "sama" atau "beda". */
  const [bulkProductMode, setBulkProductMode] = useState<BulkProductMode | null>(null);
  const [bulkUnitCount, setBulkUnitCount] = useState(3);
  const [priceMode, setPriceMode] = useState<PriceMode>("same");

  const [priceModeAccVal, setPriceModeAccVal] = useState<string>("price-mode");

  // ── Bagian yang bisa diminimize ───────────────────────────
  /** Accordion: satu section yang terbuka. Minimze hanya terjadi saat user klik card lain. */
  const [openSection, setOpenSection] = useState<"jumlah" | "jenis" | "pengaturan" | null>(
    "jumlah",
  );

  // ── Unit ────────────────────────────────────────────────────
  const [singleGroup, setSingleGroup] = useState<UnitGroup>(makeGroup("g1"));
  const [bulkGroups, setBulkGroups] = useState<UnitGroup[]>([]);
  const [imeiText, setImeiText] = useState("");
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [bulkValidated, setBulkValidated] = useState(false);
  /** Hasil cek registrasi IMEI Bea Cukai di database CEIR, key = IMEI. */
  const [bcResults, setBcResults] = useState<Record<string, BcImeiResult>>({});
  const [bcChecking, setBcChecking] = useState(false);
  /** Foto bukti pengecekan manual di website Bea Cukai, key = IMEI → URL file. */
  const [bcEvidence, setBcEvidence] = useState<Record<string, string>>({});
  /** IMEI yang foto buktinya sedang diunggah. */
  const [bcUploading, setBcUploading] = useState<string | null>(null);
  /**
   * IMEI yang sudah dicek manual di website Bea Cukai oleh admin/officer.
   * Key = IMEI, value = catatan hasil pengecekan manual.
   */
  const [bcManualChecks, setBcManualChecks] = useState<Record<string, string>>({});

  // ── Shared fields ───────────────────────────────────────────
  const [sharedCondition, setSharedCondition] = useState<"no_minus" | "minus">("no_minus");
  const [sharedMinusDesc, setSharedMinusDesc] = useState("");
  const [sharedSellingPrice, setSharedSellingPrice] = useState("");
  const [sharedCostPrice, setSharedCostPrice] = useState("");
  const [sharedStatus, setSharedStatus] = useState<string>("available");
  const [soldChannel, setSoldChannel] = useState<SoldChannel | null>(null);
  const [nomorFaktur, setNomorFaktur] = useState("");
  const [dokumenFakturFile, setDokumenFakturFile] = useState<File | null>(null);
  const dokumenFakturRef = useRef<HTMLInputElement>(null);
  const [receivedAt, setReceivedAt] = useState(new Date().toISOString().split("T")[0]);
  const [estimatedArrival, setEstimatedArrival] = useState("");
  const [batchCode, setBatchCode] = useState("");
  const [batchCodeError, setBatchCodeError] = useState<string | null>(null);
  const [checkingBatch, setCheckingBatch] = useState(false);
  const [notes, setNotes] = useState("");

  // ── QC ──────────────────────────────────────────────────────
  const [qcValues, setQcValues] = useState<Record<string, QcValue>>({});
  const [activeQcIndex, setActiveQcIndex] = useState(0);

  // ── Load data ───────────────────────────────────────────────
  const fetchProducts = useCallback(async () => {
    const { data } = await supabase
      .from("master_products")
      .select("*")
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("series");
    setProducts((data as MasterProduct[]) ?? []);
  }, []);

  useEffect(() => {
    Promise.all([
      fetchProducts(),
      supabase
        .from("branches")
        .select("id, name, city")
        .eq("is_active", true)
        .order("name")
        .then(({ data }) => setBranches((data as Branch[]) ?? [])),
      supabase
        .from("suppliers")
        .select("*")
        .order("name")
        .then(({ data }) => setSuppliers((data as Supplier[]) ?? [])),
      supabase
        .from("warranty_labels")
        .select("key, label")
        .then(({ data }) => setWarrantyLabels((data as WarrantyLabel[]) ?? [])),
    ]);
  }, [fetchProducts]);

  useEffect(() => {
    const channel = supabase
      .channel("master_products_changes")
      .on("postgres_changes", { event: "*", schema: "public", table: "master_products" }, () => {
        fetchProducts();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchProducts]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (productRef.current && !productRef.current.contains(e.target as Node)) setProductDropdownOpen(false);
      if (supplierRef.current && !supplierRef.current.contains(e.target as Node)) setSupplierDropdownOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // ── Batch code duplicate check ──────────────────────────────
  useEffect(() => {
    if (!batchCode.trim()) {
      setBatchCodeError(null);
      return;
    }
    const timer = setTimeout(async () => {
      setCheckingBatch(true);
      const { data } = await supabase
        .from("stock_units")
        .select("id")
        .eq("batch_code", batchCode.trim())
        .limit(1);
      setBatchCodeError(data && data.length > 0 ? `Kode batch "${batchCode.trim()}" sudah digunakan` : null);
      setCheckingBatch(false);
    }, 500);
    return () => clearTimeout(timer);
  }, [batchCode]);

  const settingsRequiredFilled = useMemo(
    () => !!(branchId || sharedStatus !== "available") && !!receivedAt,
    [branchId, sharedStatus, receivedAt],
  );

  /** Label produk: seri + storage + warna + tipe garansi (sama dengan Master Produk). */
  const warrantyLabelMap = useMemo(
    () =>
      Object.fromEntries(
        warrantyLabels.length > 0
          ? warrantyLabels.map((w) => [w.key, w.label])
          : Object.entries(WARRANTY_LABELS),
      ),
    [warrantyLabels],
  );

  const productLabelOf = useCallback(
    (p: MasterProduct) =>
      formatProductLabel(
        p,
        p.warranty_type
          ? (warrantyLabelMap[p.warranty_type] ?? WARRANTY_LABELS[p.warranty_type as WarrantyType])
          : null,
      ),
    [warrantyLabelMap],
  );

  const filteredProducts = products.filter((p) => {
    const matchSearch = productLabelOf(p).toLowerCase().includes(productSearch.toLowerCase());
    const matchCat = filterCategory === "all" || p.category === filterCategory;
    return matchSearch && matchCat;
  });
  const filteredSuppliers = suppliers.filter((s) =>
    s.name.toLowerCase().includes(supplierSearch.toLowerCase()),
  );

  /** Mode bulk dengan tiap unit boleh beda jenis produk. */
  const isBulkDifferent = inputType === "bulk" && bulkProductMode === "different";
  /** Mode bulk dengan semua unit memakai jenis produk yang sama. */
  const isBulkSame = inputType === "bulk" && bulkProductMode === "same";
  /** Input massal tapi pertanyaan "sama atau beda" belum dijawab. */
  const isBulkUndecided = inputType === "bulk" && bulkProductMode === null;

  /** Produk yang boleh dipilih per unit — hanya satu kategori sesuai produk default. */
  const rowProducts = useMemo(
    () => (selectedProduct ? products.filter((p) => p.category === selectedProduct.category) : []),
    [products, selectedProduct],
  );

  const groups = useMemo(
    () => (inputType === "bulk" ? bulkGroups : inputType === "single" ? [singleGroup] : []),
    [inputType, bulkGroups, singleGroup],
  );

  /**
   * Update daftar unit bulk tanpa mengubah identitas array bila isinya sama.
   * Tanpa ini, tiap render memicu efek cek ulang → effect saling mereset → cek IMEI tidak pernah jalan.
   */
  const setBulkGroupsStable = useCallback((map: (list: UnitGroup[]) => UnitGroup[]) => {
    setBulkGroups((prev) => {
      const next = map(prev);
      const same = next.length === prev.length && next.every((g, i) => g === prev[i]);
      return same ? prev : next;
    });
  }, []);

  const productOf = useCallback(
    (group: UnitGroup) => products.find((p) => p.id === group.productId) ?? null,
    [products],
  );

  /** Jenis produk efektif sebuah unit. */
  const categoryOf = useCallback(
    (group: UnitGroup): ProductCategory | null => {
      if (isBulkDifferent) return group.category;
      return productOf(group)?.category ?? selectedProduct?.category ?? null;
    },
    [isBulkDifferent, productOf, selectedProduct],
  );

  /** Unit ini memakai IMEI (iPhone) atau Serial Number (kategori lainnya)? */
  const kindOf = useCallback(
    (group: UnitGroup): DeviceKind => {
      const cat = categoryOf(group);
      if (!cat) return "imei";
      return getTrackingType(cat) === "serial_number" ? "serial" : "imei";
    },
    [categoryOf],
  );

  /** Unit Bea Cukai wajib dicek ke DB; tipe garansi lain cukup cek duplikat di daftar. */
  const isBcGroup = useCallback(
    (group: UnitGroup) => productOf(group)?.warranty_type === BC_WARRANTY,
    [productOf],
  );

  const hasBcUnits = useMemo(
    () => selectedProduct?.warranty_type === BC_WARRANTY || groups.some(isBcGroup),
    [selectedProduct, groups, isBcGroup],
  );

  // ── Parse identifier (massal) — 2 IMEI berurutan = 1 unit ──
  /** Unit dengan produk default non-iPhone memakai 1 Serial Number per unit. */
  const bulkKind: DeviceKind =
    selectedProduct && getTrackingType(selectedProduct.category) === "serial_number"
      ? "serial"
      : "imei";

  const parseBulkGroups = useCallback(
    (text: string, previous: UnitGroup[]): UnitGroup[] => {
      const lines = text
        .split(/[\n,;]+/)
        .map((l) => l.trim())
        .filter(Boolean);
      const identifiers =
        bulkKind === "serial" ? lines : lines.filter((l) => isValidImei(l));

      const seen = new Set<string>();
      const dupImeis = new Set<string>();
      for (const id of identifiers) {
        if (seen.has(id)) dupImeis.add(id);
        seen.add(id);
      }

      const result: UnitGroup[] = [];
      for (let i = 0; i < identifiers.length; i += 2) {
        const imei1 = bulkKind === "serial" ? "" : identifiers[i];
        const imei2 = bulkKind === "serial" ? "" : (identifiers[i + 1] ?? "");
        const serialNumber = bulkKind === "serial" ? identifiers[i] : "";
        const prev = previous.find((g) => g.imei1 === imei1 && g.serialNumber === serialNumber);
        const bad = [imei1, imei2].filter((v) => v && dupImeis.has(v));
        result.push({
          key: prev?.key ?? `g${i / 2}`,
          imei1,
          imei2,
          serialNumber,
          category: prev?.category ?? selectedProduct?.category ?? null,
          productId: prev?.productId ?? selectedProduct?.id ?? null,
          followsDefault: prev?.followsDefault ?? true,
          sellingPrice: prev?.sellingPrice ?? sharedSellingPrice,
          costPrice: prev?.costPrice ?? sharedCostPrice,
          badImeis: [
            ...new Set([
              ...bad,
              ...(prev?.badImeis ?? []).filter((v) => v !== imei1 && v !== imei2),
            ]),
          ],
          condition: prev?.condition ?? "no_minus",
          minusDescription: prev?.minusDescription ?? "",
        });
      }
      return result;
    },
    [bulkKind, selectedProduct, sharedSellingPrice, sharedCostPrice],
  );

  // Auto-parse saat mengetik; pengecekan DB hanya untuk unit Bea Cukai.
  useEffect(() => {
    if (inputType !== "bulk" || isBulkDifferent || isBulkUndecided) return;
    const timer = setTimeout(() => {
      setBulkGroups(parseBulkGroups(imeiText, bulkGroups));
      setBulkValidated(false);
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imeiText, inputType, isBulkDifferent, selectedProduct?.id]);

  /** Cek IMEI Bea Cukai ke DB — mendeteksi IMEI yang sudah terdaftar. */
  const checkDuplicateImeis = useCallback(
    async (list: UnitGroup[]): Promise<UnitGroup[]> => {
      const targets = list
        .filter(isBcGroup)
        .flatMap((g) => [g.imei1, g.imei2])
        .filter((v) => v && isValidImei(v));
      if (targets.length === 0) return list;
      const { data } = await supabase.from("stock_units").select("imei").in("imei", targets);
      const existing = new Set((data ?? []).map((d: { imei: string | null }) => d.imei));
      return list.map((g) => {
        if (!isBcGroup(g)) return g;
        const hits = [g.imei1, g.imei2].filter((v) => v && existing.has(v));
        return hits.length
          ? { ...g, badImeis: [...new Set([...g.badImeis, ...hits])] }
          : g;
      });
    },
    [isBcGroup],
  );

  /** IMEI unit Bea Cukai yang belum pernah dicek ke database CEIR. */
  const pendingBcImeis = useCallback(
    (list: UnitGroup[], retry: string[] = []) => {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const g of list) {
        if (!isBcGroup(g)) continue;
        for (const raw of [g.imei1, g.imei2]) {
          const imei = raw.trim();
          if (!imei || seen.has(imei)) continue;
          seen.add(imei);
          if (bcResults[imei] && !retry.includes(imei)) continue;
          out.push(imei);
        }
      }
      return out;
    },
    [isBcGroup, bcResults],
  );

  /** Cek registrasi CEIR Bea Cukai untuk IMEI unit Bea Cukai yang belum diperiksa. */
  const runBcCheck = useCallback(
    async (list: UnitGroup[], retry: string[] = []) => {
      const targets = pendingBcImeis(list, retry);
      if (targets.length === 0) return;
      setBcChecking(true);
      const results = await checkBcImeis(targets);
      setBcResults((prev) => {
        const next = { ...prev };
        for (const r of results) next[r.imei] = r;
        return next;
      });
      setBcChecking(false);
    },
    [pendingBcImeis],
  );

  /**
   * IMEI Bea Cukai yang Tasya API tidak bisa verifikasi (tidak terdaftar / gagal).
   * Di situation ini admin/officer boleh mengonfirmasi cek manual, jadi foto
   * bukti tidak lagi dipaksa — cukup tandai "sudah dicek, hasilnya terdaftar".
   */
  const needsBcManualConfirm = useCallback(
    (imei: string) => {
      const v = imei.trim();
      const info = bcResults[v];
      if (!info) return false;
      if (info.status === "registered") return false;
      return !bcManualChecks[v];
    },
    [bcResults, bcManualChecks],
  );

  /**
   * IMEI Bea Cukai yang boleh disimpan: terdaftar di API, dikonfirmasi cek manual,
   * atau sudah ada foto bukti pengecekan.
   */
  const isBcCleared = useCallback(
    (imei: string) => {
      const v = imei.trim();
      if (!v) return true;
      if (bcResults[v]?.status === "registered") return true;
      if (bcManualChecks[v]) return true;
      if (bcEvidence[v]) return true;
      return false;
    },
    [bcResults, bcManualChecks, bcEvidence],
  );

  /** Unggah foto bukti pengecekan manual untuk satu IMEI. */
  const uploadBcEvidence = async (imei: string, file: File) => {
    setBcUploading(imei);
    try {
      const { uploadFile } = await import("@/lib/upload");
      const result = await uploadFile(file, "proofs");
      const v = imei.trim();
      setBcEvidence((prev) => ({ ...prev, [v]: result.url }));
      // Ada bukti foto = admin sudah cek manual di website Bea Cukai.
      setBcManualChecks((prev) => ({ ...prev, [v]: "Diverifikasi manual di website Bea Cukai" }));
      toast({ title: `Bukti IMEI ${v} berhasil diunggah` });
    } catch (e) {
      toast({
        title: "Gagal mengunggah bukti",
        description: (e as Error)?.message ?? "Upload gagal",
        variant: "destructive",
      });
    } finally {
      setBcUploading(null);
    }
  };

  /** Admin/officer sudah cek manual di website Bea Cukai → tandai IMEI ini terdaftar. */
  const confirmBcManualCheck = (imei: string) => {
    const v = imei.trim();
    if (!v) return;
    setBcManualChecks((prev) => ({ ...prev, [v]: "Diverifikasi manual di website Bea Cukai" }));
    toast({ title: `IMEI ${v} ditandai sudah dicek manual` });
  };

  /**
   * Masalah IMEI Bea Cukai yang belum beres: belum ditekan "Periksa IMEI", atau
   * Tasya API tidak memberi hasil sehingga konfirmasi cek manual belum dilakukan.
   */
  const bcBlockingIssues = useCallback((): string[] => {
    const issues: string[] = [];
    for (const [i, g] of groups.entries()) {
      if (!isBcGroup(g)) continue;
      const slots = [
        ["1", g.imei1],
        ["2", g.imei2],
      ] as const;
      for (const [label, value] of slots) {
        const v = value.trim();
        if (!v) continue;
        const info = bcResults[v];
        if (!info) {
          issues.push(`cek IMEI ${label} unit ${i + 1}`);
        } else if (!isBcCleared(v)) {
          issues.push(`konfirmasi cek manual IMEI ${label} unit ${i + 1}`);
        }
      }
    }
    return issues;
  }, [groups, isBcGroup, bcResults, isBcCleared]);

  /**
   * Simpan hasil cek IMEI Bea Cukai (termasuk bukti foto) untuk unit yang baru
   * disimpan, supaya jejaknya bisa ditelusuri saat klaim garansi.
   */
  const persistBcChecks = async (inserted: { id: string; imei: string }[]) => {
    const rows = inserted.flatMap((unit) => {
      const imei = unit.imei.trim();
      const info = bcResults[imei];
      const manualNote = bcManualChecks[imei];
      if (!info && !manualNote) return [];
      // Konfirmasi manual dicatat sebagai "terdaftar" dengan sumber "manual".
      const manual = !!manualNote;
      return [
        {
          stock_unit_id: unit.id,
          imei: unit.imei,
          status: manual ? "registered" : info!.status,
          source: manual ? "manual" : "api",
          registered_at: manual ? null : info!.registeredAt,
          message: manual ? manualNote : info!.message,
          evidence_url: bcEvidence[imei] ?? null,
          checked_at: new Date().toISOString(),
          checked_by: user?.id ?? null,
        },
      ];
    });
    if (rows.length === 0) return;
    const { error } = await supabase
      .from("stock_unit_bc_checks")
      .upsert(rows as never[], { onConflict: "stock_unit_id" });
    if (error) {
      toast({
        title: "Unit tersimpan, tetapi hasil cek IMEI Bea Cukai gagal disimpan",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleParseAndCheck = async () => {
    const parsed = parseBulkGroups(imeiText, bulkGroups);
    setChecking(true);
    const withDb = await checkDuplicateImeis(parsed);
    setChecking(false);
    setBulkGroups(withDb);
    setBulkValidated(true);
  };

  // Cek otomatis IMEI Bea Cukai (mode satuan & mode bulk beda jenis).
  useEffect(() => {
    if (inputType === null) return;
    if (inputType === "bulk" && !isBulkDifferent) return; // pakai tombol "Validasi IMEI"
    const timer = setTimeout(async () => {
      const targets = groups
        .filter(isBcGroup)
        .flatMap((g) => [g.imei1, g.imei2])
        .filter((v) => v && isValidImei(v));
      if (targets.length === 0) return;
      const { data } = await supabase.from("stock_units").select("imei").in("imei", targets);
      const existing = new Set((data ?? []).map((d: { imei: string | null }) => d.imei));
      const apply = (list: UnitGroup[]) =>
        list.map((g) => {
          if (!isBcGroup(g)) return g;
          const hits = [g.imei1, g.imei2].filter((v) => v && existing.has(v));
          return hits.length
            ? { ...g, badImeis: [...new Set([...g.badImeis, ...hits])] }
            : g;
        });
      setSingleGroup((prev) => apply([prev])[0]);
      setBulkGroupsStable(apply);
    }, 600);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups, inputType, isBulkDifferent, selectedProduct?.id]);

  // Cek registrasi CEIR Bea Cukai TIDAK otomatis: user wajib menekan tombol
  // "Periksa IMEI" supaya hasil pengecekan & bukti yang diunggah tercatat sadar.

  // ── Device: satu identifier = satu baris stok ───────────────
  const devices = useMemo<Device[]>(() => {
    const list: Device[] = [];
    for (const group of groups) {
      if (kindOf(group) === "serial") {
        const sn = group.serialNumber.trim();
        if (sn) list.push({ key: `${group.key}-sn`, slot: 0, imei: sn, kind: "serial", group });
        continue;
      }
      if (isValidImei(group.imei1.trim())) {
        list.push({
          key: `${group.key}-1`,
          slot: 1,
          imei: group.imei1.trim(),
          kind: "imei",
          group,
        });
      }
      if (isValidImei(group.imei2.trim())) {
        list.push({
          key: `${group.key}-2`,
          slot: 2,
          imei: group.imei2.trim(),
          kind: "imei",
          group,
        });
      }
    }
    return list;
  }, [groups, kindOf]);

  /** Device yang boleh disimpan & diperiksa (IMEI-nya tidak bermasalah). */
  const validDevices = useMemo(
    () => devices.filter((d) => d.kind !== "imei" || !d.group.badImeis.includes(d.imei)),
    [devices],
  );

  /** Device dengan IMEI duplikat / sudah terdaftar. */
  const badDeviceCount = devices.filter(
    (d) => d.kind === "imei" && d.group.badImeis.includes(d.imei),
  ).length;

  const qcItemsFor = useCallback(
    (device: Device) => {
      if (device.kind !== "imei") return [];
      const p = productOf(device.group);
      return p ? getVisibleQcItems(p.series) : [];
    },
    [productOf],
  );

  const getQcValue = useCallback((key: string) => qcValues[key] ?? emptyQcValue(), [qcValues]);
  const setQcValue = useCallback((key: string, value: QcValue) => {
    setQcValues((prev) => ({ ...prev, [key]: value }));
  }, []);

  const qcEvaluations = useMemo(
    () =>
      validDevices.map((d) =>
        d.kind === "serial"
          ? {
              done: 1,
              total: 1,
              complete: true,
              findings: [] as string[],
              condition: (d.group.condition === "minus" ? "minus" : "no_minus") as
                | "no_minus"
                | "minus",
              severity: null as "minor" | "mayor" | null,
            }
          : evaluateQc(qcItemsFor(d), getQcValue(d.key)),
      ),
    [validDevices, qcItemsFor, getQcValue],
  );
  const qcDoneCount = qcEvaluations.filter((e) => e.complete).length;
  const qcAllComplete = validDevices.length > 0 && qcDoneCount === validDevices.length;
  /** Unit yang punya checklist QC (iPhone) — device lain pakai kondisi manual. */
  const hasQcDevices = validDevices.some((d) => d.kind === "imei");

  /** Ada unit IMEI di daftar → langkah pemeriksaan QC ikut tampil. */
  const hasQcUnits = useMemo(
    () =>
      groups.some((g) => {
        const cat = categoryOf(g);
        return cat ? getTrackingType(cat) === "imei" : false;
      }),
    [groups, categoryOf],
  );

  useEffect(() => {
    if (activeQcIndex >= validDevices.length) setActiveQcIndex(Math.max(0, validDevices.length - 1));
  }, [validDevices.length, activeQcIndex]);

  const activeDevice = validDevices[activeQcIndex];
  const activeQcValue = activeDevice ? getQcValue(activeDevice.key) : emptyQcValue();

  // ── Handlers ────────────────────────────────────────────────
  const handleSelectProduct = (product: MasterProduct) => {
    setSelectedProduct(product);
    setProductSearch(productLabelOf(product));
    setProductDropdownOpen(false);
    setSerialNumber("");
    setQtyAvailable("");
    setCostPricePerUnit("");
    setQcValues({});
    setStep("data");
    const apply = (list: UnitGroup[]) =>
      list.map((g) =>
        g.followsDefault ? { ...g, productId: product.id, category: product.category } : g,
      );
    setSingleGroup((prev) => apply([prev])[0]);
    setBulkGroupsStable(apply);
  };

  const updateGroup = useCallback((key: string, patch: Partial<UnitGroup>) => {
    const apply = (list: UnitGroup[]) => list.map((g) => (g.key === key ? { ...g, ...patch } : g));
    setSingleGroup((prev) => apply([prev])[0]);
    setBulkGroupsStable(apply);
  }, [setBulkGroupsStable]);

  const updateGroupProduct = useCallback(
    (key: string, product: MasterProduct) => {
      updateGroup(key, {
        productId: product.id,
        category: product.category,
        followsDefault: false,
      });
    },
    [updateGroup],
  );

  /** Ganti jenis produk sebuah unit — identifier unit ikut menyesuaikan. */
  const updateGroupCategory = useCallback(
    (key: string, category: ProductCategory) => {
      updateGroup(key, {
        category,
        productId: null,
        followsDefault: false,
        imei1: "",
        imei2: "",
        serialNumber: "",
      });
    },
    [updateGroup],
  );

  /** Atur ulang jumlah unit untuk mode bulk "beda jenis produk". */
  const applyBulkUnitCount = useCallback((count: number) => {
    setBulkUnitCount(count);
    setBulkGroups((prev) => {
      const next: UnitGroup[] = [];
      for (let i = 0; i < count; i++) {
        const old = prev[i];
        next.push(
          old
            ? { ...old, key: `g${i}` }
            : { ...makeGroup(`g${i}`), category: "iphone" },
        );
      }
      return next;
    });
  }, []);

  const removeGroup = (key: string) => setBulkGroups((prev) => prev.filter((g) => g.key !== key));

  const handleSelectSupplier = (supplier: Supplier) => {
    setSelectedSupplier(supplier);
    setSupplierSearch(supplier.name);
    setSupplierDropdownOpen(false);
  };

  const handleCreateSupplierInline = async () => {
    const name = newSupplierName.trim();
    if (!name) return;
    setCreatingSupplier(true);
    const { data, error } = await supabase.from("suppliers").insert({ name } as never).select().single();
    setCreatingSupplier(false);
    if (error) {
      toast({ title: "Gagal membuat supplier", description: error.message, variant: "destructive" });
      return;
    }
    const newSupplier = data as Supplier;
    setSuppliers((prev) => [...prev, newSupplier].sort((a, b) => a.name.localeCompare(b.name)));
    handleSelectSupplier(newSupplier);
    setShowNewSupplierInput(false);
    setNewSupplierName("");
    toast({ title: `Supplier "${newSupplier.name}" berhasil ditambahkan` });
  };

  const handleCreateSupplierFromDropdown = async () => {
    if (!supplierSearch.trim()) return;
    setCreatingSupplier(true);
    const { data, error } = await supabase
      .from("suppliers")
      .insert({ name: supplierSearch.trim() } as never)
      .select()
      .single();
    setCreatingSupplier(false);
    if (error) {
      toast({ title: "Gagal membuat supplier", description: error.message, variant: "destructive" });
      return;
    }
    const newSupplier = data as Supplier;
    setSuppliers((prev) => [...prev, newSupplier].sort((a, b) => a.name.localeCompare(b.name)));
    handleSelectSupplier(newSupplier);
    toast({ title: `Supplier "${newSupplier.name}" berhasil ditambahkan` });
  };

  const handleCreateSku = async () => {
    const isColorRequired = HAS_COLOR_CATEGORIES.includes(skuCategory);
    if (!skuSeries.trim() || (isColorRequired && !skuColor.trim())) {
      toast({
        title: isColorRequired ? "Seri dan Warna wajib diisi" : "Nama Produk wajib diisi",
        variant: "destructive",
      });
      return;
    }
    setSkuCreating(true);
    const { data, error } = await supabase
      .from("master_products")
      .insert({
        category: skuCategory,
        series: skuSeries.trim(),
        storage_gb: HAS_STORAGE_CATEGORIES.includes(skuCategory) ? skuStorage : null,
        color: HAS_COLOR_CATEGORIES.includes(skuCategory) ? skuColor.trim() : null,
        warranty_type: skuCategory === "accessory" ? null : skuWarranty,
      } as never)
      .select()
      .single();
    setSkuCreating(false);
    if (error) {
      toast({
        title: error.code === "23505" ? "SKU sudah terdaftar" : "Gagal membuat SKU",
        description: error.message,
        variant: "destructive",
      });
      return;
    }
    const newProduct = data as MasterProduct;
    setProducts((prev) => [...prev, newProduct].sort((a, b) => a.series.localeCompare(b.series)));
    handleSelectProduct(newProduct);
    setShowSkuForm(false);
    setSkuSeries("");
    setSkuColor("");
    toast({ title: `SKU "${productLabelOf(newProduct)}" berhasil dibuat` });
  };

  const uploadFakturDoc = async (): Promise<string | null> => {
    if (!dokumenFakturFile) return null;
    try {
      const { uploadFile } = await import("@/lib/upload");
      const result = await uploadFile(dokumenFakturFile, "documents");
      return result.url;
    } catch {
      return null;
    }
  };

  /** Validasi bagian "Data Unit" sebelum lanjut ke QC. */
  const validateDataStep = async (): Promise<boolean> => {
    if (!branchId) {
      toast({
        title: "Cabang wajib diisi",
        description: "Pilih cabang tempat stok ini berada sebelum menyimpan.",
        variant: "destructive",
      });
      return false;
    }
    if (sharedStatus === "sold" && !soldChannel) {
      toast({
        title: "Pilih channel penjualan",
        description: "Wajib pilih Tokopedia, Shopee, atau Offline Tanpa POS.",
        variant: "destructive",
      });
      return false;
    }
    if (
      sharedStatus === "sold" &&
      soldChannel &&
      ECOMMERCE_CHANNELS.includes(soldChannel) &&
      !nomorFaktur.trim()
    ) {
      toast({
        title: "Nomor faktur wajib diisi",
        description: "Penjualan via E-Commerce membutuhkan nomor faktur / nomor pesanan.",
        variant: "destructive",
      });
      return false;
    }
    if (inputType === "bulk" && !isBulkDifferent && hasBcUnits && !bulkValidated) {
      toast({
        title: "Validasi IMEI dulu",
        description: "Klik 'Validasi IMEI' sebelum melanjutkan.",
        variant: "destructive",
      });
      return false;
    }
    if (isBulkDifferent) {
      const withoutProduct = groups.findIndex((g) => !g.productId);
      if (withoutProduct >= 0) {
        toast({
          title: "Produk unit belum lengkap",
          description: `Pilih jenis & seri produk untuk unit ${withoutProduct + 1}.`,
          variant: "destructive",
        });
        return false;
      }
    }
    const bcIssues = bcBlockingIssues();
    if (bcIssues.length > 0) {
      toast({
        title: "Pengecekan IMEI Bea Cukai belum lengkap",
        description: `Tekan "Periksa IMEI", lalu tekan "Sudah dicek" untuk yang tidak ada hasilnya: ${bcIssues.join(", ")}.`,
        variant: "destructive",
      });
      return false;
    }
    return true;
  };

  const handleGoToQc = async () => {
    if (!(await validateDataStep())) return;
    setQcValues((prev) => {
      const next = { ...prev };
      for (const device of validDevices) if (!next[device.key]) next[device.key] = emptyQcValue();
      return next;
    });
    setActiveQcIndex(0);
    setStep("qc");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleBackToData = () => {
    setStep("data");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /** Simpan unit + hasil QC — 1 identifier = 1 baris stok. */
  const handleSaveWithQc = async () => {
    if (!qcAllComplete || validDevices.length === 0) return;
    setSubmitting(true);

    try {
      const fakturUrl = await uploadFakturDoc();
      const fakturNotes = fakturUrl ? `[Faktur Doc: ${fakturUrl}]\n${notes || ""}`.trim() : notes || null;

      const rows = validDevices.map((device) => {
        const group = device.group;
        const isSerial = device.kind === "serial";
        const value = isSerial ? emptyQcValue() : getQcValue(device.key);
        const evaluation = isSerial
          ? {
              condition: (group.condition === "minus" ? "minus" : "no_minus") as
                | "no_minus"
                | "minus",
              severity: (group.condition === "minus" ? "minor" : null) as
                | "minor"
                | "mayor"
                | null,
              findings: group.condition === "minus" && group.minusDescription.trim()
                ? [group.minusDescription.trim()]
                : [],
            }
          : evaluateQc(qcItemsFor(device), value);
        const unitSellingPrice =
          priceMode === "per_unit" && group.sellingPrice
            ? group.sellingPrice
            : sharedSellingPrice;
        const unitCostPrice =
          priceMode === "per_unit" && group.costPrice ? group.costPrice : sharedCostPrice;
        const battery = parseInt(value.batteryHealth, 10);
        const checkedAt = new Date().toISOString();

        return {
          product_id: group.productId,
          imei: device.imei,
          branch_id: branchId || null,
          condition_status: evaluation.condition,
          minus_severity: evaluation.severity,
          minus_description: formatFindings(evaluation.findings),
          selling_price: unitSellingPrice ? parseFloat(unitSellingPrice.replace(/\D/g, "")) : null,
          cost_price: unitCostPrice ? parseFloat(unitCostPrice.replace(/\D/g, "")) : null,
          stock_status: sharedStatus,
          sold_channel: sharedStatus === "sold" ? soldChannel : null,
          sold_reference_id:
            sharedStatus === "sold" && soldChannel && ECOMMERCE_CHANNELS.includes(soldChannel)
              ? nomorFaktur.trim() || null
              : null,
          received_at: receivedAt,
          estimated_arrival_at:
            sharedStatus === "coming_soon" && estimatedArrival ? estimatedArrival : null,
          supplier_id: selectedSupplier?.id || null,
          supplier: selectedSupplier?.name || null,
          batch_code: batchCode.trim() || null,
          notes: fakturNotes || null,
          battery_health: Number.isFinite(battery) ? battery : null,
          qc_checked_at: isSerial ? null : checkedAt,
          _kind: device.kind,
          _qc: { value, evaluation, checkedAt },
        };
      });

      const { data: inserted, error } = await supabase
        .from("stock_units")
        .insert(rows.map(({ _qc, _kind, ...row }) => row) as never[])
        .select("id, imei");
      setSubmitting(false);
      if (error) {
        toast({ title: "Gagal menyimpan", description: error.message, variant: "destructive" });
        return;
      }

      const insertedRows = (inserted ?? []) as { id: string; imei: string }[];
      await persistBcChecks(insertedRows);
      const qcRowsToInsert = insertedRows.flatMap((unit, index) => {
        const source = rows[index];
        if (!source || source._kind !== "imei") return [];
        const battery = parseInt(source._qc.value.batteryHealth, 10);
        return [
          {
            stock_unit_id: unit.id,
            results: source._qc.value.results,
            battery_health: Number.isFinite(battery) ? battery : null,
            notes: source._qc.value.notes || null,
            finding_count: source._qc.evaluation.findings.length,
            checked_by: user?.id ?? null,
            checked_at: source._qc.checkedAt,
          },
        ];
      });

      if (qcRowsToInsert.length > 0) {
        const { error: qcError } = await supabase
          .from("stock_unit_qc")
          .insert(qcRowsToInsert as never[]);
        if (qcError) {
          toast({
            title: "Unit tersimpan, tetapi hasil QC gagal disimpan",
            description: qcError.message,
            variant: "destructive",
          });
          return;
        }
      }

      const minusCount = qcEvaluations.filter((e) => e.condition === "minus").length;
      logActivity({
        action: "create_stock_units_with_qc",
        actor_id: user?.id,
        actor_email: user?.email,
        actor_role: role,
        metadata: { count: rows.length, minus: minusCount },
      });
      toast({
        title: `${rows.length} unit berhasil ditambahkan!`,
        description:
          minusCount > 0
            ? `${rows.length - minusCount} No Minus, ${minusCount} Minus.`
            : "Semua unit No Minus.",
      });
      navigate("/admin/stok-produk");
    } catch (e: any) {
      setSubmitting(false);
      toast({
        title: "Gagal menyimpan",
        description: e?.message ?? "Terjadi kesalahan",
        variant: "destructive",
      });
    }
  };

  /** Simpan langsung (kategori tanpa QC: aksesoris & serial number). */
  const handleSubmitDirect = async () => {
    if (!selectedProduct) {
      toast({ title: "Pilih produk terlebih dahulu", variant: "destructive" });
      return;
    }
    if (!branchId) {
      toast({
        title: "Cabang wajib diisi",
        description: "Pilih cabang tempat stok ini berada sebelum menyimpan.",
        variant: "destructive",
      });
      return;
    }
    if (sharedStatus === "sold" && !soldChannel) {
      toast({
        title: "Pilih channel penjualan",
        description: "Wajib pilih Tokopedia, Shopee, atau Offline Tanpa POS.",
        variant: "destructive",
      });
      return;
    }
    const bcIssues = bcBlockingIssues();
    if (bcIssues.length > 0) {
      toast({
        title: "Pengecekan IMEI Bea Cukai belum lengkap",
        description: `Tekan "Periksa IMEI", lalu tekan "Sudah dicek" untuk yang tidak ada hasilnya: ${bcIssues.join(", ")}.`,
        variant: "destructive",
      });
      return;
    }
    if (
      sharedStatus === "sold" &&
      soldChannel &&
      ECOMMERCE_CHANNELS.includes(soldChannel) &&
      !nomorFaktur.trim()
    ) {
      toast({
        title: "Nomor faktur wajib diisi",
        description: "Penjualan via E-Commerce membutuhkan nomor faktur / nomor pesanan.",
        variant: "destructive",
      });
      return;
    }

    const currentTrackingType = trackingType ?? getTrackingType(selectedProduct.category);
    setSubmitting(true);

    try {
      const fakturUrl = await uploadFakturDoc();
      const fakturNotes = fakturUrl ? `[Faktur Doc: ${fakturUrl}]\n${notes || ""}`.trim() : notes || null;

      if (currentTrackingType === "serial_number") {
        const sn = serialNumber.trim();
        if (!sn) {
          toast({ title: "Serial Number wajib diisi", variant: "destructive" });
          return;
        }
        const { data: existing } = await supabase.from("stock_units").select("id").eq("imei", sn).limit(1);
        if (existing && existing.length > 0) {
          toast({
            title: "Serial Number sudah terdaftar",
            description: `SN ${sn} sudah ada di database.`,
            variant: "destructive",
          });
          return;
        }
        const { error } = await supabase.from("stock_units").insert({
          product_id: selectedProduct.id,
          imei: sn,
          branch_id: branchId || null,
          condition_status: sharedCondition,
          minus_severity: sharedCondition === "minus" ? "minor" : null,
          minus_description: sharedCondition === "minus" ? sharedMinusDesc || null : null,
          selling_price: sharedSellingPrice ? parseFloat(sharedSellingPrice.replace(/\D/g, "")) : null,
          cost_price: sharedCostPrice ? parseFloat(sharedCostPrice.replace(/\D/g, "")) : null,
          stock_status: sharedStatus,
          sold_channel: sharedStatus === "sold" ? soldChannel : null,
          sold_reference_id:
            sharedStatus === "sold" && soldChannel && ECOMMERCE_CHANNELS.includes(soldChannel)
              ? nomorFaktur.trim() || null
              : null,
          received_at: receivedAt,
          estimated_arrival_at:
            sharedStatus === "coming_soon" && estimatedArrival ? estimatedArrival : null,
          supplier_id: selectedSupplier?.id || null,
          supplier: selectedSupplier?.name || null,
          batch_code: batchCode.trim() || null,
          notes: fakturNotes || null,
        } as never);
        setSubmitting(false);
        if (error) {
          toast({ title: "Gagal menyimpan", description: error.message, variant: "destructive" });
          return;
        }
        logActivity({
          action: "create_stock_unit",
          actor_id: user?.id,
          actor_email: user?.email,
          actor_role: role,
          metadata: { serial_number: sn, product_id: selectedProduct.id },
        });
        toast({ title: `Unit ${sn} berhasil ditambahkan!` });
        navigate("/admin/stok-produk");
        return;
      }

      if (currentTrackingType === "qty") {
        const qty = parseInt(qtyAvailable) || 0;
        if (qty <= 0) {
          toast({ title: "Jumlah stok harus lebih dari 0", variant: "destructive" });
          return;
        }
        const { error } = await supabase.rpc("add_accessory_stock", {
          p_master_product_id: selectedProduct.id,
          p_qty: qty,
          p_unit_price: costPricePerUnit ? parseFloat(costPricePerUnit.replace(/\D/g, "")) : undefined,
          p_supplier_id: selectedSupplier?.id || undefined,
          p_notes: fakturNotes || undefined,
          p_transaction_date: receivedAt
            ? receivedAt.slice(0, 10)
            : new Date().toISOString().slice(0, 10),
        });
        setSubmitting(false);
        if (error) {
          toast({ title: "Gagal menyimpan", description: error.message, variant: "destructive" });
          return;
        }
        logActivity({
          action: "create_stock_unit",
          actor_id: user?.id,
          actor_email: user?.email,
          actor_role: role,
          metadata: { qty, product_id: selectedProduct.id, type: "accessory" },
        });
        toast({ title: `Stok ${qty} unit aksesoris berhasil ditambahkan ke gudang!` });
        navigate("/admin/stok-produk");
        return;
      }

      const imei = singleGroup.imei1.trim();
      const { data: existing } = await supabase.from("stock_units").select("imei").eq("imei", imei);
      if (existing && existing.length > 0) {
        toast({
          title: "IMEI sudah terdaftar",
          description: `IMEI ${imei} sudah ada di database.`,
          variant: "destructive",
        });
        return;
      }
      const { data: insertedUnit, error } = await supabase
        .from("stock_units")
        .insert({
        product_id: selectedProduct.id,
        imei,
        branch_id: branchId || null,
        condition_status: sharedCondition,
        minus_severity: sharedCondition === "minus" ? "minor" : null,
        minus_description: sharedCondition === "minus" ? sharedMinusDesc || null : null,
        selling_price: sharedSellingPrice ? parseFloat(sharedSellingPrice.replace(/\D/g, "")) : null,
        cost_price: sharedCostPrice ? parseFloat(sharedCostPrice.replace(/\D/g, "")) : null,
        stock_status: sharedStatus,
        sold_channel: sharedStatus === "sold" ? soldChannel : null,
        sold_reference_id:
          sharedStatus === "sold" && soldChannel && ECOMMERCE_CHANNELS.includes(soldChannel)
            ? nomorFaktur.trim() || null
            : null,
        received_at: receivedAt,
        estimated_arrival_at:
          sharedStatus === "coming_soon" && estimatedArrival ? estimatedArrival : null,
        supplier_id: selectedSupplier?.id || null,
        supplier: selectedSupplier?.name || null,
        batch_code: batchCode.trim() || null,
        notes: fakturNotes || null,
      } as never)
        .select("id, imei");
      setSubmitting(false);
      if (error) {
        toast({ title: "Gagal menyimpan", description: error.message, variant: "destructive" });
        return;
      }
      await persistBcChecks((insertedUnit ?? []) as { id: string; imei: string }[]);
      logActivity({
        action: "create_stock_unit",
        actor_id: user?.id,
        actor_email: user?.email,
        actor_role: role,
        metadata: { imei, product_id: selectedProduct.id },
      });
      toast({ title: `Unit ${imei} berhasil ditambahkan!` });
      navigate("/admin/stok-produk");
    } catch (e: any) {
      setSubmitting(false);
      toast({
        title: "Gagal menyimpan",
        description: e?.message ?? "Terjadi kesalahan",
        variant: "destructive",
      });
    }
  };

  // ── Sub-render: 1 unit = 2 IMEI ─────────────────────────────
  const renderGroup = (
    group: UnitGroup,
    index: number,
    removable: boolean,
    opts?: { inline?: boolean; showSeries?: boolean },
  ) => {
    const inline = opts?.inline ?? false;
    /** Seri hanya perlu dipilih ulang kalau belum ada produk default di atas. */
    const showSeries = opts?.showSeries ?? true;
    const product = productOf(group);
    const kind = kindOf(group);
    const isBc = isBcGroup(group);
    /** Jumlah field unit: jenis produk (bulk beda jenis) + seri + identifier. */
    const fieldCount =
      (isBulkDifferent ? 2 : showSeries ? 1 : 0) + (kind === "serial" ? 1 : 2);
    const groupProducts = isBulkDifferent
      ? products.filter((p) => p.category === group.category)
      : rowProducts;
    const bad1 = group.badImeis.includes(group.imei1);
    const bad2 = group.badImeis.includes(group.imei2);
    /** IMEI unit ini (tanpa slot kosong), untuk ringkasan pengecekan Bea Cukai. */
    const groupImeis = [group.imei1, group.imei2].map((v) => v.trim()).filter(Boolean);
    const groupUnchecked = groupImeis.filter((v) => !bcResults[v]).length;
    /** IMEI yang Tasya tidak bisa verifikasi → perlu konfirmasi cek manual. */
    const groupNeedManual = groupImeis.filter((v) => needsBcManualConfirm(v)).length;
    const slotError = (slot: 1 | 2) => {
      const value = slot === 1 ? group.imei1 : group.imei2;
      if (!value.trim()) return null;
      if (!isValidImei(value.trim())) return "14-17 digit angka";
      if (group.badImeis.includes(value.trim())) return "duplikat / sudah terdaftar";
      return null;
    };

    return (
      <div
        key={group.key}
        className={cn("space-y-2.5", inline ? "" : "rounded-lg border bg-card p-3")}
      >
        {!inline && (
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-foreground">
              Unit {index + 1} · {kind === "serial" ? "1 Serial Number" : "2 IMEI"}
            </p>
            {removable && (
              <button
                type="button"
                onClick={() => removeGroup(group.key)}
                className="rounded p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Field unit: jenis produk, seri, dan identifier (2 IMEI / 1 Serial Number) */}
        <div
          className={cn(
            "grid gap-2 sm:grid-cols-2",
            fieldCount >= 4 ? "xl:grid-cols-4" : fieldCount === 3 ? "xl:grid-cols-3" : "xl:grid-cols-2",
          )}
        >
          {isBulkDifferent && (
            <div className="space-y-1">
              <Label className="text-sm font-medium text-foreground">
                Jenis Produk
              </Label>
              <Select
                value={group.category ?? "iphone"}
                onValueChange={(v) => updateGroupCategory(group.key, v as ProductCategory)}
              >
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="Pilih jenis produk..." />
                </SelectTrigger>
                <SelectContent>
                  {(Object.entries(CATEGORY_LABELS) as [ProductCategory, string][])
                    .filter(([k]) => k !== "accessory")
                    .map(([k, v]) => (
                      <SelectItem key={k} value={k}>
                        {v}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Seri — satu per unit (berlaku untuk kedua IMEI) */}
          {showSeries && (
            <div className="space-y-1">
              <Label className="text-sm font-medium text-foreground">
                Seri
              </Label>
              <ProductCombobox
                products={groupProducts}
                value={group.productId}
                onSelect={(p) => updateGroupProduct(group.key, p)}
                warrantyLabelMap={warrantyLabelMap}
                placeholder="Pilih seri..."
                className="h-10"
              />
            </div>
          )}

          {kind === "serial" ? (
            <div className="space-y-1">
              <Label className="text-sm font-medium text-foreground">
                Serial Number
              </Label>
              <Input
                value={group.serialNumber}
                onChange={(e) => updateGroup(group.key, { serialNumber: e.target.value })}
                placeholder="Serial Number unit"
                className="h-10 font-mono text-base"
                disabled={inputType === "bulk" && !isBulkDifferent}
              />
            </div>
          ) : (
            ([1, 2] as const).map((slot) => {
              const value = slot === 1 ? group.imei1 : group.imei2;
              const err = slotError(slot);
              const bcInfo = isBc ? bcResults[value.trim()] : undefined;
              const bcNote = bcStatusNote(
                bcInfo,
                bcChecking && !bcInfo,
                isBc ? !!bcManualChecks[value.trim()] : false,
              );
              /** Tasya sudah dicek tapi tidak memberi hasil → perlu cek manual. */
              const bcAwaitingManual = isBc && !!bcInfo && bcInfo.status !== "registered";
              const evidenceUrl = isBc ? bcEvidence[value.trim()] : undefined;
              const isUploading = bcUploading === value.trim();
              return (
                <div key={slot} className="space-y-1">
                  <Label className="text-sm font-medium text-foreground">
                    IMEI {slot}
                  </Label>
                  <Input
                    value={value}
                    onChange={(e) =>
                      updateGroup(group.key, {
                        [slot === 1 ? "imei1" : "imei2"]: e.target.value.replace(/\D/g, ""),
                        badImeis: group.badImeis.filter((v) => v !== value.trim()),
                      } as Partial<UnitGroup>)
                    }
                    placeholder="14-17 digit"
                    className={cn("h-10 font-mono text-base", err && "border-destructive")}
                    maxLength={17}
                    disabled={inputType === "bulk" && !isBulkDifferent}
                  />
                  {err && (
                    <p className="text-xs font-medium text-destructive">
                      {err === "14-17 digit angka" ? "IMEI harus 14-17 digit" : `IMEI ${err}`}
                    </p>
                  )}
                  {bcNote && (
                    <p className={cn("text-sm font-medium", bcNote.className)}>
                      {bcNote.text}
                      {bcInfo?.status === "error" && (
                        <button
                          type="button"
                          className="ml-1 underline underline-offset-2"
                          onClick={() => void runBcCheck([group], [value.trim()])}
                        >
                          coba lagi
                        </button>
                      )}
                    </p>
                  )}
                  {isBc && bcAwaitingManual && (
                    <div className="space-y-1.5 rounded-md border border-warning/40 bg-warning-bg/40 p-2">
                      {bcManualChecks[value.trim()] ? (
                        <p className="text-xs font-medium text-success">
                          ✓ Sudah dicek manual — tercatat terdaftar di CEIR
                        </p>
                      ) : (
                        <p className="text-xs font-medium text-warning-foreground">
                          Tasya API tidak memberikan hasil untuk IMEI ini. Cek manual di website Bea
                          Cukai, lalu tekan “Sudah dicek”.
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-3">
                        {bcManualChecks[value.trim()] ? (
                          <button
                            type="button"
                            className="text-xs font-medium text-muted-foreground underline underline-offset-2"
                            onClick={() =>
                              setBcManualChecks((prev) => {
                                const next = { ...prev };
                                delete next[value.trim()];
                                return next;
                              })
                            }
                          >
                            Batalkan
                          </button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-9 gap-1.5 text-sm"
                            onClick={() => confirmBcManualCheck(value.trim())}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Sudah dicek
                          </Button>
                        )}
                        {evidenceUrl ? (
                          <div className="flex items-start gap-2">
                            <img
                              src={resolveUploadUrl(evidenceUrl)}
                              alt={`Bukti pengecekan IMEI ${value.trim()}`}
                              className="h-10 w-10 rounded border border-border object-cover"
                            />
                            <div className="space-y-1">
                              <p className="text-xs text-muted-foreground">
                                Bukti pengecekan terunggah (opsional)
                              </p>
                              <div className="flex gap-3">
                                <label className="cursor-pointer text-xs font-medium underline underline-offset-2">
                                  Ganti foto
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    data-bc-evidence={value.trim()}
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) void uploadBcEvidence(value.trim(), file);
                                      e.target.value = "";
                                    }}
                                  />
                                </label>
                                <button
                                  type="button"
                                  className="text-xs font-medium text-destructive underline underline-offset-2"
                                  onClick={() =>
                                    setBcEvidence((prev) => {
                                      const next = { ...prev };
                                      delete next[value.trim()];
                                      return next;
                                    })
                                  }
                                >
                                  Hapus
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <label className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium underline underline-offset-2">
                            {isUploading ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Upload className="h-3.5 w-3.5" />
                            )}
                            {isUploading ? "Mengunggah..." : "Unggah foto bukti (opsional)"}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              disabled={isUploading}
                              data-bc-evidence={value.trim()}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) void uploadBcEvidence(value.trim(), file);
                                e.target.value = "";
                              }}
                            />
                          </label>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Bea Cukai: cek IMEI ke Tasya + konfirmasi cek manual dari website Bea Cukai */}
        {isBc && (
          <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-foreground">Pengecekan IMEI Bea Cukai</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-9 gap-1.5 text-sm"
                disabled={bcChecking || groupImeis.length === 0}
                onClick={() => void runBcCheck([group])}
              >
                {bcChecking ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                Periksa IMEI
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              {groupUnchecked > 0
                ? `${groupUnchecked} IMEI belum diperiksa. Tekan "Periksa IMEI" untuk mengecek ke database CEIR Bea Cukai.`
                : groupNeedManual > 0
                  ? `${groupNeedManual} IMEI tidak ada hasil di Tasya API — cek manual di website Bea Cukai lalu tekan "Sudah dicek".`
                  : "Semua IMEI unit ini sudah diperiksa."}
            </p>
          </div>
        )}

        {/* Kondisi manual — hanya untuk unit tanpa checklist QC */}
        {kind === "serial" && (
          <>
            <div className="flex gap-2">
              {(["no_minus", "minus"] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => updateGroup(group.key, { condition: c })}
                  className={cn(
                    "h-8 flex-1 rounded-lg border text-xs font-medium transition-all",
                    group.condition === c
                      ? c === "no_minus"
                        ? "border-success bg-success-bg text-success"
                        : "border-warning bg-warning-bg text-warning-foreground"
                      : "border-border text-muted-foreground hover:bg-accent",
                  )}
                >
                  {c === "no_minus" ? "No Minus" : "Minus"}
                </button>
              ))}
            </div>
            {group.condition === "minus" && (
              <Textarea
                value={group.minusDescription}
                onChange={(e) => updateGroup(group.key, { minusDescription: e.target.value })}
                placeholder="Deskripsi minus..."
                className="h-16 resize-none text-sm"
              />
            )}
          </>
        )}

        {priceMode === "per_unit" && (
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-sm font-medium text-foreground">
                Harga Jual
              </Label>
              <Input
                value={group.sellingPrice}
                onChange={(e) => updateGroup(group.key, { sellingPrice: e.target.value })}
                placeholder={sharedSellingPrice || "Harga Jual"}
                className="h-10 text-base"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-sm font-medium text-foreground">
                Harga Modal
              </Label>
              <Input
                value={group.costPrice}
                onChange={(e) => updateGroup(group.key, { costPrice: e.target.value })}
                placeholder={sharedCostPrice || "Harga Modal"}
                className="h-10 text-base"
              />
            </div>
          </div>
        )}
        {product && !inline && (
          <p className="text-xs font-medium text-muted-foreground/80">
            {productLabelOf(product)}
            {product.warranty_type === BC_WARRANTY && " · Bea Cukai"}
          </p>
        )}
      </div>
    );
  };

  // ── Sub-render: pengaturan unit ─────────────────────────────
  const renderSettingsContent = () => (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <div className="space-y-1.5">
        <Label className="ds-label text-foreground">
          Cabang {sharedStatus === "available" && <span className="text-destructive">*</span>}
        </Label>
        <Select value={branchId} onValueChange={setBranchId} disabled={!isSuperAdmin && !!activeBranch?.id}>
          <SelectTrigger className="h-10">
            <SelectValue placeholder="Pilih cabang..." />
          </SelectTrigger>
          <SelectContent>
            {branches.map((b) => (
              <SelectItem key={b.id} value={b.id}>
                {b.name}
                {b.city ? ` (${b.city})` : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <Label className="ds-label text-foreground">Supplier</Label>
        {!showNewSupplierInput ? (
          <div ref={supplierRef}>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={supplierSearch}
                onChange={(e) => {
                  setSupplierSearch(e.target.value);
                  setSupplierDropdownOpen(true);
                  if (!e.target.value) setSelectedSupplier(null);
                }}
                onFocus={() => setSupplierDropdownOpen(true)}
                placeholder="Cari supplier..."
                className="h-10 pl-9"
              />
              {supplierDropdownOpen && supplierSearch && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-card border border-border rounded-xl shadow-lg z-20 max-h-40 overflow-y-auto">
                  {filteredSuppliers.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleSelectSupplier(s)}
                      className="w-full text-left px-3 py-2 text-sm hover:bg-accent transition-colors"
                    >
                      {s.name}
                    </button>
                  ))}
                  {!filteredSuppliers.some((s) => s.name.toLowerCase() === supplierSearch.toLowerCase()) && (
                    <button
                      type="button"
                      onClick={handleCreateSupplierFromDropdown}
                      disabled={creatingSupplier}
                      className="w-full text-left px-3 py-2 text-sm text-primary hover:bg-accent transition-colors flex items-center gap-1.5 border-t border-border"
                    >
                      <Plus className="h-3 w-3" /> {creatingSupplier ? "Menambahkan..." : `Tambah "${supplierSearch.trim()}"`}
                    </button>
                  )}
                </div>
              )}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mt-1.5 h-7 px-2 gap-1 text-xs text-primary"
              onClick={() => setShowNewSupplierInput(true)}
            >
              <Plus className="h-3 w-3" /> Tambah Supplier Baru
            </Button>
          </div>
        ) : (
          <div className="space-y-2 rounded-xl border border-primary/20 bg-primary/5 p-3">
            <p className="ds-label text-foreground">Tambah Supplier Baru</p>
            <Input
              value={newSupplierName}
              onChange={(e) => setNewSupplierName(e.target.value)}
              placeholder="Nama supplier..."
              className="h-9 text-sm"
              autoFocus
            />
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 flex-1 text-xs"
                onClick={() => {
                  setShowNewSupplierInput(false);
                  setNewSupplierName("");
                }}
              >
                Batal
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-8 flex-1 gap-1 text-xs"
                onClick={handleCreateSupplierInline}
                disabled={creatingSupplier || !newSupplierName.trim()}
              >
                {creatingSupplier ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
                Simpan
              </Button>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <Label className="ds-label text-foreground">Status</Label>
        <Select
          value={sharedStatus}
          onValueChange={(v) => {
            setSharedStatus(v);
            if (v !== "sold") {
              setSoldChannel(null);
              setNomorFaktur("");
              setDokumenFakturFile(null);
              if (dokumenFakturRef.current) dokumenFakturRef.current.value = "";
            }
          }}
        >
          <SelectTrigger className="h-10">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {statusLabels
              .filter((s) => s.is_active)
              .map((s) => (
                <SelectItem key={s.key} value={s.key}>
                  {s.label}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      </div>

      {sharedStatus === "sold" && (
        <div className="space-y-3 rounded-xl border border-warning/40 bg-warning-bg/50 p-3 sm:col-span-2 lg:col-span-3">
          <div className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-warning" />
            <p className="ds-label text-warning-foreground">
              Channel Penjualan <span className="text-destructive">*</span>
            </p>
          </div>
          <p className="ds-caption leading-relaxed text-muted-foreground">
            Status Terjual via form ini hanya untuk E-Commerce &amp; Offline tanpa POS. Transaksi melalui
            POS atau Website dikelola terpisah.
          </p>
          <div className="grid grid-cols-1 gap-2">
            {(
              [
                {
                  key: "ecommerce_tokopedia" as SoldChannel,
                  label: "Tokopedia",
                  sublabel: "E-Commerce",
                  icon: ShoppingCart,
                },
                {
                  key: "ecommerce_shopee" as SoldChannel,
                  label: "Shopee",
                  sublabel: "E-Commerce",
                  icon: ShoppingCart,
                },
                {
                  key: "offline_non_pos" as SoldChannel,
                  label: "Offline Tanpa POS",
                  sublabel: "Penjualan langsung tanpa sistem kasir",
                  icon: Store,
                },
              ] as const
            ).map(({ key, label, sublabel, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setSoldChannel(key);
                  setNomorFaktur("");
                  setDokumenFakturFile(null);
                  if (dokumenFakturRef.current) dokumenFakturRef.current.value = "";
                }}
                className={cn(
                  "flex items-center gap-3 rounded-xl border p-2.5 text-left transition-all",
                  soldChannel === key
                    ? "border-primary bg-primary/5 shadow-sm"
                    : "border-border hover:bg-accent bg-card",
                )}
              >
                <div
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                    soldChannel === key ? "bg-primary/10" : "bg-muted",
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4",
                      soldChannel === key ? "text-primary" : "text-muted-foreground",
                    )}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      "ds-body-md font-semibold",
                      soldChannel === key ? "text-primary" : "text-foreground",
                    )}
                  >
                    {label}
                  </p>
                  <p className="ds-caption text-muted-foreground">{sublabel}</p>
                </div>
                {soldChannel === key && <Check className="h-4 w-4 shrink-0 text-primary" />}
              </button>
            ))}
          </div>

          {soldChannel && ECOMMERCE_CHANNELS.includes(soldChannel) && (
            <div className="space-y-2.5 border-t border-warning/30 pt-2.5">
              <div className="space-y-1.5">
                <Label className="ds-label text-foreground">
                  Nomor Faktur / Nomor Pesanan <span className="text-destructive">*</span>
                </Label>
                <Input
                  value={nomorFaktur}
                  onChange={(e) => setNomorFaktur(e.target.value)}
                  placeholder="Contoh: INV-2024-00123 atau TKP-123456789"
                  className="h-10 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="ds-label text-foreground">Dokumen Faktur</Label>
                <div
                  onClick={() => dokumenFakturRef.current?.click()}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed px-3 py-2.5 transition-colors",
                    dokumenFakturFile
                      ? "border-primary/50 bg-primary/5"
                      : "border-border hover:border-primary/40 hover:bg-accent",
                  )}
                >
                  <input
                    ref={dokumenFakturRef}
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                    className="hidden"
                    onChange={(e) => setDokumenFakturFile(e.target.files?.[0] ?? null)}
                  />
                  {dokumenFakturFile ? (
                    <>
                      <FileText className="h-5 w-5 shrink-0 text-primary" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate ds-body-md font-medium text-foreground">
                          {dokumenFakturFile.name}
                        </p>
                        <p className="ds-caption text-muted-foreground">
                          {(dokumenFakturFile.size / 1024).toFixed(0)} KB
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDokumenFakturFile(null);
                          if (dokumenFakturRef.current) dokumenFakturRef.current.value = "";
                        }}
                        className="rounded p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <>
                      <Upload className="h-5 w-5 shrink-0 text-muted-foreground" />
                      <div>
                        <p className="ds-body-md text-foreground">Upload dokumen faktur</p>
                        <p className="ds-caption text-muted-foreground">PDF, JPG, atau PNG — maks. 5 MB</p>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="space-y-1.5">
        <Label className="ds-label text-foreground">
          {sharedStatus === "coming_soon" ? "Estimasi Kedatangan" : "Tanggal Masuk"}
        </Label>
        {sharedStatus === "coming_soon" ? (
          <Input
            type="date"
            value={estimatedArrival}
            onChange={(e) => setEstimatedArrival(e.target.value)}
            className="h-10"
          />
        ) : (
          <Input
            type="date"
            value={receivedAt}
            onChange={(e) => setReceivedAt(e.target.value)}
            className="h-10"
          />
        )}
      </div>

      <div className="space-y-1.5">
        <Label className="ds-label text-foreground">Kode Batch</Label>
        <Input
          value={batchCode}
          onChange={(e) => setBatchCode(e.target.value)}
          placeholder="Contoh: BATCH-2026-11"
          className="h-10 text-sm"
        />
        {checkingBatch && <p className="ds-caption text-muted-foreground">Memeriksa kode batch…</p>}
        {batchCodeError && (
          <p className="ds-caption flex items-center gap-1 text-destructive">
            <CircleAlert className="h-3 w-3" /> {batchCodeError}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label className="ds-label text-foreground">Catatan</Label>
        <Textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Catatan tambahan..."
          className="h-16 resize-none text-sm"
        />
      </div>
    </div>
  );

  // ── Sub-render: mode harga (bulk) ───────────────────────────
  const renderPriceModeContent = () => (
    <div className="grid grid-cols-2 gap-2">
      {(
        [
          { key: "same" as PriceMode, title: "Seragam", desc: "Harga sama untuk semua unit" },
          { key: "per_unit" as PriceMode, title: "Beda per Unit", desc: "Harga bisa diatur per unit" },
        ] as const
      ).map(({ key, title, desc }) => (
        <button
          key={key}
          type="button"
          onClick={() => {
            setPriceMode(key);
            if (key === "same") {
              const apply = (list: UnitGroup[]) =>
                list.map((g) => ({ ...g, sellingPrice: sharedSellingPrice, costPrice: sharedCostPrice }));
              setSingleGroup((prev) => apply([prev])[0]);
              setBulkGroups(apply);
            }
            if (isMobile) setPriceModeAccVal("");
          }}
          className={cn(
            "rounded-lg border p-3 text-left transition-all",
            priceMode === key ? "border-primary bg-accent" : "border-border hover:bg-accent",
          )}
        >
          <p
            className={cn(
              "ds-body-md font-semibold",
              priceMode === key ? "text-primary" : "text-foreground",
            )}
          >
            {title}
          </p>
          <p className="ds-caption mt-0.5">{desc}</p>
        </button>
      ))}
    </div>
  );

  /** Blok pilihan mode harga — beda tampilan mobile & desktop. */
  const renderPriceModeBlock = () =>
    isMobile ? (
      <Accordion
        type="single"
        collapsible
        value={priceModeAccVal}
        onValueChange={(v) => setPriceModeAccVal(v ?? "")}
      >
        <AccordionItem value="price-mode" className="overflow-hidden rounded-xl border border-border">
          <AccordionTrigger className="px-3 py-2.5 hover:no-underline">
            <div className="flex items-center gap-2">
              <span className="ds-body-md font-semibold text-foreground">Mode Harga</span>
              {priceModeAccVal !== "price-mode" && (
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                  {priceMode === "same" ? "Seragam" : "Beda per Unit"}
                </span>
              )}
            </div>
          </AccordionTrigger>
          <AccordionContent className="px-3 pb-3">{renderPriceModeContent()}</AccordionContent>
        </AccordionItem>
      </Accordion>
    ) : (
      <>
        <p className="ds-body-md font-semibold text-foreground">Mode Harga</p>
        {renderPriceModeContent()}
      </>
    );

  const stepper = (
    <div className="flex items-center gap-1.5">
      {(
        [
          { key: "data", label: "Data Unit", icon: Package },
          { key: "qc", label: "Pemeriksaan QC", icon: ClipboardCheck },
        ] as const
      )
        .filter((s) => s.key !== "qc" || hasQcUnits)
        .map((s, i) => {
          const isActive = step === s.key;
          const isDone = s.key === "data" && step === "qc";
          const Icon = s.icon;
          return (
            <div key={s.key} className="flex items-center gap-1.5">
              {i > 0 && <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50" />}
              <div
                className={cn(
                  "flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors",
                  isActive
                    ? "border-primary bg-primary text-primary-foreground"
                    : isDone
                      ? "border-success/40 bg-success-bg text-success"
                      : "border-border bg-card text-muted-foreground",
                )}
              >
                {isDone ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">{s.label}</span>
                <span className="sm:hidden">{i + 1}</span>
              </div>
            </div>
          );
        })}
    </div>
  );

  const subtitle = (() => {
    if (step === "qc") return "Langkah 2 dari 2 · Pemeriksaan QC per device";
    if (inputType === null) return "Tentukan dulu jumlah unit yang mau ditambahkan";
    if (isBulkUndecided) return "Tentukan dulu unit ini satu jenis produk atau beda per unit";
    if (isBulkDifferent) return "Langkah 1 dari 2 · Data unit (tiap unit beda jenis produk)";
    if (isBulkSame) return "Langkah 1 dari 2 · Data unit (banyak unit, jenis produk sama)";
    if (trackingType === "serial_number") return "Input Serial Number unit";
    if (trackingType === "qty") return "Input jumlah stok aksesoris";
    return "Langkah 1 dari 2 · Data unit (1 unit = 2 IMEI)";
  })();

  /** Yang masih kurang sebelum unit bisa disimpan — dipakai di action bar. */
  const missingFields = useMemo(() => {
    const m: string[] = [];
    if (inputType === null) return ["jumlah unit"];
    if (isBulkUndecided) return ["pilihan jenis produk unit"];
    if (!isBulkDifferent && !selectedProduct) return ["jenis & seri produk"];
    if (!branchId) m.push("cabang");
    if (sharedStatus === "sold") {
      if (!soldChannel) m.push("channel penjualan");
      else if (ECOMMERCE_CHANNELS.includes(soldChannel) && !nomorFaktur.trim()) m.push("nomor faktur");
    }
    if (trackingType === "qty") {
      if (!qtyAvailable || parseInt(qtyAvailable) <= 0) m.push("jumlah stok");
      return m;
    }
    if (trackingType === "serial_number" && inputType === "single" && !serialNumber.trim()) {
      m.push("serial number");
      return m;
    }
    /** Validasi CEIR Bea Cukai: IMEI wajib sudah dicek, dan kalau Tasya tidak memberi hasil wajib konfirmasi cek manual. */
    const bcSlot = (value: string, label: string, index: number) => {
      const v = value.trim();
      const info = bcResults[v];
      if (!info) {
        m.push(`cek IMEI ${label} unit ${index + 1}`);
        return;
      }
      if (info.status === "registered") return;
      if (bcManualChecks[v]) return;
      if (!bcEvidence[v]) {
        m.push(`konfirmasi cek manual IMEI ${label} unit ${index + 1}`);
      }
    };    groups.forEach((group, i) => {
      if (isBulkDifferent && !group.productId) {
        m.push(`produk unit ${i + 1}`);
        return;
      }
      if (kindOf(group) === "serial") {
        // Unit tunggal pakai field Serial Number bersama, bukan per unit.
        if (inputType === "single") return;
        if (!group.serialNumber.trim()) m.push(`serial number unit ${i + 1}`);
        return;
      }
      const slot = (value: string) => {
        const v = value.trim();
        if (!v) return true;
        if (!isValidImei(v)) return true;
        return group.badImeis.includes(v);
      };
      if (slot(group.imei1)) m.push(`IMEI 1 unit ${i + 1}`);
      else if (isBcGroup(group)) bcSlot(group.imei1, "1", i);
      if (slot(group.imei2)) m.push(`IMEI 2 unit ${i + 1}`);
      else if (isBcGroup(group)) bcSlot(group.imei2, "2", i);
    });
    if (isBulkSame && hasBcUnits && !bulkValidated) m.push("validasi IMEI");
    return m;
  }, [
    inputType,
    isBulkDifferent,
    isBulkSame,
    isBulkUndecided,
    selectedProduct,
    branchId,
    sharedStatus,
    soldChannel,
    nomorFaktur,
    trackingType,
    groups,
    kindOf,
    hasBcUnits,
    bulkValidated,
    qtyAvailable,
    serialNumber,
    bcResults,
    bcEvidence,
    bcManualChecks,
    isBcGroup,
  ]);

  const actionHint = (() => {
    if (step === "qc") {
      return qcAllComplete
        ? `Seluruh device sudah melewati QC. ${qcDoneCount} device siap disimpan.`
        : `QC belum lengkap: ${qcDoneCount} dari ${validDevices.length} device selesai.`;
    }
    if (missingFields.length > 0) return `Lengkapi: ${missingFields.join(", ")}`;
    return hasQcUnits
      ? "Data unit lengkap. Lanjutkan ke pemeriksaan QC."
      : "Data unit lengkap. Simpan untuk menambah stok.";
  })();

  return (
    <DashboardLayout pageTitle="Tambah Stok Produk">
      <div className="w-full space-y-5 pb-28">
        {/* ── Header ─────────────────────────────────────────────── */}
        <div className="flex items-start gap-3">
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0"
            onClick={() => (step === "qc" ? handleBackToData() : navigate("/admin/stok-produk"))}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="ds-h3 text-foreground">Tambah Stok Produk</h1>
            <p className="ds-body-sm mt-0.5 text-muted-foreground">{subtitle}</p>
          </div>
          {stepper}
        </div>

        {/* ══ LANGKAH 1 — DATA UNIT ══════════════════════════════ */}
        {step === "data" && (
          <div className="space-y-5">
            {/* ── 1. Tentukan jumlah unit ─────────────────────────── */}
            <CollapsibleCard
              icon={<Package className="h-4 w-4 text-primary" />}
              title="Jumlah Unit"
              summary={
                inputType === "single"
                  ? "1 Unit"
                  : inputType === "bulk"
                    ? "Massal (>1 unit)"
                    : undefined
              }
              open={openSection === "jumlah"}
              onToggle={() => setOpenSection(openSection === "jumlah" ? null : "jumlah")}
            >
              <p className="ds-caption text-muted-foreground">
                Tentukan dulu mau menambah satu unit saja, atau lebih dari satu unit sekaligus.
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(
                  [
                    { key: "single" as InputType, title: "1 Unit", desc: "Hanya satu unit" },
                    {
                      key: "bulk" as InputType,
                      title: "Massal (>1 unit)",
                      desc: "Banyak unit sekaligus",
                    },
                  ] as const
                ).map(({ key, title, desc }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setInputType(key);
                      setQcValues({});
                      setBulkProductMode(null);
                      setBulkGroups([]);
                      setImeiText("");
                      setBulkValidated(false);
                      // Section "jenis" hanya ada untuk input bulk; kembali ke section
                      // "jumlah" supaya tidak ada card yang menggantung terbuka.
                      setOpenSection("jumlah");
                    }}
                    className={cn(
                      "rounded-lg border p-3 text-left transition-all",
                      inputType === key
                        ? "border-primary bg-accent"
                        : "border-border hover:bg-accent",
                    )}
                  >
                    <p
                      className={cn(
                        "ds-body-md font-semibold",
                        inputType === key ? "text-primary" : "text-foreground",
                      )}
                    >
                      {title}
                    </p>
                    <p className="ds-caption mt-0.5">{desc}</p>
                  </button>
                ))}
              </div>
            </CollapsibleCard>

            {/* ── 2. Untuk input massal: satu jenis atau beda ─────── */}
            {inputType === "bulk" && (
              <CollapsibleCard
                icon={<Layers className="h-4 w-4 text-primary" />}
                title="Jenis Produk Unit"
                summary={
                  bulkProductMode === "same"
                    ? "Semua Sama"
                    : bulkProductMode === "different"
                      ? "Beda per Unit"
                      : undefined
                }
                open={openSection === "jenis"}
                onToggle={() => setOpenSection(openSection === "jenis" ? null : "jenis")}
              >
                <p className="ds-caption text-muted-foreground">
                  Unit yang ditambahkan ini satu jenis produk yang sama, atau tiap unit boleh beda?
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(
                    [
                      {
                        key: "same" as BulkProductMode,
                        title: "Semua Sama",
                        desc: "Semua unit pakai jenis & seri yang sama",
                      },
                      {
                        key: "different" as BulkProductMode,
                        title: "Beda per Unit",
                        desc: "Tiap unit pilih jenis & seri sendiri",
                      },
                    ] as const
                  ).map(({ key, title, desc }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setBulkProductMode(key);
                        setQcValues({});
                        if (key === "different") {
                          applyBulkUnitCount(bulkUnitCount);
                        } else {
                          setBulkGroups([]);
                          setImeiText("");
                          setBulkValidated(false);
                        }
                      }}
                      className={cn(
                        "rounded-lg border p-3 text-left transition-all",
                        bulkProductMode === key
                          ? "border-primary bg-accent"
                          : "border-border hover:bg-accent",
                      )}
                    >
                      <p
                        className={cn(
                          "ds-body-md font-semibold",
                          bulkProductMode === key ? "text-primary" : "text-foreground",
                        )}
                      >
                        {title}
                      </p>
                      <p className="ds-caption mt-0.5">{desc}</p>
                    </button>
                  ))}
                </div>
              </CollapsibleCard>
            )}

            {/* ── Pengaturan unit: di atas, full width ── */}
            <CollapsibleCard
              icon={<Store className="h-4 w-4 text-primary" />}
              title="Pengaturan Unit"
              summary={
                settingsRequiredFilled ? (
                  <span className="rounded-full bg-success-bg px-2 py-0.5 text-[10px] font-medium text-success">
                    ✓ Lengkap
                  </span>
                ) : (
                  <span className="rounded-full bg-warning-bg px-2 py-0.5 text-[10px] font-medium text-warning-foreground">
                    Belum lengkap
                  </span>
                )
              }
              open={openSection === "pengaturan"}
              onToggle={() => setOpenSection(openSection === "pengaturan" ? null : "pengaturan")}
            >
              {renderSettingsContent()}
            </CollapsibleCard>

            <div className="space-y-5">
              {/* ── Produk default ── */}
              <div className="space-y-4">
                {inputType !== null && !isBulkUndecided && !isBulkDifferent && (
                <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                <div className="flex items-center gap-2">
                  <Package className="h-4 w-4 text-primary" />
                  <p className="ds-h6 text-foreground">Produk (SKU)</p>
                </div>
                <p className="ds-body-sm text-muted-foreground">
                  Pilih jenis dan seri produk yang mau ditambahkan. Produk ini jadi default untuk
                  semua unit.
                </p>

                <div ref={productRef} className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={productSearch}
                    onChange={(e) => {
                      setProductSearch(e.target.value);
                      setProductDropdownOpen(true);
                      if (!e.target.value) setSelectedProduct(null);
                    }}
                    onFocus={() => setProductDropdownOpen(true)}
                    placeholder="Pilih jenis produk"
                    className="h-11 pl-10 pr-10 text-base"
                  />
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  {productDropdownOpen && (
                    <div className="absolute top-full left-0 right-0 z-20 mt-1 max-h-80 overflow-y-auto rounded-xl border border-border bg-card shadow-lg">
                      <div className="sticky top-0 z-10 flex flex-wrap gap-1.5 border-b border-border bg-card p-2">
                        {([
                          ["all", "Semua"],
                          ...(Object.entries(CATEGORY_LABELS) as [ProductCategory, string][]),
                        ] as [ProductCategory | "all", string][]).map(([k, v]) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => {
                              setFilterCategory(k);
                              setSelectedProduct(null);
                              setProductSearch("");
                            }}
                            className={cn(
                              "rounded-full border px-3 py-1 text-sm font-medium transition-colors",
                              filterCategory === k
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border text-muted-foreground hover:bg-accent",
                            )}
                          >
                            {v}
                          </button>
                        ))}
                      </div>
                      {filteredProducts.length > 0 ? (
                        filteredProducts.slice(0, 80).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handleSelectProduct(p)}
                            className={cn(
                              "w-full px-3 py-2.5 text-left text-[15px] transition-colors hover:bg-accent",
                              selectedProduct?.id === p.id && "bg-accent font-medium",
                            )}
                          >
                            <span className="font-medium">{p.series}</span>
                            {p.storage_gb && (
                              <span className="text-muted-foreground"> {formatStorage(p.storage_gb)}</span>
                            )}
                            {p.color && <span className="text-muted-foreground"> {p.color}</span>}
                            {p.warranty_type && (
                              <span className="text-sm text-primary">
                                {" "}
                                {warrantyLabelMap[p.warranty_type] ??
                                  WARRANTY_LABELS[p.warranty_type as WarrantyType] ??
                                  p.warranty_type}
                              </span>
                            )}
                          </button>
                        ))
                      ) : (
                        <p className="px-3 py-2 text-sm text-muted-foreground">Tidak ditemukan</p>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (filterCategory !== "all") setSkuCategory(filterCategory as ProductCategory);
                          setShowSkuForm(true);
                          setProductDropdownOpen(false);
                        }}
                        className="sticky bottom-0 flex w-full items-center gap-1.5 border-t border-border bg-card px-3 py-2.5 text-left text-[15px] font-medium text-primary transition-colors hover:bg-accent"
                      >
                        <Plus className="h-3.5 w-3.5" /> Tambah SKU Produk Baru
                      </button>
                    </div>
                  )}
                </div>

                {selectedProduct && (
                  <div className="flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                    <span className="truncate text-[15px] font-medium text-primary">
                      {productLabelOf(selectedProduct)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProduct(null);
                        setProductSearch("");
                      }}
                      className="ml-auto rounded p-0.5 hover:bg-accent"
                    >
                      <X className="h-3.5 w-3.5 text-muted-foreground" />
                    </button>
                  </div>
                )}

                {/* ── Serial Number (mode 1 unit) ── */}
                {inputType === "single" && selectedProduct && trackingType === "serial_number" && (
                  <div className="space-y-2.5">
                    <p className="text-sm font-semibold text-foreground">
                      Serial Number
                    </p>
                    <Input
                      value={serialNumber}
                      onChange={(e) => setSerialNumber(e.target.value)}
                      placeholder="Masukkan Serial Number (SN)"
                      className="h-11 font-mono text-base"
                    />
                    {serialNumber.trim().length > 0 && serialNumber.trim().length < 8 && (
                      <p className="text-xs font-medium text-destructive">Serial Number terlalu pendek</p>
                    )}
                  </div>
                )}

                {/* ── Jumlah stok aksesoris (mode 1 unit) ── */}
                {inputType === "single" && selectedProduct && trackingType === "qty" && (
                  <div className="space-y-2.5">
                    <p className="text-sm font-semibold text-foreground">
                      Jumlah Stok Masuk
                    </p>
                    <Input
                      type="number"
                      min="1"
                      value={qtyAvailable}
                      onChange={(e) => setQtyAvailable(e.target.value)}
                      placeholder="Jumlah stok masuk..."
                      className="h-11 text-base"
                    />
                  </div>
                )}

                {/* ── Kondisi (mode 1 unit, kategori tanpa checklist QC) ── */}
                {inputType === "single" && selectedProduct && trackingType === "serial_number" && (
                  <div className="space-y-2.5">
                    <p className="text-sm font-semibold text-foreground">
                      Kondisi
                    </p>
                    <div className="flex gap-2">
                      {(["no_minus", "minus"] as const).map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setSharedCondition(c)}
                          className={cn(
                            "h-11 flex-1 rounded-lg border text-sm font-medium transition-all",
                            sharedCondition === c
                              ? c === "no_minus"
                                ? "border-success bg-success-bg text-success shadow-sm"
                                : "border-warning bg-warning-bg text-warning-foreground shadow-sm"
                              : "border-border text-muted-foreground hover:bg-accent",
                          )}
                        >
                          {c === "no_minus" ? "No Minus" : "Minus"}
                        </button>
                      ))}
                    </div>
                    {sharedCondition === "minus" && (
                      <Textarea
                        value={sharedMinusDesc}
                        onChange={(e) => setSharedMinusDesc(e.target.value)}
                        placeholder="Deskripsi minus..."
                        className="h-20 resize-none text-sm"
                      />
                    )}
                  </div>
                )}

                {/* ── Harga aksesoris (mode 1 unit) ── */}
                {inputType === "single" && selectedProduct && trackingType === "qty" && (
                  <div className="space-y-2.5">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label className="text-sm font-medium text-foreground">
                          Harga Jual / pcs
                        </Label>
                        <Input
                          value={sharedSellingPrice}
                          onChange={(e) => setSharedSellingPrice(e.target.value)}
                          placeholder="Rp..."
                          className="h-11 text-base"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-sm font-medium text-foreground">
                          Harga Modal / pcs
                        </Label>
                        <Input
                          value={costPricePerUnit}
                          onChange={(e) => setCostPricePerUnit(e.target.value)}
                          placeholder="Rp..."
                          className="h-11 text-base"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* ── Unit + Harga langsung di bawah produk (mode 1 unit) ── */}
                {inputType === "single" && selectedProduct && isImeiMode && (
                  <div className="space-y-3">
                    <p className="text-sm font-medium text-foreground">
                      IMEI 1 &amp; IMEI 2 wajib diisi
                    </p>
                    {renderGroup(singleGroup, 0, false, { inline: true, showSeries: false })}
                    <p className="text-sm text-muted-foreground">
                      Pemeriksaan QC dilakukan pada langkah berikutnya — satu checklist per IMEI.
                    </p>
                  </div>
                )}

                {/* ── Harga (mode 1 unit) ── */}
                {inputType === "single" && selectedProduct && trackingType !== "qty" && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium text-foreground">Harga Jual</Label>
                      <Input
                        value={sharedSellingPrice}
                        onChange={(e) => setSharedSellingPrice(e.target.value)}
                        placeholder="5000000"
                        className="h-11 text-base"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium text-foreground">Harga Modal</Label>
                      <Input
                        value={sharedCostPrice}
                        onChange={(e) => setSharedCostPrice(e.target.value)}
                        placeholder="4000000"
                        className="h-11 text-base"
                      />
                    </div>
                  </div>
                )}

                {showSkuForm && (
                  <div className="space-y-2 rounded-xl border border-primary/20 bg-primary/5 p-3">
                    <div className="flex items-center justify-between">
                      <p className="ds-label text-foreground">Buat SKU Baru</p>
                      <button type="button" onClick={() => setShowSkuForm(false)} className="rounded p-1 hover:bg-accent">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div
                      className={cn(
                        "grid gap-2",
                        HAS_STORAGE_CATEGORIES.includes(skuCategory) ? "grid-cols-2" : "grid-cols-1",
                      )}
                    >
                      <div className="space-y-1">
                        <Label className="ds-caption text-muted-foreground">Kategori</Label>
                        <Select
                          value={skuCategory}
                          onValueChange={(v) => setSkuCategory(v as ProductCategory)}
                          disabled={filterCategory !== "all"}
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {(Object.entries(CATEGORY_LABELS) as [ProductCategory, string][]).map(([k, v]) => (
                              <SelectItem key={k} value={k}>
                                {v}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      {HAS_STORAGE_CATEGORIES.includes(skuCategory) && (
                        <div className="space-y-1">
                          <Label className="ds-caption text-muted-foreground">Storage</Label>
                          <Select value={String(skuStorage)} onValueChange={(v) => setSkuStorage(parseInt(v))}>
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {STORAGE_OPTIONS.map((s) => (
                                <SelectItem key={s} value={String(s)}>
                                  {s >= 1024 ? `${s / 1024} TB` : `${s} GB`}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}
                    </div>
                    <Input
                      value={skuSeries}
                      onChange={(e) => setSkuSeries(e.target.value)}
                      placeholder={
                        skuCategory === "macbook"
                          ? 'Seri (misal: MacBook Pro M3 14")'
                          : skuCategory === "ipad"
                            ? "Seri (misal: iPad Air 5)"
                            : skuCategory === "watch"
                              ? "Seri (misal: Apple Watch Series 9)"
                              : skuCategory === "airpods"
                                ? "Seri (misal: AirPods Pro 2nd Gen)"
                                : skuCategory === "accessory"
                                  ? "Nama Produk (misal: Charger 20W)"
                                  : "Seri (misal: iPhone 15 Pro Max)"
                      }
                      className="h-8 text-xs"
                    />
                    <div
                      className={cn(
                        "grid gap-2",
                        HAS_COLOR_CATEGORIES.includes(skuCategory) && skuCategory !== "accessory"
                          ? "grid-cols-2"
                          : "grid-cols-1",
                      )}
                    >
                      {HAS_COLOR_CATEGORIES.includes(skuCategory) && (
                        <Input
                          value={skuColor}
                          onChange={(e) => setSkuColor(e.target.value)}
                          placeholder="Warna"
                          className="h-8 text-xs"
                        />
                      )}
                      {skuCategory !== "accessory" && (
                        <Select
                          value={skuWarranty}
                          onValueChange={(v) => setSkuWarranty(v as WarrantyType)}
                          disabled={FIXED_RESMI_CATEGORIES.includes(skuCategory)}
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {FIXED_RESMI_CATEGORIES.includes(skuCategory) ? (
                              <SelectItem value={FIXED_RESMI_WARRANTY}>
                                {WARRANTY_LABELS_LONG[FIXED_RESMI_WARRANTY]}
                              </SelectItem>
                            ) : (
                              (Object.entries(WARRANTY_LABELS) as [WarrantyType, string][]).map(([k, v]) => (
                                <SelectItem key={k} value={k}>
                                  {v}
                                </SelectItem>
                              ))
                            )}
                          </SelectContent>
                        </Select>
                      )}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 w-full gap-1.5 text-xs"
                      onClick={handleCreateSku}
                      disabled={skuCreating}
                    >
                      {skuCreating ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <>
                          <Plus className="h-3 w-3" /> Buat SKU
                        </>
                      )}
                    </Button>
                  </div>
                )}
                </div>
                )}
            </div>

            {/* ── Input unit ── */}
            <div className="space-y-4">
              {inputType === null ? (
                <div className="space-y-2 rounded-xl border border-dashed border-border bg-card/50 p-10 text-center">
                  <Package className="mx-auto h-6 w-6 text-muted-foreground/50" />
                  <p className="ds-body-md font-medium text-muted-foreground">
                    Pilih jumlah unit dulu
                  </p>
                  <p className="ds-caption text-muted-foreground/70">
                    Tentukan 1 unit atau input massal, baru pilih jenis &amp; seri produknya.
                  </p>
                </div>
              ) : isBulkUndecided ? (
                <div className="space-y-2 rounded-xl border border-dashed border-border bg-card/50 p-10 text-center">
                  <Layers className="mx-auto h-6 w-6 text-muted-foreground/50" />
                  <p className="ds-body-md font-medium text-muted-foreground">
                    Tentukan dulu jenis produk unit
                  </p>
                  <p className="ds-caption text-muted-foreground/70">
                    Pilih &quot;Semua Sama&quot; untuk satu jenis produk, atau &quot;Beda per Unit&quot; untuk
                    tiap unit punya seri sendiri.
                  </p>
                </div>
              ) : isBulkDifferent ? (
                <>
                  <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Layers className="h-4 w-4 text-primary" />
                        <p className="ds-h6 text-foreground">Jumlah Unit</p>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {groups.length} unit · {devices.length} device
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="ds-label text-foreground">Berapa unit yang ditambahkan?</Label>
                      <Input
                        type="number"
                        min={1}
                        max={50}
                        value={bulkUnitCount}
                        onChange={(e) =>
                          applyBulkUnitCount(
                            Math.max(1, Math.min(50, parseInt(e.target.value) || 1)),
                          )
                        }
                        className="h-10"
                      />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Tiap unit memilih jenis &amp; seri sendiri di bawah. Unit iPhone memakai 2 IMEI
                      (2 device), unit iPad/MacBook/Watch/AirPods memakai 1 Serial Number.
                    </p>
                  </div>

                  <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="ds-h6 text-foreground">Daftar Unit</p>
                      <div className="flex items-center gap-3 text-xs">
                        <span className="text-success">✓ {validDevices.length} valid</span>
                        {badDeviceCount > 0 && (
                          <span className="text-destructive">✕ {badDeviceCount} bermasalah</span>
                        )}
                      </div>
                    </div>

                    {renderPriceModeBlock()}

                    <div className="max-h-[520px] space-y-2 overflow-y-auto">
                      {bulkGroups.map((group, i) => renderGroup(group, i, true))}
                    </div>
                  </div>
                </>
              ) : !selectedProduct ? (
                // Card "Produk (SKU)" di atas sudah jadi tempat pilih produk,
                // jadi di mode single tidak perlu pengulangan empty state.
                isBulkSame ? (
                  <div className="space-y-2 rounded-xl border border-dashed border-border bg-card/50 p-10 text-center">
                    <Package className="mx-auto h-6 w-6 text-muted-foreground/50" />
                    <p className="ds-body-md font-medium text-muted-foreground">
                      Pilih jenis &amp; seri produk dulu
                    </p>
                    <p className="ds-caption text-muted-foreground/70">
                      Form input akan muncul sesuai tipe tracking produk yang dipilih.
                    </p>
                  </div>
                ) : null
              ) : (
                <>
                  {/* ── Serial number ── */}
                  {trackingType === "serial_number" && inputType !== "single" && (
                    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                      <div className="flex items-center gap-2">
                        <Barcode className="h-4 w-4 text-primary" />
                        <p className="ds-h6 text-foreground">Serial Number</p>
                      </div>
                      <Input
                        value={serialNumber}
                        onChange={(e) => setSerialNumber(e.target.value)}
                        placeholder="Masukkan Serial Number (SN)"
                        className="h-12 font-mono text-base"
                        autoFocus
                      />
                      {serialNumber.trim().length > 0 && serialNumber.trim().length < 8 && (
                        <p className="text-xs text-destructive">Serial Number terlalu pendek</p>
                      )}
                    </div>
                  )}

                  {/* ── Aksesoris (qty) ── */}
                  {trackingType === "qty" && inputType !== "single" && (
                    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                      <p className="ds-h6 text-foreground">Stok Masuk</p>
                      <div className="space-y-1.5">
                        <Label className="ds-label text-foreground">Jumlah Unit</Label>
                        <Input
                          type="number"
                          min="1"
                          value={qtyAvailable}
                          onChange={(e) => setQtyAvailable(e.target.value)}
                          placeholder="Jumlah stok masuk..."
                          className="h-12 text-base"
                          autoFocus
                        />
                      </div>
                    </div>
                  )}

                  {/* ── IMEI: 1 unit ── */}
                  {/* ── Input massal (semua unit jenis sama) ── */}
                  {isBulkSame && trackingType !== "qty" && (
                    <>
                      <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Barcode className="h-4 w-4 text-primary" />
                            <p className="ds-h6 text-foreground">
                              {bulkKind === "serial" ? "Input Serial Number" : "Input IMEI"}
                            </p>
                          </div>
                          <span className="text-xs text-muted-foreground">
                            {bulkGroups.length} unit · {devices.length} device
                          </span>
                        </div>
                        <Textarea
                          ref={textareaRef}
                          value={imeiText}
                          onChange={(e) => setImeiText(e.target.value)}
                          placeholder={
                            bulkKind === "serial"
                              ? "Masukkan Serial Number, satu per baris.\nSetiap 1 baris = 1 unit.\n\nContoh:\nSN8K12345ABC\nSN8K12346ABC"
                              : "Masukkan IMEI, satu per baris.\nSetiap 2 IMEI (2 baris) = 1 unit.\nBarcode scanner akan otomatis menambah baris baru.\n\nContoh:\n356789012345678\n356789012345679\n356789012345680\n356789012345681"
                          }
                          className="h-32 resize-none font-mono text-sm sm:h-40"
                          autoFocus
                        />
                        {hasBcUnits ? (
                          <div className="space-y-2">
                            <Button
                              type="button"
                              onClick={handleParseAndCheck}
                              disabled={checking || bcChecking || !imeiText.trim()}
                              className="w-full gap-2"
                            >
                              {checking ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Search className="h-4 w-4" />
                              )}
                              Validasi IMEI
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => void runBcCheck(bulkGroups)}
                              disabled={bcChecking || bulkGroups.length === 0}
                              className="w-full gap-2"
                            >
                              {bcChecking ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Search className="h-4 w-4" />
                              )}
                              Periksa IMEI Bea Cukai
                            </Button>
                            <p className="text-xs text-muted-foreground">
                              "Validasi IMEI" mengecek duplikat di database. "Periksa IMEI Bea Cukai"
                              mengecek ke database CEIR — wajib ditekan, dan IMEI yang tidak
                              ada hasilnya wajib dicek manual lalu ditekan "Sudah dicek".
                            </p>
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            Tipe garansi unit bukan Bea Cukai, jadi pencocokan IMEI dengan database tidak
                            dilakukan. IMEI tetap wajib diisi.
                          </p>
                        )}
                      </div>

                      {bulkGroups.length > 0 && (
                        <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="ds-h6 text-foreground">Daftar Unit</p>
                            <div className="flex items-center gap-3 text-xs">
                              <span className="text-success">✓ {validDevices.length} valid</span>
                              {badDeviceCount > 0 && (
                                <span className="text-destructive">✕ {badDeviceCount} bermasalah</span>
                              )}
                            </div>
                          </div>

                          {renderPriceModeBlock()}

                          <div className="max-h-[520px] space-y-2 overflow-y-auto">
                            {bulkGroups.map((group, i) => renderGroup(group, i, true))}
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {/* ── Harga ── */}
                  {trackingType !== "qty" && inputType !== "single" && (
                    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                      <p className="ds-h6 text-foreground">
                        {priceMode === "per_unit" && isImeiMode ? "Harga (default)" : "Harga"}
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2 lg:max-w-3xl">
                        <div className="space-y-1.5">
                          <Label className="text-sm font-medium text-foreground">
                            Harga Jual
                          </Label>
                          <Input
                            value={sharedSellingPrice}
                            onChange={(e) => setSharedSellingPrice(e.target.value)}
                            placeholder="5000000"
                            className="h-11"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-sm font-medium text-foreground">
                            Harga Modal
                          </Label>
                          <Input
                            value={sharedCostPrice}
                            onChange={(e) => setSharedCostPrice(e.target.value)}
                            placeholder="4000000"
                            className="h-11"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ── Harga aksesoris ── */}
                  {trackingType === "qty" && inputType !== "single" && (
                    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                      <p className="ds-h6 text-foreground">Harga</p>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:max-w-3xl">
                        <div className="space-y-1.5">
                          <Label className="text-sm font-medium text-foreground">
                            Harga Jual / pcs
                          </Label>
                          <Input
                            value={sharedSellingPrice}
                            onChange={(e) => setSharedSellingPrice(e.target.value)}
                            placeholder="Rp..."
                            className="h-11"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-sm font-medium text-foreground">
                            Harga Modal / pcs
                          </Label>
                          <Input
                            value={costPricePerUnit}
                            onChange={(e) => setCostPricePerUnit(e.target.value)}
                            placeholder="Rp..."
                            className="h-11"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                </>
              )}
            </div>
            </div>
          </div>
        )}

        {/* ══ LANGKAH 2 — PEMERIKSAAN QC ═════════════════════════ */}
        {step === "qc" && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <aside className="space-y-4 lg:col-span-4">
              <div className="rounded-xl border border-border bg-card p-4 lg:sticky lg:top-20">
                <QcUnitList
                  units={validDevices.map((device, index) => ({
                    imei: device.imei,
                    evaluation: qcEvaluations[index],
                  }))}
                  activeIndex={activeQcIndex}
                  onSelect={setActiveQcIndex}
                  labelPrefix="Device"
                  noun="device"
                  productLabel={activeDevice ? (productOf(activeDevice.group) ? productLabelOf(productOf(activeDevice.group)!) : "") : ""}
                />
              </div>

              {/* Ringkasan QC — mengisi kolom kiri yang kosong */}
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="ds-label text-foreground">Ringkasan QC</p>
                <dl className="mt-3 space-y-2">
                  {[
                    { label: "Total device", value: validDevices.length },
                    { label: "Total unit", value: groups.length },
                    { label: "Sudah QC", value: qcDoneCount },
                    {
                      label: "No Minus",
                      value: qcEvaluations.filter((e) => e.complete && e.condition === "no_minus").length,
                    },
                    {
                      label: "Minus",
                      value: qcEvaluations.filter((e) => e.complete && e.condition === "minus").length,
                    },
                    {
                      label: "Total temuan",
                      value: qcEvaluations.reduce((sum, e) => sum + e.findings.length, 0),
                    },
                  ].map((row) => (
                    <div key={row.label} className="flex items-center justify-between gap-2">
                      <dt className="text-xs text-muted-foreground">{row.label}</dt>
                      <dd className="text-xs font-semibold text-foreground">{row.value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-success transition-all duration-200"
                    style={{
                      width: `${validDevices.length ? (qcDoneCount / validDevices.length) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
            </aside>

            <div className="lg:col-span-8">
              <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
                {activeDevice ? (
                  activeDevice.kind === "serial" ? (
                    <div className="py-10 text-center">
                      <p className="ds-body-md text-muted-foreground">
                        Unit ini bukan tipe iPhone, jadi tidak ada checklist QC. Kondisi unit diisi
                        manual di langkah Data Unit.
                      </p>
                    </div>
                  ) : (
                    <>
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                      <div className="min-w-0">
                        <p className="ds-label text-muted-foreground">
                          {validDevices.length > 1
                            ? `Device ${activeQcIndex + 1} dari ${validDevices.length}`
                            : "Device"}
                        </p>
                        <p className="truncate font-mono text-sm font-semibold text-foreground">
                          {activeDevice.imei}
                        </p>
                        {productOf(activeDevice.group) && (
                          <p className="truncate text-xs text-muted-foreground">
                            {productLabelOf(productOf(activeDevice.group)!)}
                          </p>
                        )}
                      </div>
                      {validDevices.length > 1 && (
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 w-8 p-0"
                            disabled={activeQcIndex === 0}
                            onClick={() => setActiveQcIndex((i) => Math.max(0, i - 1))}
                          >
                            <ArrowLeft className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 w-8 p-0"
                            disabled={activeQcIndex >= validDevices.length - 1}
                            onClick={() => setActiveQcIndex((i) => Math.min(validDevices.length - 1, i + 1))}
                          >
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>

                    <QcChecklist
                      items={qcItemsFor(activeDevice)}
                      value={activeQcValue}
                      onChange={(value) => setQcValue(activeDevice.key, value)}
                      onCopyToEmpty={
                        validDevices.length > 1
                          ? () =>
                              setQcValues((prev) => {
                                const next = { ...prev };
                                for (const device of validDevices) {
                                  if (device.key === activeDevice.key) continue;
                                  const current = next[device.key];
                                  const untouched =
                                    !current ||
                                    (Object.keys(current.results).length === 0 && !current.batteryHealth);
                                  if (untouched) {
                                    next[device.key] = copyQcToEmpty(
                                      activeQcValue,
                                      current ?? emptyQcValue(),
                                    );
                                  }
                                }
                                return next;
                              })
                          : undefined
                      }
                    />
                    </>
                  )
                ) : (
                  <div className="py-10 text-center">
                    <p className="ds-body-md text-muted-foreground">Tidak ada device untuk diperiksa.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Action bar (fixed, nempel ke sidebar & bawah viewport) ── */}
      <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-card/95 shadow-lg backdrop-blur-sm md:left-[72px]">
        <div className="flex items-center gap-4 px-4 py-3 sm:px-6 lg:px-12 xl:px-16">
          <p className="min-w-0 flex-1 text-xs text-muted-foreground">{actionHint}</p>
          <div className="flex shrink-0 gap-3">
            {step === "qc" ? (
              <>
                <Button
                  variant="outline"
                  className="h-10 min-w-[130px] rounded-lg px-3.5 text-[13px] font-medium"
                  onClick={handleBackToData}
                >
                  Kembali
                </Button>
                <Button
                  className="h-10 min-w-[130px] gap-2 rounded-lg px-3.5 text-[13px] font-medium"
                  onClick={handleSaveWithQc}
                  disabled={submitting || !qcAllComplete}
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ClipboardCheck className="h-4 w-4" />
                  )}
                  Simpan {validDevices.length} Device
                </Button>
              </>
            ) : hasQcUnits ? (
              <>
                <Button
                  variant="outline"
                  className="h-10 min-w-[130px] rounded-lg px-3.5 text-[13px] font-medium"
                  onClick={() => navigate("/admin/stok-produk")}
                >
                  Batal
                </Button>
                <Button
                  className="h-10 min-w-[130px] gap-2 rounded-lg px-3.5 text-[13px] font-medium"
                  onClick={handleGoToQc}
                  disabled={missingFields.length > 0}
                >
                  Lanjut ke QC
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="outline"
                  className="h-10 min-w-[130px] rounded-lg px-3.5 text-[13px] font-medium"
                  onClick={() => navigate("/admin/stok-produk")}
                >
                  Batal
                </Button>
                <Button
                  className="h-10 min-w-[130px] gap-2 rounded-lg px-3.5 text-[13px] font-medium"
                  onClick={
                    inputType === "bulk" && trackingType !== "qty"
                      ? handleSaveWithQc
                      : handleSubmitDirect
                  }
                  disabled={submitting || missingFields.length > 0}
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  {trackingType === "qty"
                    ? `Simpan Stok (${parseInt(qtyAvailable) || 0} unit)`
                    : inputType === "bulk"
                      ? `Simpan ${validDevices.length} Device`
                      : "Simpan 1 Unit"}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
