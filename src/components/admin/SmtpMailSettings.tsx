import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { PasswordInput } from "@/components/ui/password-input";
import { SectionCard } from "@/components/shared/SectionCard";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  Mail, Plus, Pencil, Trash2, RefreshCw, Send, AlertTriangle, CheckCircle2,
  Clock, Loader2, X, Save, Inbox, RotateCcw, Info,
} from "lucide-react";

interface SmtpProfile {
  id: string;
  label: string;
  email: string;
  host: string;
  port: number;
  use_tls: boolean;
  daily_limit: number;
  used_count: number;
  window_started_at: string | null;
  window_minutes: number;
  cooldown_until: string | null;
  priority: number;
  is_active: boolean;
  status: "active" | "limited" | "error";
  last_used_at: string | null;
  last_error: string | null;
  notes: string | null;
  has_password: boolean;
}

interface SendLog {
  id: string;
  profile_label: string | null;
  recipient: string;
  subject: string | null;
  status: "sent" | "failed" | "skipped";
  error_message: string | null;
  created_at: string;
}

interface ProfileForm {
  id: string | null;
  label: string;
  email: string;
  app_password: string;
  host: string;
  port: number;
  use_tls: boolean;
  daily_limit: number;
  window_minutes: number;
  priority: number;
  notes: string;
  has_password: boolean;
}

const EMPTY_FORM: ProfileForm = {
  id: null,
  label: "",
  email: "",
  app_password: "",
  host: "smtp.gmail.com",
  port: 465,
  use_tls: true,
  daily_limit: 500,
  window_minutes: 1440,
  priority: 0,
  notes: "",
  has_password: false,
};

const STATUS_META = {
  active: { label: "Aktif", className: "bg-emerald-50 text-emerald-700 border-emerald-200", icon: CheckCircle2 },
  limited: { label: "Limit", className: "bg-amber-50 text-amber-700 border-amber-200", icon: AlertTriangle },
  error: { label: "Error", className: "bg-red-50 text-red-700 border-red-200", icon: AlertTriangle },
} as const;

async function callSmtp(action: string, payload: Record<string, unknown> = {}) {
  const { data, error } = await supabase.functions.invoke("smtp-manage", {
    body: { action, ...payload },
  });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(data.error);
  return data as { profiles?: SmtpProfile[]; logs?: SendLog[]; message?: string; ok?: boolean };
}

