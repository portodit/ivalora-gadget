"""Buat SQL seed untuk pengaturan engine trade-in dari workbook Simulator.

Pakai: python -I scripts/local-stack/tools/gen-tradein-engine-seed.py <workbook.xlsx> <out.sql>
"""
import sys
from openpyxl import load_workbook

src, out = sys.argv[1], sys.argv[2]
wb = load_workbook(src, data_only=True)

lines = []

# ── Fisik dan Kelengkapan: grade fisik ─────────────────────────
ws = wb["Fisik dan Kelengkapan"]
frows = list(ws.iter_rows(values_only=True))
ghdr = next(i for i, r in enumerate(frows) if r[0] and str(r[0]).strip() == "Grade fisik")
grades = []
for row in frows[ghdr + 1:]:
    if row[0] is None:
        continue
    g = str(row[0]).strip()
    if g not in ("A", "B", "C", "D", "E"):
        break
    grades.append((g, str(row[1]).strip(), int(row[2])))

lines.append("-- Grade fisik (sheet 'Fisik dan Kelengkapan')")
lines.append("INSERT INTO public.trade_in_physical_grades (grade, label, deduction, sort_order) VALUES")
vals = ["  ('%s','%s',%d,%d)" % (g, l.replace("'", "''"), d, i) for i, (g, l, d) in enumerate(grades)]
lines.append(",\n".join(vals))
lines.append("ON CONFLICT (grade) DO UPDATE SET label = EXCLUDED.label, deduction = EXCLUDED.deduction, sort_order = EXCLUDED.sort_order;")
lines.append("")

# ── Kelengkapan ─────────────────────────────────────────────────
kompl = [
    ("no_box", "Tidak ada box original", "deduction", 1500000, 1),
    ("no_charger", "Tidak ada charger/adaptor original", "deduction", 350000, 2),
    ("warranty_active", "Garansi masih aktif", "bonus", 200000, 3),
]
lines.append("-- Kelengkapan (sheet 'Fisik dan Kelengkapan')")
lines.append("INSERT INTO public.trade_in_completeness (key, label, kind, value, sort_order) VALUES")
lines.append(",\n".join("  ('%s','%s','%s',%d,%d)" % (k, l, kind, v, i) for k, l, kind, v, i in kompl))
lines.append("ON CONFLICT (key) DO UPDATE SET label = EXCLUDED.label, kind = EXCLUDED.kind, value = EXCLUDED.value, sort_order = EXCLUDED.sort_order;")
lines.append("")

# ── Battery per BH ──────────────────────────────────────────────
ws = wb["Battery per BH"]
brows = list(ws.iter_rows(values_only=True))
bhdr = next(i for i, r in enumerate(brows) if r[0] and "batas bawah" in str(r[0]))
bands = []
for i, row in enumerate(brows[bhdr + 1:]):
    if row[0] is None or row[2] is None:
        continue
    bands.append((float(row[0]), str(row[1]).strip(), float(row[2]), i))

lines.append("-- Rentang Battery Health (sheet 'Battery per BH')")
lines.append("INSERT INTO public.trade_in_battery_bands (min_bh, max_bh, label, percent, sort_order) VALUES")
bvals = []
for i, (min_bh, label, pct, order) in enumerate(bands):
    nxt = bands[i + 1][0] if i + 1 < len(bands) else None
    bvals.append("  (%s,%s,'%s',%s,%d)" % (min_bh, nxt if nxt is not None else "NULL", label.replace("'", "''"), pct, order))
lines.append(",\n".join(bvals))
lines.append(";")
lines.append("")

# ── Pengurang per Seri ──────────────────────────────────────────
ws = wb["Pengurang per Seri"]
rows = list(ws.iter_rows(values_only=True))
# cari baris header kolom part (baris dengan 'Seri' di kolom A)
header_idx = None
for idx, row in enumerate(rows):
    if row[0] and str(row[0]).strip() == "Seri":
        header_idx = idx
        break
assert header_idx is not None, "header Pengurang per Seri tidak ditemukan"

part_keys = [
    "lcd", "battery", "face_id", "nfc", "tombol_fisik", "wifi_bt",
    "kamera_depan", "kamera_belakang", "speaker_atas", "speaker_bawah",
    "mikrofon", "charging_port", "vibrate",
]
header = rows[header_idx]
assert len(header) >= 1 + len(part_keys), "kolom part tidak lengkap: %r" % (header,)

lines.append("-- Pengurang per seri (sheet 'Pengurang per Seri')")
lines.append("INSERT INTO public.trade_in_deductions (seri, part_key, amount) VALUES")
ded = []
for row in rows[header_idx + 1:]:
    seri = row[0]
    if not seri or not str(seri).startswith("iPhone"):
        continue
    seri = str(seri).strip()
    for j, key in enumerate(part_keys):
        amount = row[1 + j]
        if amount is None:
            continue
        ded.append("  ('%s','%s',%d)" % (seri.replace("'", "''"), key, int(amount)))
lines.append(",\n".join(ded))
lines.append("ON CONFLICT (seri, part_key) DO UPDATE SET amount = EXCLUDED.amount;")
lines.append("")

with open(out, "w", encoding="utf-8", newline="\n") as f:
    f.write("\n".join(lines))

print("grade fisik      :", len(grades))
print("kelengkapan      :", len(kompl))
print("rentang battery  :", len(bands))
print("pengurang        :", len(ded), "baris")
print("seri terpakai    :", len({d[0] for d in ded}))
