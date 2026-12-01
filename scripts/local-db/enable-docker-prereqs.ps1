<#
.SYNOPSIS
  Mengaktifkan prasyarat Docker Desktop (WSL2 + Virtual Machine Platform) di Windows.
.DESCRIPTION
  Wajib dijalankan sebagai Administrator, dan butuh restart setelah fitur diaktifkan.
  Virtualization (Intel VT-x / AMD-V) sendiri harus dinyalakan di BIOS/UEFI -
  script ini hanya bisa mendeteksi, tidak bisa mengubahnya.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\scripts\local-db\enable-docker-prereqs.ps1
#>
[CmdletBinding()]
param(
  [switch]$Elevate
)

$ErrorActionPreference = 'Stop'

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
  [Security.Principal.WindowsBuiltInRole]::Administrator)

if (-not $isAdmin) {
  Write-Host 'Script ini butuh hak Administrator.' -ForegroundColor Yellow
  if ($Elevate) {
    Start-Process powershell -Verb RunAs -ArgumentList @(
      '-ExecutionPolicy', 'Bypass', '-File', "`"$PSCommandPath`"", '-Elevate'
    )
    return
  }
  Write-Host 'Jalankan ulang dengan -Elevate atau buka PowerShell sebagai Administrator.'
  return
}

# 1. Cek virtualisasi BIOS
$cpuInfo = Get-CimInstance Win32_Processor | Select-Object -First 1
$fw = Get-CimInstance -ClassName Win32_BIOS 2>$null
$virtEnabled = ($fw -and $fw.VirtualizationFirmwareEnabled)
Write-Host ("VirtualizationFirmwareEnabled : {0}" -f $virtEnabled)
if (-not $virtEnabled) {
  Write-Host 'Virtualization belum aktif -> nyalakan Intel VT-x / AMD-V di BIOS, lalu restart.' -ForegroundColor Red
  Write-Host 'Setelah itu jalankan script ini lagi.'
  return
}

# 2. Enable Windows optional features
$features = @('Microsoft-Windows-Subsystem-Linux', 'VirtualMachinePlatform')
foreach ($f in $features) {
  $state = (Get-WindowsOptionalFeature -Online -FeatureName $f -ErrorAction SilentlyContinue).State
  Write-Host ("Feature {0} : {1}" -f $f, $state)
  if ($state -ne 'Enabled') {
    Write-Host "  Enabling $f ..."
    Enable-WindowsOptionalFeature -Online -FeatureName $f -All -NoRestart | Out-Null
  }
}

# 3. Set WSL2 sebagai default
try { wsl --set-default-version 2 | Out-Null } catch {}

Write-Host ''
Write-Host 'Fitur Windows sudah diaktifkan.' -ForegroundColor Green
Write-Host 'LANGKAH BERIKUTNYA:'
Write-Host '  1. Restart Windows.'
Write-Host '  2. Jalankan: supabase start   (dari folder project root)'
Write-Host '  3. Jalankan: supabase db reset  (35 migrasi + seed.sql)'
Write-Host '  4. Jalankan: supabase functions serve  (13 edge functions)'
Write-Host '  5. Arahkan .env ke localhost: supabase status --output env'
