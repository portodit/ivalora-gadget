# Buat akun admin lokal (GoTrue) + lengkapi profile/role/branch di DB.
# Password admin mengikuti dokumentasi repo: admin123.
param(
  [string]$Workdir = "$PSScriptRoot\..\..\local-supabase",
  [string]$DbHost = '127.0.0.1',
  [int]$DbPort = 54922,
  [string]$DbUser = 'postgres',
  [string]$DbName = 'postgres',
  [string]$Password = 'postgres'
)

$ErrorActionPreference = 'Continue'
$projectRoot = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$workdir = (Resolve-Path $Workdir).Path

$status = & supabase status --workdir $workdir -o env 2>$null | Out-String
$kv = @{}
foreach ($line in $status -split "`r?`n") {
  if ($line -match '^\s*([A-Z0-9_]+)\s*=\s*"?([^"]*)"?\s*$') { $kv[$Matches[1]] = $Matches[2] }
}
$api = $kv['API_URL']
$serviceKey = if ($kv['SERVICE_ROLE_KEY']) { $kv['SERVICE_ROLE_KEY'] } else { $kv['SECRET_KEY'] }

$accounts = @(
  @{ email = 'bliaditdev@gmail.com';  name = 'Admin Ivalora';          role = 'super_admin'; password = 'admin123' },
  @{ email = 'portodit@gmail.com';    name = 'Karyawan Eastern Park';  role = 'employee';    password = 'admin123' }
)

$headers = @{ apikey = $serviceKey; Authorization = "Bearer $serviceKey"; 'Content-Type' = 'application/json' }

# GoTrue versi baru membalas daftar user sebagai objek { users: [...] };
# versi lama membalas array langsung. Ambil array-nya sekali di sini.
function Get-AdminUsers {
  $resp = Invoke-RestMethod -Uri "$api/auth/v1/admin/users" -Headers $headers -Method Get -ErrorAction Stop
  if ($resp.users) { return $resp.users }
  return $resp
}

foreach ($acc in $accounts) {
  $body = @{
    email = $acc.email
    password = $acc.password
    email_confirm = $true
    user_metadata = @{ full_name = $acc.name }
  } | ConvertTo-Json -Depth 4

  try {
    $existing = Get-AdminUsers | Where-Object { $_.email -eq $acc.email } | Select-Object -First 1
  } catch { $existing = $null }

  if ($existing) {
    $uid = $existing.id
    Invoke-RestMethod -Uri "$api/auth/v1/admin/users/$uid" -Headers $headers -Method Put -Body (
      @{ password = $acc.password; email_confirm = $true; user_metadata = @{ full_name = $acc.name } } | ConvertTo-Json -Depth 4
    ) | Out-Null
    Write-Host "user sudah ada, password di-reset: $($acc.email)"
  } else {
    try {
      $created = Invoke-RestMethod -Uri "$api/auth/v1/admin/users" -Headers $headers -Method Post -Body $body -ErrorAction Stop
      $uid = $created.id
      Write-Host "user dibuat: $($acc.email)"
    } catch {
      # racing/duplikat: ambil user yang sudah ada lalu reset password-nya
      $existing = Get-AdminUsers | Where-Object { $_.email -eq $acc.email } | Select-Object -First 1
      if (-not $existing) { throw }
      $uid = $existing.id
      Invoke-RestMethod -Uri "$api/auth/v1/admin/users/$uid" -Headers $headers -Method Put -Body (
        @{ password = $acc.password; email_confirm = $true; user_metadata = @{ full_name = $acc.name } } | ConvertTo-Json -Depth 4
      ) | Out-Null
      Write-Host "user sudah ada, password di-reset: $($acc.email)"
    }
  }

  # Lengkapi tabel aplikasi
  $env:PGPASSWORD = $Password
  $psql = (Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\psql.exe' | Sort-Object FullName -Descending | Select-Object -First 1).FullName
  $sql = @"
UPDATE public.user_profiles SET status = 'active', full_name = '$($acc.name)', email = '$($acc.email)', updated_at = now() WHERE id = '$uid';
INSERT INTO public.user_profiles (id, email, full_name, status) VALUES ('$uid', '$($acc.email)', '$($acc.name)', 'active') ON CONFLICT (id) DO UPDATE SET status = 'active', full_name = EXCLUDED.full_name;
INSERT INTO public.user_roles (user_id, role) VALUES ('$uid', '$($acc.role)') ON CONFLICT DO NOTHING;
INSERT INTO public.user_branches (user_id, branch_id, is_default) SELECT '$uid', id, true FROM public.branches ORDER BY id LIMIT 1 ON CONFLICT DO NOTHING;
"@
  & $psql -w -q -h $DbHost -p $DbPort -U $DbUser -d $DbName -v ON_ERROR_STOP=0 -c $sql 2>&1 | Out-String | Write-Host
  Write-Host "  -> id=$uid role=$($acc.role)"
}
