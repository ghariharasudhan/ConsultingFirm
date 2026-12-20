# Converts each *.source.html into a cleaned *.content.txt (substantive text only)
$root = 'C:\dev\ConsultingFirm\kanakkupillai-services'
$m = Import-Csv "$root\_manifest.csv"
$done = 0; $skip = 0
foreach ($row in $m) {
  $dir = Join-Path $root $row.GroupFolder
  $htmlPath = Join-Path $dir ($row.Slug + '.source.html')
  $txtPath  = Join-Path $dir ($row.Slug + '.content.txt')
  if (-not (Test-Path $htmlPath)) { $skip++; continue }
  $h = Get-Content $htmlPath -Raw -ErrorAction SilentlyContinue
  if (-not $h -or $h.Length -lt 200) { $skip++; continue }

  $bi = $h.IndexOf('<body'); if ($bi -ge 0) { $h = $h.Substring($bi) }
  $h = [regex]::Replace($h, '(?is)<script.*?</script>', ' ')
  $h = [regex]::Replace($h, '(?is)<style.*?</style>', ' ')
  $h = [regex]::Replace($h, '(?is)<noscript.*?</noscript>', ' ')
  $h = [regex]::Replace($h, '(?is)<svg.*?</svg>', ' ')
  $h = [regex]::Replace($h, '(?is)<header.*?</header>', ' ')
  $h = [regex]::Replace($h, '(?is)<footer.*?</footer>', ' ')
  $h = [regex]::Replace($h, '(?is)<nav.*?</nav>', ' ')
  $h = [regex]::Replace($h, '(?is)<form.*?</form>', ' ')
  $h = [regex]::Replace($h, '(?i)</(p|div|li|h1|h2|h3|h4|h5|h6|tr|table|ul|ol|section|article|br|dd|dt)>', "`n")
  $h = [regex]::Replace($h, '(?i)<br\s*/?>', "`n")
  $h = [regex]::Replace($h, '(?i)<li[^>]*>', "`n- ")
  $h = [regex]::Replace($h, '(?s)<[^>]+>', ' ')
  $h = $h -replace '&nbsp;',' ' -replace '&amp;','&' -replace '&#39;',"'" -replace '&rsquo;',"'" -replace '&lsquo;',"'" -replace '&ldquo;','"' -replace '&rdquo;','"' -replace '&quot;','"' -replace '&#8377;','INR ' -replace '&#x20B9;','INR ' -replace '&ndash;','-' -replace '&mdash;','-' -replace '&lt;','<' -replace '&gt;','>' -replace '&hellip;','...' -replace ([char]0x20B9),'INR '
  $lines = $h -split "`n" | ForEach-Object { ($_ -replace '[ \t]+',' ').Trim() } | Where-Object { $_ -ne '' }

  # Drop noise lines
  $states = 'Andaman and Nicobar|Andhra Pradesh|Arunachal Pradesh|Assam|Bihar|Chandigarh|Chhattisgarh|Dadra and Nagar Haveli|Daman and Diu|Delhi|Goa|Gujarat|Haryana|Himachal Pradesh|Jammu and Kashmir|Jharkhand|Karnataka|Kerala|Ladakh|Lakshadweep|Madhya Pradesh|Maharashtra|Manipur|Meghalaya|Mizoram|Nagaland|Odisha|Puducherry|Punjab|Rajasthan|Sikkim|Tamil Nadu|Telangana|Tripura|Uttar Pradesh|Uttarakhand|West Bengal|Puduchery|Pondicherry'
  $kept = New-Object System.Collections.Generic.List[string]
  $prev = $null
  foreach ($ln in $lines) {
    if ($ln -eq $prev) { continue }
    if ($ln -match "^\s*-?\s*($states)\s*$") { continue }
    if ($ln -match '^\s*-\s*$') { continue }
    if ($ln -match '^\s*Last Updated on\s*:?\s*$') { continue }
    if ($ln -match '^\s*(Expert|Consultation|Get Started Now|Get Started Today|Get Instant Quote|Talk to.*Expert|Book (a )?Consultation|Call Us|Enquire Now|Read More|Know More|Search Now|Apply Now|Trusted by|Happy and satisfied customers\.?)\s*$') { continue }
    if ($ln -match '^\s*(Overview|Benefits|Benifits|Documents|Document|Required Document|Process|Procedure|Compliance|Timeline|FAQ|FAQ''s|FAQs|Why Choose Us|Eligibility|Eligibility & Benifits|Eligibility & Benefits)\s*$' -and $kept.Count -lt 6) { continue }
    $kept.Add($ln); $prev = $ln
  }
  $text = ($kept -join "`n")

  $mk = [regex]::Match($text, '(?im)^\s*(Overview of |Overview\s*$|What is |What Is |Introduction to |About the )')
  if ($mk.Success -and $mk.Index -lt 9000) { $text = $text.Substring($mk.Index) }

  $cutMarkers = @('Frequently Asked Questions','FAQ''s','FAQs on','FAQ on','Related Services','Related Blogs','Related Articles','What Our Clients Say','Client Testimonials','Why Kanakkupillai','More Questions? Seek Help','Recent Blogs','Our Blogs','People also ask','Watch Video','Our Presence','Kanakkupillai Reviews')
  $minCut = $text.Length
  foreach ($cm in $cutMarkers) {
    $idx = $text.IndexOf($cm, [System.StringComparison]::OrdinalIgnoreCase)
    if ($idx -gt 500 -and $idx -lt $minCut) { $minCut = $idx }
  }
  if ($minCut -lt $text.Length) { $text = $text.Substring(0, $minCut) }

  if ($text.Length -gt 15000) { $text = $text.Substring(0,15000) }
  $text | Out-File -FilePath $txtPath -Encoding utf8
  $done++
}
"Extracted: $done  Skipped: $skip"
