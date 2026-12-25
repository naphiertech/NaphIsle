<#
.SYNOPSIS
  Optional helper to register a local Windows Sparse Package identity for NaphIsle
  so Windows allows WinRT UserNotificationListener to mirror real system toasts
  (Discord, Outlook, Teams, Phone Link, Chrome, etc.) into the NaphIsle Inbox.

.DESCRIPTION
  Windows restricts UserNotificationListener to apps with Package Identity.
  Run this script once from an elevated PowerShell prompt if you want real
  Action Center mirroring on an unpackaged local build of naphisle.exe.
#>
param(
  [string]$ExeDir = (Resolve-Path (Join-Path $PSScriptRoot "..\src-tauri\target\release")).Path
)

$ErrorActionPreference = "Stop"

$pkgDir = Join-Path $env:LOCALAPPDATA "NaphIsle\sparse-pkg"
New-Item -ItemType Directory -Force -Path $pkgDir | Out-Null

$manifest = @"
<?xml version="1.0" encoding="utf-8"?>
<Package
  xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
  xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
  xmlns:uap10="http://schemas.microsoft.com/appx/manifest/uap/windows10/10"
  xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
  IgnorableNamespaces="uap uap10 rescap">
  <Identity Name="NaphIsle.Desktop" Publisher="CN=NaphIsleLocalDev" Version="1.0.0.0" />
  <Properties>
    <DisplayName>NaphIsle</DisplayName>
    <PublisherDisplayName>NaphIsle</PublisherDisplayName>
    <Logo>icon.png</Logo>
    <uap10:AllowExternalContent>true</uap10:AllowExternalContent>
  </Properties>
  <Resources>
    <Resource Language="en-us" />
  </Resources>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.19041.0" MaxVersionTested="10.0.26100.0" />
  </Dependencies>
  <Capabilities>
    <rescap:Capability Name="runFullTrust" />
    <uap:Capability Name="userNotificationListener" />
  </Capabilities>
  <Applications>
    <Application Id="NaphIsle" Executable="naphisle.exe" uap10:TrustLevel="mediumIL" uap10:RuntimeBehavior="win32App">
      <uap:VisualElements DisplayName="NaphIsle" Description="Liquid Dynamic Island utility for Windows" Square150x150Logo="icon.png" Square44x44Logo="icon.png" BackgroundColor="#0a0a0a" />
    </Application>
  </Applications>
</Package>
"@

$iconSrc = Join-Path $PSScriptRoot "..\src-tauri\icons\128x128.png"
if (Test-Path $iconSrc) {
  Copy-Item $iconSrc (Join-Path $pkgDir "icon.png") -Force
}

$manifestPath = Join-Path $pkgDir "AppxManifest.xml"
Set-Content -Path $manifestPath -Value $manifest -Encoding UTF8

Write-Host "Registering NaphIsle Sparse Package pointing to: $ExeDir"
Add-AppxPackage -Register $manifestPath -ExternalLocation $ExeDir
Write-Host "Done! Relaunch naphisle.exe from Start Menu or $ExeDir to enable Windows Action Center toast mirroring."
