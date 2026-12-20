param([Parameter(Mandatory=$true)][string]$GroupFolder)
$root = 'C:\dev\ConsultingFirm\kanakkupillai-services'
$m = Import-Csv "$root\_manifest.csv" | Where-Object { $_.GroupFolder -eq $GroupFolder }

function Seg([string]$text, [string[]]$patterns, [int]$maxlen) {
  foreach ($p in $patterns) {
    $mt = [regex]::Match($text, $p, 'IgnoreCase')
    if ($mt.Success) {
      $s = $mt.Index
      $len = [Math]::Min($text.Length - $s, $maxlen)
      return $text.Substring($s, $len).Trim()
    }
  }
  return ''
}

foreach ($row in $m) {
  $dir = Join-Path $root $row.GroupFolder
  $txtPath = Join-Path $dir ($row.Slug + '.content.txt')
  $htmlPath = Join-Path $dir ($row.Slug + '.source.html')
  "==================== SERVICE START ===================="
  "SLUG: $($row.Slug) | SERVICE: $($row.Service) | CATEGORY: $($row.Category)"
  "URL: $($row.URL)"
  if (-not (Test-Path $txtPath)) { "[NO CONTENT FILE]"; "==================== SERVICE END ===================="; ""; continue }
  $t = ((Get-Content $txtPath -Raw) -replace "\uFEFF",'')

  # pricing values from raw html
  $prices = @()
  if (Test-Path $htmlPath) {
    $raw = Get-Content $htmlPath -Raw
    $pm = [regex]::Matches($raw, '(?:&#8377;|&#x20B9;|\u20B9|INR|Rs\.?)\s*([0-9][0-9,]{2,})')
    $prices = ($pm | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique -First 8)
  }

  $head = if ($t.Length -gt 2200) { $t.Substring(0,2200) } else { $t }
  $elig = Seg $t @('Eligibility Criteria','Eligibility\s+for','Who (Should|Can|Is Eligible|Needs)','Prerequisites','Applicability') 900
  $docs = Seg $t @('Documents?\s+Required','Documents?\s+Needed','Checklist\s+(for|of)','List of Documents','Required Documents?','Documents? for') 1600
  $proc = Seg $t @('Registration Process','Process\s+of\b','Procedure\s+(for|of)','\bProcess\s+in India','Step-by-Step','Steps\s+(for|to|involved|in)','How to (Register|Apply|File|Get|Obtain|Do)','Registration Procedure','Process Online','\bProcess\b.{0,40}\n') 2600

  "--HEAD--"
  $head
  if ($elig) { "--ELIGIBILITY--"; $elig }
  if ($docs) { "--DOCUMENTS--"; $docs }
  if ($proc) { "--PROCESS--"; $proc }
  if ($prices.Count) { "--PRICE VALUES (INR, from pricing table)--"; ($prices -join ', ') }
  "==================== SERVICE END ===================="
  ""
}
