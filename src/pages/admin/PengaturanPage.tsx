import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { SmtpMailSettings } from "@/components/admin/SmtpMailSettings";
import { Settings, Bell, Globe, Database, Download, Loader2, Mail, ChevronRight, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { toast } from "sonner";

export default function PengaturanPage() {
  const [exporting, setExporting] = useState(false);
  const [smtpExpanded, setSmtpExpanded] = useState(false);

  const handleExportDatabase = async () => {
    setExporting(true);
    try {
      // Stack self-hosted: edge function dilayani lewat base URL yang sama
      // dengan PostgREST/GoTrue (proxy nginx /supabase/ di VPS).
      const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/export-database`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Export gagal");
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `ivalora_export_${new Date().toISOString().slice(0, 10)}.sql`;
      a.click();
      URL.revokeObjectURL(a.href);
      toast.success("Database berhasil di-export!");
    } catch (err: any) {
      toast.error(err.message || "Gagal export database");
    } finally {
      setExporting(false);
    }
  };

  return (
    <DashboardLayout pageTitle="Pengaturan">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="max-w-4xl space-y-6">
        {/* Export Database */}
        <div className="bg-card border border-border rounded-lg p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center">
              <Database className="w-5 h-5 text-muted-foreground" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">Export Database</h2>
              <p className="text-xs text-muted-foreground">Download seluruh data database sebagai file SQL</p>
            </div>
          </div>
          <Button onClick={handleExportDatabase} disabled={exporting} className="w-full sm:w-auto">
            {exporting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
            {exporting ? "Mengunduh..." : "Download SQL"}
          </Button>
        </div>

        {/* Pengaturan Aplikasi */}
        <div className="bg-card border border-border rounded-lg p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center">
              <Settings className="w-5 h-5 text-muted-foreground" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">Pengaturan Aplikasi</h2>
              <p className="text-xs text-muted-foreground">Kelola preferensi tampilan dan notifikasi</p>
            </div>
          </div>

          <div className="space-y-4">
            {[
              {
                icon: Bell,
                title: "Notifikasi Email",
                desc: "Terima pengingat opname via email",
                active: true,
              },
              {
                icon: Bell,
                title: "Notifikasi In-App",
                desc: "Pengingat muncul di dashboard",
                active: true,
              },
              {
                icon: Globe,
                title: "Bahasa",
                desc: "Bahasa Indonesia",
                active: false,
              },
              {
                icon: Mail,
                title: "SMTP Mail",
                desc: "Kelola akun email pengirim & failover otomatis",
                active: true,
                onClick: () => setSmtpExpanded((open) => !open),
                expandable: true,
              },
            ].map((item) => (
              <button
                key={item.title}
                type="button"
                onClick={item.onClick}
                disabled={!item.onClick}
                aria-expanded={item.expandable ? smtpExpanded : undefined}
                className={`w-full text-left flex items-center justify-between p-4 border border-border rounded-lg ${
                  item.onClick
                    ? "cursor-pointer hover:bg-muted/50 hover:border-foreground/20 transition-colors"
                    : "cursor-default"
                }`}
              >
                <div className="flex items-center gap-3">
                  <item.icon className="w-4 h-4 text-muted-foreground" />
                  <div>
                    <p className="text-sm font-medium text-foreground">{item.title}</p>
                    <p className="text-xs text-muted-foreground">{item.desc}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {item.active && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-[hsl(var(--status-available-bg))] text-[hsl(var(--status-available-fg))] font-medium">
                      Aktif
                    </span>
                  )}
                  {item.expandable ? (
                    <ChevronDown
                      className={`w-4 h-4 text-muted-foreground transition-transform ${smtpExpanded ? "rotate-180" : ""}`}
                    />
                  ) : (
                    item.onClick && <ChevronRight className="w-4 h-4 text-muted-foreground" />
                  )}
                </div>
              </button>
            ))}
          </div>

          {smtpExpanded && (
            <div className="mt-4 pt-4 border-t border-border">
              <SmtpMailSettings />
            </div>
          )}
        </div>
        </div>

        <div className="text-center text-xs text-muted-foreground pt-4">
          © 2026 Tim IT Ivalora Gadget · Ivalora Gadget RMS v1.0
        </div>
      </div>
    </DashboardLayout>
  );
}
