param(
  [Parameter(Mandatory = $true)]
  [string]$NewFilePath,
  [string]$MasterFileId = "1PLHOTCijUx4uQQxN4kKcbc9e_klOBp5J",
  [string]$ArchiveFolderId = "1wvnP0n7nG9YnFWEYy9uIawHG_mKIjEQ0",
  [string]$Account = "jordilwbailey@gmail.com"
)

if (-not (Test-Path $NewFilePath)) {
  Write-Error "File not found: $NewFilePath"
  exit 1
}

$env:AGY_ACCOUNT = $Account
$stamp = Get-Date -Format "yyyy-MM-dd_HHmm"
$archiveName = "366_Business_Projects_Master_$stamp.xlsx"

Write-Host "1/2 Archiving current Master Workbook as $archiveName..."
gdrive mutate cp $MasterFileId $archiveName --parent $ArchiveFolderId
if ($LASTEXITCODE -ne 0) {
  Write-Error "Archive copy failed; aborting update so previous file is preserved."
  exit 1
}

Write-Host "2/2 Updating live Master Workbook in place (preserving link & revision history)..."
gdrive mutate update $MasterFileId $NewFilePath
if ($LASTEXITCODE -ne 0) {
  Write-Error "Master update failed."
  exit 1
}

Write-Host "Done! Previous version saved in 99 - Archive (Previous Versions) and live file updated."
