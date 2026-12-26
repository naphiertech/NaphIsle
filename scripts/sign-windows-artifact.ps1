param(
  [Parameter(Mandatory = $true)]
  [string]$FilePath
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $FilePath)) {
  Write-Error "Artifact to sign not found: $FilePath"
  exit 1
}

function Resolve-SignTool {
  $kitTool = Get-ChildItem -Path "C:\Program Files (x86)\Windows Kits\10\bin\*\x64\signtool.exe" -ErrorAction SilentlyContinue |
    Sort-Object FullName -Descending |
    Select-Object -First 1 -ExpandProperty FullName
  if ($kitTool) {
    return $kitTool
  }
  $cmd = Get-Command signtool.exe -ErrorAction SilentlyContinue
  if ($cmd) {
    return $cmd.Source
  }
  return $null
}

$signtool = Resolve-SignTool
if (-not $signtool) {
  Write-Error "signtool.exe not found on runner."
  exit 1
}

$hasPfx = (-not [string]::IsNullOrWhiteSpace($env:WINDOWS_CERT_PFX_BASE64)) -and (-not [string]::IsNullOrWhiteSpace($env:WINDOWS_CERT_PASSWORD))
$hasAzure = (-not [string]::IsNullOrWhiteSpace($env:AZURE_TENANT_ID)) `
  -and (-not [string]::IsNullOrWhiteSpace($env:AZURE_CLIENT_ID)) `
  -and (-not [string]::IsNullOrWhiteSpace($env:AZURE_CLIENT_SECRET)) `
  -and (-not [string]::IsNullOrWhiteSpace($env:AZURE_TRUSTED_SIGNING_ENDPOINT)) `
  -and (-not [string]::IsNullOrWhiteSpace($env:AZURE_TRUSTED_SIGNING_ACCOUNT)) `
  -and (-not [string]::IsNullOrWhiteSpace($env:AZURE_TRUSTED_SIGNING_CERT_PROFILE))

$tempRoot = if (-not [string]::IsNullOrWhiteSpace($env:RUNNER_TEMP)) {
  $env:RUNNER_TEMP
} else {
  [System.IO.Path]::GetTempPath()
}

if ($hasPfx) {
  $timestampUrl = if (-not [string]::IsNullOrWhiteSpace($env:WINDOWS_TIMESTAMP_URL)) {
    $env:WINDOWS_TIMESTAMP_URL.Trim()
  } else {
    "http://timestamp.digicert.com"
  }

  $pfxPath = Join-Path $tempRoot ("naphisle-signing-" + [Guid]::NewGuid().ToString("N") + ".pfx")
  try {
    $certBytes = [Convert]::FromBase64String($env:WINDOWS_CERT_PFX_BASE64.Trim())
    [System.IO.File]::WriteAllBytes($pfxPath, $certBytes)

    Write-Host "Signing $FilePath with PFX certificate..."
    & $signtool sign /fd SHA256 /tr $timestampUrl /td SHA256 /f $pfxPath /p $env:WINDOWS_CERT_PASSWORD $FilePath
    if ($LASTEXITCODE -ne 0) {
      Write-Error "signtool.exe failed while signing $FilePath (exit code $LASTEXITCODE)."
      exit $LASTEXITCODE
    }
  } finally {
    if (Test-Path -LiteralPath $pfxPath) {
      Remove-Item -LiteralPath $pfxPath -Force -ErrorAction SilentlyContinue
    }
  }
  exit 0
}

if ($hasAzure) {
  $dlibPath = $env:AZURE_TRUSTED_SIGNING_DLIB_PATH
  if ([string]::IsNullOrWhiteSpace($dlibPath) -or -not (Test-Path -LiteralPath $dlibPath)) {
    Write-Error "AZURE_TRUSTED_SIGNING_DLIB_PATH is not set or does not exist."
    exit 1
  }

  $timestampUrl = if (-not [string]::IsNullOrWhiteSpace($env:WINDOWS_TIMESTAMP_URL)) {
    $env:WINDOWS_TIMESTAMP_URL.Trim()
  } else {
    "http://timestamp.acs.microsoft.com"
  }

  $metadataPath = Join-Path $tempRoot ("naphisle-azure-signing-" + [Guid]::NewGuid().ToString("N") + ".json")
  try {
    $metadata = @{
      Endpoint               = $env:AZURE_TRUSTED_SIGNING_ENDPOINT.Trim()
      CodeSigningAccountName = $env:AZURE_TRUSTED_SIGNING_ACCOUNT.Trim()
      CertificateProfileName = $env:AZURE_TRUSTED_SIGNING_CERT_PROFILE.Trim()
    } | ConvertTo-Json -Depth 3

    [System.IO.File]::WriteAllText(
      $metadataPath,
      $metadata,
      [System.Text.UTF8Encoding]::new($false)
    )

    Write-Host "Signing $FilePath with Azure Trusted Signing..."
    & $signtool sign /v /fd SHA256 /tr $timestampUrl /td SHA256 /dlib $dlibPath /dmdf $metadataPath $FilePath
    if ($LASTEXITCODE -ne 0) {
      Write-Error "signtool.exe failed while signing $FilePath via Azure Trusted Signing (exit code $LASTEXITCODE)."
      exit $LASTEXITCODE
    }
  } finally {
    if (Test-Path -LiteralPath $metadataPath) {
      Remove-Item -LiteralPath $metadataPath -Force -ErrorAction SilentlyContinue
    }
  }
  exit 0
}

Write-Error "sign-windows-artifact.ps1 was invoked without PFX or Azure Trusted Signing credentials configured."
exit 1
