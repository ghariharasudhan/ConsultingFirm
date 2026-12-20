$ProgressPreference='SilentlyContinue'
$root = 'C:\dev\ConsultingFirm\kanakkupillai-services'
$ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
$m = Import-Csv "$root\_manifest.csv"
$log = @()
$i = 0
foreach ($row in $m) {
  $i++
  $dir = Join-Path $root $row.GroupFolder
  $htmlPath = Join-Path $dir ($row.Slug + '.source.html')
  $status = ''
  $len = 0
  try {
    $resp = Invoke-WebRequest -Uri $row.URL -UseBasicParsing -Headers @{'User-Agent'=$ua} -TimeoutSec 45
    $status = $resp.StatusCode
    $resp.Content | Out-File -FilePath $htmlPath -Encoding utf8
    $len = $resp.Content.Length
  } catch {
    $status = "ERR: " + $_.Exception.Message
    if ($_.Exception.Response -and $_.Exception.Response.StatusCode) { $status = "HTTP " + [int]$_.Exception.Response.StatusCode }
  }
  $log += [pscustomobject]@{ Idx=$i; Category=$row.Category; Service=$row.Service; Slug=$row.Slug; URL=$row.URL; Status=$status; Bytes=$len }
  Start-Sleep -Milliseconds 400
}
$log | Export-Csv -Path "$root\_download_log.csv" -NoTypeInformation -Encoding utf8
"DONE. Total: $($log.Count)"
"OK (200): $(($log | Where-Object { $_.Status -eq 200 }).Count)"
"Failures:"
$log | Where-Object { $_.Status -ne 200 } | ForEach-Object { "  [{0}] {1} -> {2}" -f $_.Slug, $_.Status, $_.URL }
