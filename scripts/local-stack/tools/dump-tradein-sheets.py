import sys
from openpyxl import load_workbook

wb = load_workbook(sys.argv[1], data_only=True)
print("SHEETS:", wb.sheetnames)
for name in wb.sheetnames:
    ws = wb[name]
    print("\n=== %s (%dx%d) ===" % (name, ws.max_row, ws.max_column))
    for row in ws.iter_rows(min_row=1, max_row=min(ws.max_row, 25), values_only=True):
        vals = ["" if v is None else str(v) for v in row]
        while vals and vals[-1] == "":
            vals.pop()
        if vals:
            print(" | ".join(vals))