function formatDuration(ms: number): string | null {
  if (ms <= 0) return null;
  const totalMinutes = Math.floor(ms / 60_000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days} hari ${hours} jam`;
  if (hours > 0) return `${hours} jam ${minutes} menit`;
  return `${minutes} menit`;
}

function formatDateTime(value: string | null): string {
  if (!value) return "-";
  return new Date(value).toLocaleString("id-ID", {
    day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
  });
}

export function SmtpMailSettings() {
  const [profiles, setProfiles] = useState<SmtpProfile[]>([]);
  const [logs, setLogs] = useState<SendLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<ProfileForm>(EMPTY_FORM);
  const [testRecipient, setTestRecipient] = useState("");
  const [testingId, setTestingId] = useState<string | null>(null);
  // Detak per detik supaya hitung mundur kuota ikut jalan.
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await callSmtp("list");
      setProfiles(data.profiles ?? []);
      setLogs(data.logs ?? []);
    } catch (error) {
      toast.error("Gagal memuat profil SMTP", { description: (error as Error).message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const stats = useMemo(() => {
    const active = profiles.filter((p) => p.is_active && p.status === "active").length;
    const used = profiles.reduce((sum, p) => sum + p.used_count, 0);
    const capacity = profiles.reduce((sum, p) => sum + p.daily_limit, 0);
    const sentToday = logs.filter(
      (log) => log.status === "sent" && Date.now() - new Date(log.created_at).getTime() < 86_400_000,
    ).length;
    return { active, used, capacity, sentToday };
  }, [profiles, logs]);

  const openCreate = () => {
    const nextPriority = profiles.length > 0 ? Math.max(...profiles.map((p) => p.priority)) + 1 : 1;
    setForm({ ...EMPTY_FORM, priority: nextPriority });
    setShowForm(true);
  };

  const openEdit = (profile: SmtpProfile) => {
    setForm({
      id: profile.id,
      label: profile.label,
      email: profile.email,
      app_password: "",
      host: profile.host,
      port: profile.port,
      use_tls: profile.use_tls,
      daily_limit: profile.daily_limit,
      window_minutes: profile.window_minutes,
      priority: profile.priority,
      notes: profile.notes ?? "",
      has_password: profile.has_password,
    });
    setShowForm(true);
  };

  const submitForm = async () => {
    if (!form.label.trim()) return toast.error("Nama profil wajib diisi");
    if (!form.email.trim()) return toast.error("Alamat email wajib diisi");
    if (!form.id && !form.app_password.trim()) return toast.error("App password wajib diisi");
    if (form.port < 1 || form.port > 65535) return toast.error("Port tidak valid");

    setBusy(true);
    try {
      const payload = {
        id: form.id ?? undefined,
        label: form.label.trim(),
        email: form.email.trim(),
        app_password: form.app_password.trim() || undefined,
        host: form.host.trim(),
        port: Number(form.port),
        use_tls: form.use_tls,
        daily_limit: Number(form.daily_limit),
        window_minutes: Number(form.window_minutes),
        priority: Number(form.priority),
        notes: form.notes.trim(),
      };
      if (form.id) {
        await callSmtp("update", payload);
        toast.success(`Profil "${payload.label}" disimpan`);
      } else {
        await callSmtp("create", payload);
        toast.success(`Profil "${payload.label}" ditambahkan`);
      }
      setShowForm(false);
      setForm(EMPTY_FORM);
      await load();
    } catch (error) {
      toast.error("Gagal menyimpan profil", { description: (error as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (profile: SmtpProfile) => {
    try {
      await callSmtp("update", { id: profile.id, is_active: !profile.is_active });
      toast.success(profile.is_active ? "Profil dinonaktifkan" : "Profil diaktifkan");
      await load();
    } catch (error) {
      toast.error("Gagal mengubah status", { description: (error as Error).message });
    }
  };

  const removeProfile = async (profile: SmtpProfile) => {
    if (!confirm(`Hapus profil "${profile.label}"? App passwordnya juga terhapus.`)) return;
    try {
      await callSmtp("delete", { id: profile.id });
      toast.success("Profil dihapus");
      await load();
    } catch (error) {
      toast.error("Gagal menghapus profil", { description: (error as Error).message });
    }
  };

  const resetUsage = async (profile: SmtpProfile) => {
    try {
      await callSmtp("reset_usage", { id: profile.id });
      toast.success(`Pemakaian "${profile.label}" direset`);
      await load();
    } catch (error) {
      toast.error("Gagal reset pemakaian", { description: (error as Error).message });
    }
  };

  const testSend = async (profile: SmtpProfile) => {
    if (!testRecipient.trim()) return toast.error("Isi alamat email tujuan dulu");
    setTestingId(profile.id);
    try {
      const result = await callSmtp("test_send", { id: profile.id, recipient: testRecipient.trim() });
      toast.success(result.message ?? "Email tes terkirim");
      await load();
    } catch (error) {
      toast.error("Gagal kirim email tes", { description: (error as Error).message });
      await load();
    } finally {
      setTestingId(null);
    }
  };

  if (loading) {
    return (
      <SectionCard>
        <div className="space-y-3">
          {[...Array(3)].map((_, index) => (
            <div key={index} className="h-20 rounded-xl bg-zinc-100 animate-pulse" />
          ))}
        </div>
      </SectionCard>
    );
  }

  return (
    <div className="space-y-4">
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-500 flex items-center justify-center">
            <Mail className="w-4 h-4 text-white" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-foreground">SMTP Mail</h3>
            <p className="text-xs text-muted-foreground">
              {profiles.length > 0
                ? `${stats.active} dari ${profiles.length} profil siap pakai`
                : "Belum ada akun email pengirim"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={load} title="Muat ulang">
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
          <Button size="sm" className="h-8" onClick={openCreate}>
            <Plus className="w-3.5 h-3.5 mr-1" /> Tambah Akun
          </Button>
        </div>
      </div>

      {/* ── Cara kerja ─────────────────────────────────────────────────── */}
      <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 space-y-1.5">
        <p className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5" /> Otomatis pindah akun saat kuota habis
        </p>
        <p className="text-xs text-blue-800 leading-relaxed">
          Setiap profil punya batas kirim harian sendiri. Kalau kuota suatu akun sudah
          penuh, sistem otomatis memakai akun berikutnya. Kuota yang sudah terisi akan
          dilacak waktunya, dan akun otomatis aktif lagi begitu jendela kuotanya terisi.
        </p>
      </div>

      {/* ── Ringkasan ──────────────────────────────────────────────────── */}
      {profiles.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="p-3 rounded-xl bg-card border border-border">
            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Profil Aktif</p>
            <p className="text-lg font-bold text-foreground mt-0.5">{stats.active}/{profiles.length}</p>
          </div>
          <div className="p-3 rounded-xl bg-card border border-border">
            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Kuota Terpakai</p>
            <p className="text-lg font-bold text-foreground mt-0.5">{stats.used}<span className="text-xs font-medium text-muted-foreground">/{stats.capacity}</span></p>
          </div>
          <div className="p-3 rounded-xl bg-card border border-border">
            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Terkirim (24 jam)</p>
            <p className="text-lg font-bold text-foreground mt-0.5">{stats.sentToday}</p>
          </div>
          <div className="p-3 rounded-xl bg-card border border-border">
            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Perlu Ditunggu</p>
            <p className="text-lg font-bold text-foreground mt-0.5">
              {profiles.filter((p) => p.status === "limited" || (p.cooldown_until && new Date(p.cooldown_until).getTime() > now)).length}
            </p>
          </div>
        </div>
      )}

      {/* ── Email tujuan untuk tes kirim ───────────────────────────────── */}
      {profiles.length > 0 && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-zinc-50 border border-zinc-200">
          <Send className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <Input
            value={testRecipient}
            onChange={(event) => setTestRecipient(event.target.value)}
            placeholder="Email tujuan untuk tes kirim (contoh: anda@gmail.com)"
            className="h-8 text-xs bg-white"
          />
        </div>
      )}

      {/* ── Form tambah / edit ─────────────────────────────────────────── */}
      {showForm && (
        <SectionCard className="border-blue-200 bg-blue-50/40">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-bold text-foreground">
              {form.id ? "Ubah Profil SMTP" : "Tambah Profil SMTP"}
            </p>
            <button
              onClick={() => { setShowForm(false); setForm(EMPTY_FORM); }}
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-[11px]">Nama Profil</Label>
              <Input
                value={form.label}
                onChange={(event) => setForm({ ...form, label: event.target.value })}
                placeholder="Gmail Utama"
                className="h-9 text-xs bg-white"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-[11px]">Alamat Email</Label>
              <Input
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
                placeholder="akun@gmail.com"
                className="h-9 text-xs bg-white"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-[11px]">
                App Password
                {form.id && <span className="text-muted-foreground font-normal"> (kosongkan kalau tidak diubah)</span>}
              </Label>
              <PasswordInput
                value={form.app_password}
                onChange={(event) => setForm({ ...form, app_password: event.target.value })}
                placeholder={form.has_password ? "•••••••••••• (terisi)" : "16 karakter app password"}
                className="h-9 text-xs bg-white"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-[11px]">Host & Port</Label>
              <div className="flex gap-2">
                <Input
                  value={form.host}
                  onChange={(event) => setForm({ ...form, host: event.target.value })}
                  placeholder="smtp.gmail.com"
                  className="h-9 text-xs bg-white flex-1"
                />
                <Input
                  value={form.port}
                  onChange={(event) => setForm({ ...form, port: Number(event.target.value) })}
                  type="number"
                  className="h-9 text-xs bg-white w-20"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-[11px]">Batas Kirim / Jendela</Label>
              <div className="flex gap-2">
                <Input
                  value={form.daily_limit}
                  onChange={(event) => setForm({ ...form, daily_limit: Number(event.target.value) })}
                  type="number"
                  min={1}
                  className="h-9 text-xs bg-white flex-1"
                />
                <Input
                  value={form.window_minutes}
                  onChange={(event) => setForm({ ...form, window_minutes: Number(event.target.value) })}
                  type="number"
                  min={1}
                  className="h-9 text-xs bg-white flex-1"
                />
              </div>
              <p className="text-[10px] text-muted-foreground">
                Batas email per jendela (default 500), durasi jendela dalam menit (default 1440 = 24 jam)
              </p>
            </div>
            <div className="space-y-1.5">
              <Label className="text-[11px]">Prioritas</Label>
              <Input
                value={form.priority}
                onChange={(event) => setForm({ ...form, priority: Number(event.target.value) })}
                type="number"
                className="h-9 text-xs bg-white"
              />
              <p className="text-[10px] text-muted-foreground">Makin kecil, makin dulu dipakai</p>
            </div>
          </div>

          <div className="flex items-center justify-between mt-3 pt-3 border-t border-blue-200">
            <label className="flex items-center gap-2 text-[11px] text-foreground">
              <Switch
                checked={form.use_tls}
                onCheckedChange={(checked) => setForm({ ...form, use_tls: checked })}
                className="h-5 w-9"
              />
              Pakai TLS langsung (port 465)
            </label>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="h-8" onClick={() => { setShowForm(false); setForm(EMPTY_FORM); }}>
                Batal
              </Button>
              <Button size="sm" className="h-8" onClick={submitForm} disabled={busy}>
                {busy ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1" />}
                Simpan
              </Button>
            </div>
          </div>
        </SectionCard>
      )}

      {/* ── Daftar profil ──────────────────────────────────────────────── */}
      {profiles.length === 0 ? (
        <SectionCard>
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <Inbox className="w-8 h-8 text-zinc-300" />
            <p className="text-xs font-semibold text-foreground">Belum ada akun email pengirim</p>
            <p className="text-xs text-muted-foreground max-w-xs">
              Tambahkan minimal satu akun Gmail dengan app password. Kalau kuota habis, sistem
              otomatis beralih ke akun berikutnya.
            </p>
            <Button size="sm" className="mt-1" onClick={openCreate}>
              <Plus className="w-3.5 h-3.5 mr-1" /> Tambah Akun
            </Button>
          </div>
        </SectionCard>
      ) : (
        <div className="space-y-2">
          {profiles.map((profile) => {
            const meta = STATUS_META[profile.status] ?? STATUS_META.active;
            const StatusIcon = meta.icon;
            const usedPercent = profile.daily_limit > 0
              ? Math.min(100, Math.round((profile.used_count / profile.daily_limit) * 100))
              : 0;
            // Kuota terisi lagi = akhir jendela kuota berjalan.
            const quotaResetAt = profile.window_started_at
              ? new Date(new Date(profile.window_started_at).getTime() + profile.window_minutes * 60_000).toISOString()
              : null;
            const cooldownLeft = profile.cooldown_until
              ? formatDuration(new Date(profile.cooldown_until).getTime() - now)
              : null;
            const quotaLeft = quotaResetAt
              ? formatDuration(new Date(quotaResetAt).getTime() - now)
              : null;
            const isFull = profile.used_count >= profile.daily_limit;

            return (
              <SectionCard key={profile.id} padding="sm" className={cn(!profile.is_active && "opacity-60")}>
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-zinc-100 flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4 text-zinc-500" />
                  </div>

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-semibold text-foreground truncate">{profile.label}</p>
                      <span className={cn("inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-bold", meta.className)}>
                        <StatusIcon className="w-3 h-3" /> {meta.label}
                      </span>
                      {!profile.is_active && (
                        <span className="px-1.5 py-0.5 rounded-md border border-zinc-200 bg-zinc-50 text-[10px] font-bold text-zinc-500">
                          Nonaktif
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground font-mono truncate">
                      {profile.email} · {profile.host}:{profile.port} · #{profile.priority}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      title="Tes kirim email"
                      disabled={testingId === profile.id || !testRecipient.trim()}
                      onClick={() => testSend(profile)}
                    >
                      {testingId === profile.id
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <Send className="w-3.5 h-3.5" />}
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7" title="Ubah" onClick={() => openEdit(profile)}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-destructive hover:text-destructive"
                      title="Hapus"
                      onClick={() => removeProfile(profile)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>

                {/* Bar kuota */}
                <div className="mt-2.5 space-y-1">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-bold text-muted-foreground uppercase tracking-wide">Kuota terpakai</span>
                    <span className={cn("font-bold", isFull ? "text-red-600" : usedPercent >= 80 ? "text-amber-600" : "text-zinc-600")}>
                      {profile.used_count}/{profile.daily_limit} ({usedPercent}%)
                    </span>
                  </div>
                  <Progress
                    value={usedPercent}
                    className={cn(
                      "h-1.5 bg-zinc-100",
                      isFull ? "[&>div]:bg-red-500" : usedPercent >= 80 ? "[&>div]:bg-amber-500" : "[&>div]:bg-emerald-500",
                    )}
                  />
                </div>

                {/* Info waktu */}
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-muted-foreground">
                  {cooldownLeft && (
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
                      <Clock className="w-3 h-3" /> Tersedia lagi dalam {cooldownLeft}
                    </span>
                  )}
                  {!cooldownLeft && quotaLeft && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Kuota terisi lagi dalam {quotaLeft}
                    </span>
                  )}
                  {!cooldownLeft && !quotaLeft && profile.window_started_at && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Jendela kuota baru dibuka
                    </span>
                  )}
                  <span>Terakhir dipakai: {formatDateTime(profile.last_used_at)}</span>
                  <button
                    onClick={() => resetUsage(profile)}
                    className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                    title="Kosongkan counter pemakaian profil ini"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset pemakaian
                  </button>
                </div>

                {profile.last_error && (
                  <div className="mt-2 flex items-start gap-1.5 p-2 rounded-lg bg-red-50 border border-red-200">
                    <AlertTriangle className="w-3 h-3 text-red-600 shrink-0 mt-0.5" />
                    <p className="text-[10px] text-red-700 break-words">{profile.last_error}</p>
                  </div>
                )}

                <div className="mt-2 flex items-center justify-between">
                  <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
                    <Switch
                      checked={profile.is_active}
                      onCheckedChange={() => toggleActive(profile)}
                      className="h-4 w-7"
                    />
                    {profile.is_active ? "Dipakai untuk kirim email" : "Tidak dipakai untuk kirim email"}
                  </label>
                  {!profile.has_password && (
                    <span className="text-[10px] font-bold text-amber-600 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-md">
                      app password belum diisi
                    </span>
                  )}
                </div>
              </SectionCard>
            );
          })}
        </div>
      )}

      {/* ── Riwayat pengiriman ─────────────────────────────────────────── */}
      {logs.length > 0 && (
        <SectionCard padding="sm">
          <p className="text-xs font-bold text-foreground mb-2">Riwayat pengiriman terakhir</p>
          <div className="space-y-1 max-h-56 overflow-y-auto">
            {logs.map((log) => (
              <div key={log.id} className="flex items-start gap-2 text-[11px] py-1 border-b border-border/50 last:border-0">
                <span
                  className={cn(
                    "mt-0.5 w-1.5 h-1.5 rounded-full shrink-0",
                    log.status === "sent" ? "bg-emerald-500" : "bg-red-500",
                  )}
                />
                <div className="flex-1 min-w-0">
                  <p className="truncate text-foreground">
                    {log.recipient}
                    {log.profile_label && <span className="text-muted-foreground"> · {log.profile_label}</span>}
                  </p>
                  {log.error_message && (
                    <p className="text-red-600 break-words">{log.error_message}</p>
                  )}
                </div>
                <span className="text-muted-foreground shrink-0">{formatDateTime(log.created_at)}</span>
              </div>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
