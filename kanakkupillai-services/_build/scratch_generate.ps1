# Generates per-service writeup .md files, master CSV and master MD
# from category data JSON files produced by Claude (kanakkupillai-services\_data\*.json)
$root = 'C:\dev\ConsultingFirm\kanakkupillai-services'
$dataDir = Join-Path $root '_data'
$m = Import-Csv "$root\_manifest.csv"
$mBySlug = @{}
foreach ($r in $m) { $mBySlug[$r.Slug] = $r }

$all = @()
Get-ChildItem $dataDir -Filter '*.json' | ForEach-Object {
  $j = Get-Content $_.FullName -Raw | ConvertFrom-Json
  foreach ($s in $j) { $all += $s }
}

function AsList($x) {
  if ($null -eq $x) { return @() }
  if ($x -is [string]) { return @($x) }
  return $x
}

$csv = @()
$masterSections = @{}

foreach ($s in $all) {
  $mrow = $mBySlug[$s.slug]
  if (-not $mrow) { Write-Warning "No manifest row for slug $($s.slug)"; continue }
  $docs = AsList $s.documents
  $proc = AsList $s.process
  $other = AsList $s.otherdetails
  $elig = AsList $s.eligibility

  $md = @()
  $md += "# $($s.service)"
  $md += ""
  $md += "| Field | Value |"
  $md += "|---|---|"
  $md += "| **Service Category** | $($s.category) |"
  $md += "| **Service** | $($s.service) |"
  $md += "| **Provider** | Kanakkupillai |"
  $md += "| **Source URL** | $($mrow.URL) |"
  if ($s.timeline) { $md += "| **Typical Timeline** | $($s.timeline) |" }
  if ($s.fees) { $md += "| **Indicative Fees (site)** | $($s.fees) |" }
  $md += ""
  $md += "## What is it?"
  $md += ""
  $md += $s.whatisit
  $md += ""
  if ($elig.Count) {
    $md += "## Who needs it / Eligibility"
    $md += ""
    foreach ($e in $elig) { $md += "- $e" }
    $md += ""
  }
  $md += "## Documents Required"
  $md += ""
  if ($docs.Count) { foreach ($d in $docs) { $md += "- $d" } } else { $md += "_Not specified on the page._" }
  $md += ""
  $md += "## Process / Steps"
  $md += ""
  if ($proc.Count) { $i=0; foreach ($p in $proc) { $i++; $md += "$i. $p" } } else { $md += "_Not specified on the page._" }
  $md += ""
  if ($other.Count) {
    $md += "## Other Details"
    $md += ""
    foreach ($o in $other) { $md += "- $o" }
    $md += ""
  }
  $md += "---"
  $md += "_Source: $($mrow.URL) - captured $(Get-Date -Format 'yyyy-MM-dd'). Raw HTML saved alongside as ``$($s.slug).source.html``._"

  $outMd = Join-Path (Join-Path $root $mrow.GroupFolder) ($s.slug + '.md')
  ($md -join "`r`n") | Out-File -FilePath $outMd -Encoding utf8

  $csv += [pscustomobject]@{
    Category = $s.category
    Service = $s.service
    Slug = $s.slug
    URL = $mrow.URL
    'What is it' = $s.whatisit
    'Documents Required' = ($docs -join ' | ')
    'Process' = (( $proc | ForEach-Object { $j=[array]::IndexOf($proc,$_)+1; "$j) $_" }) -join ' | ')
    'Timeline' = $s.timeline
    'Fees' = $s.fees
    'Eligibility' = ($elig -join ' | ')
    'Other Details' = ($other -join ' | ')
  }

  if (-not $masterSections.ContainsKey($s.category)) { $masterSections[$s.category] = @() }
  $masterSections[$s.category] += $s
}

$csv | Export-Csv -Path "$root\kanakkupillai-services-master.csv" -NoTypeInformation -Encoding utf8

# Master MD
$mm = @()
$mm += "# Kanakkupillai - Full Services Catalogue"
$mm += ""
$mm += "Documented from https://www.kanakkupillai.com - captured $(Get-Date -Format 'yyyy-MM-dd')."
$mm += "Total services documented: $($csv.Count). One folder per service group; each service has a ``.md`` writeup and a ``.source.html`` raw capture."
$mm += ""
$mm += "## Contents"
$mm += ""
$catOrder = $m | Select-Object -ExpandProperty Category -Unique
foreach ($c in $catOrder) { if ($masterSections.ContainsKey($c)) { $mm += "- **$c** - $($masterSections[$c].Count) services" } }
$mm += ""
foreach ($c in $catOrder) {
  if (-not $masterSections.ContainsKey($c)) { continue }
  $mm += "---"
  $mm += ""
  $mm += "# $c"
  $mm += ""
  foreach ($s in $masterSections[$c]) {
    $mrow = $mBySlug[$s.slug]
    $docs = AsList $s.documents
    $proc = AsList $s.process
    $other = AsList $s.otherdetails
    $mm += "## $($s.service)"
    $mm += ""
    $mm += "**Source:** $($mrow.URL)  "
    if ($s.timeline) { $mm += "**Timeline:** $($s.timeline)  " }
    if ($s.fees) { $mm += "**Indicative fees (site):** $($s.fees)  " }
    $mm += ""
    $mm += "**What is it?** $($s.whatisit)"
    $mm += ""
    if ($docs.Count) {
      $mm += "**Documents required:**"
      foreach ($d in $docs) { $mm += "- $d" }
      $mm += ""
    }
    if ($proc.Count) {
      $mm += "**Process:**"
      $i=0; foreach ($p in $proc) { $i++; $mm += "$i. $p" }
      $mm += ""
    }
    if ($other.Count) {
      $mm += "**Other details:**"
      foreach ($o in $other) { $mm += "- $o" }
      $mm += ""
    }
  }
}
($mm -join "`r`n") | Out-File -FilePath "$root\kanakkupillai-services-master.md" -Encoding utf8

"Generated $($csv.Count) service writeups."
"CSV: $root\kanakkupillai-services-master.csv"
"MD : $root\kanakkupillai-services-master.md"
$csv | Group-Object Category | ForEach-Object { "  {0}: {1}" -f $_.Name, $_.Count }
