import { useMemo, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  WARRANTY_LABELS,
  formatProductLabel,
  type MasterProduct,
  type WarrantyType,
} from "@/lib/admin/produk/master-products";

interface ProductComboboxProps {
  products: MasterProduct[];
  value: string | null;
  onSelect: (product: MasterProduct) => void;
  warrantyLabelMap: Record<string, string>;
  placeholder?: string;
  className?: string;
  align?: "start" | "center" | "end";
}

export function productOptionLabel(
  product: MasterProduct,
  warrantyLabelMap: Record<string, string>,
): string {
  const warranty = product.warranty_type
    ? (warrantyLabelMap[product.warranty_type] ?? WARRANTY_LABELS[product.warranty_type as WarrantyType])
    : null;
  return formatProductLabel(product, warranty);
}

/** Pemilih SKU yang bisa diketik — dipakai untuk satu unit (Tambah Stok) & katalog. */
export function ProductCombobox({
  products,
  value,
  onSelect,
  warrantyLabelMap,
  placeholder = "Pilih seri...",
  className,
  align = "start",
}: ProductComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const selected = products.find((p) => p.id === value) ?? null;

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = term
      ? products.filter((p) =>
          productOptionLabel(p, warrantyLabelMap).toLowerCase().includes(term),
        )
      : products;
    return list.slice(0, 60);
  }, [products, search, warrantyLabelMap]);

  return (
    <Popover
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) setSearch("");
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-input bg-background px-3 text-left text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            className,
          )}
        >
          <span className={cn("truncate", !selected && "text-muted-foreground")}>
            {selected ? productOptionLabel(selected, warrantyLabelMap) : placeholder}
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align={align}
        className="w-[340px] p-0"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <div className="border-b border-border p-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari seri..."
              className="h-8 pl-8 text-sm"
              autoFocus
            />
          </div>
        </div>
        <div className="max-h-64 overflow-y-auto p-1">
          {filtered.length === 0 ? (
            <p className="px-2 py-3 text-center text-xs text-muted-foreground">Tidak ditemukan</p>
          ) : (
            filtered.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  onSelect(p);
                  setOpen(false);
                  setSearch("");
                }}
                className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent"
              >
                <span className="truncate">{productOptionLabel(p, warrantyLabelMap)}</span>
                {p.id === value && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
