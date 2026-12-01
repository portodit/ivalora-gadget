import os
import paramiko

VPS_HOST = "103.183.74.104"
VPS_USER = "ivalora"
VPS_PASS = os.environ["VPS_PASS"]
try:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(VPS_HOST, username=VPS_USER, password=VPS_PASS, timeout=30)

    # Commands to resolve conflicts by keeping the complete HEAD version
    commands = [
        # Resolve salesActivity.ts - take all HEAD content (remove merge markers)
        ("fix_sales_activity", '''cat > /home/ivalora/LESAVI-SURAMADU/lib/db/src/schema/salesActivity.ts << 'ENDFILE'
import { pgTable, text, serial, timestamp, integer, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const salesActivityTable = pgTable("sales_activity", {
  id: serial("id").primaryKey(),
  nik: text("nik").notNull(),
  fullname: text("fullname"),
  divisi: text("divisi"),
  segmen: text("segmen"),
  regional: text("regional"),
  witel: text("witel"),
  nipnas: text("nipnas"),
  caName: text("ca_name"),
  activityType: text("activity_type"),
  label: text("label"),
  lopid: text("lopid"),
  createdatActivity: text("createdat_activity"),
  activityStartDate: text("activity_start_date"),
  activityEndDate: text("activity_end_date"),
  picName: text("pic_name"),
  picJobtitle: text("pic_jobtitle"),
  picRole: text("pic_role"),
  picPhone: text("pic_phone"),
  activityNotes: text("activity_notes"),
  snapshotDate: text("snapshot_date"),
  importId: integer("import_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  uniqActivity: unique("sales_activity_nik_createdat_unique").on(t.nik, t.createdatActivity),
}));

export const insertSalesActivitySchema = createInsertSchema(salesActivityTable).omit({ id: true, createdAt: true });
export type InsertSalesActivity = z.infer<typeof insertSalesActivitySchema>;
export type SalesActivity = typeof salesActivityTable.$inferSelect;
ENDFILE'''),

        # Resolve salesFunnel.ts - merge all content (HEAD + origin/master fields)
        ("fix_sales_funnel", '''cat > /home/ivalora/LESAVI-SURAMADU/lib/db/src/schema/salesFunnel.ts << 'ENDFILE'
import { pgTable, text, serial, timestamp, integer, real, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const salesFunnelTable = pgTable("sales_funnel", {
  id: serial("id").primaryKey(),
  lopid: text("lopid").notNull(),
  judulProyek: text("judul_proyek").notNull(),
  pelanggan: text("pelanggan").notNull(),
  nilaiProyek: real("nilai_proyek").notNull().default(0),
  estRev: real("est_rev"),
  divisi: text("divisi").notNull(),
  segmen: text("segmen"),
  witel: text("witel"),
  statusF: text("status_f"),
  proses: text("proses"),
  statusProyek: text("status_proyek"),
  kategoriKontrak: text("kategori_kontrak"),
  projectType: text("project_type"),
  isReport: text("is_report"),
  estimateBulan: text("estimate_bulan"),
  monthSubs: integer("month_subs"),
  namaAm: text("nama_am"),
  nikAm: text("nik_am"),
  reportDate: text("report_date"),
  createdDate: text("created_date"),
  snapshotDate: text("snapshot_date"),
  tahunAnggaran: integer("tahun_anggaran"),
  importId: integer("import_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const salesFunnelTargetTable = pgTable("sales_funnel_target", {
  id: serial("id").primaryKey(),
  divisi: text("divisi"),
  tahun: integer("tahun").notNull(),
  bulan: integer("bulan"),
  targetFullHo: real("target_full_ho").notNull().default(0),
  targetHo: real("target_ho").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const amFunnelTargetTable = pgTable("am_funnel_target", {
  id: serial("id").primaryKey(),
  nikAm: text("nik_am").notNull(),
  tahun: integer("tahun").notNull(),
  targetValue: real("target_value").notNull().default(0),
  targetValueDss: real("target_value_dss"),
  targetValueDps: real("target_value_dps"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
ENDFILE'''),

        # Resolve api-zod/index.ts - keep HEAD version
        ("fix_api_zod_index", '''cat > /home/ivalora/LESAVI-SURAMADU/lib/api-zod/src/index.ts << 'ENDFILE'
export * from "./generated/api";
// export * from "./generated/types";
ENDFILE'''),

        # Verify no more merge conflicts
        ("check_conflicts", "grep -r '<<<<<<<' /home/ivalora/LESAVI-SURAMADU/lib/ /home/ivalora/LESAVI-SURAMADU/apps/api/ 2>/dev/null | wc -l"),
    ]

    with open('lesavi_resolve.txt', 'w', encoding='utf-8') as f:
        f.write("=" * 60 + "\n")
        f.write("LESAVI CONFLICT RESOLUTION\n")
        f.write("=" * 60 + "\n\n")

        for name, cmd in commands:
            stdin, stdout, stderr = client.exec_command(cmd)
            output = stdout.read().decode('utf-8', errors='replace').strip()
            f.write(f"\n[{name}]\n")
            f.write("-" * 40 + "\n")
            f.write(output[:2000] if output else "No output")
            f.write("\n\n")

    client.close()
    print("Conflict resolution complete.")

except Exception as e:
    print(f"Error: {e}")
    import traceback
    traceback.print_exc()