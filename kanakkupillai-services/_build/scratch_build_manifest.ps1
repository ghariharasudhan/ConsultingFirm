# Builds manifest.csv + folder structure for Kanakkupillai service documentation
$root = 'C:\dev\ConsultingFirm\kanakkupillai-services'
New-Item -ItemType Directory -Force -Path $root | Out-Null

# Category | GroupFolder | Service Name | slug
$rows = @'
Startup|01-startup|Private Limited Company Registration|private-limited-company-registration
Startup|01-startup|LLP Registration Online|limited-liability-partnership
Startup|01-startup|One Person Company (OPC) Registration|one-person-company-registration
Startup|01-startup|Partnership Firm Registration|partnership-firm-registration
Startup|01-startup|Sole Proprietorship Registration|sole-proprietorship-registration
Startup|01-startup|Indian Subsidiary Company Registration|indian-subsidiary-registration
Startup|01-startup|Startup India Registration|startup-india-registration
Startup|01-startup|Section 8 Company Registration|section-8-company
Startup|01-startup|NGO Registration Online|ngo-registration
Startup|01-startup|Trust Registration|trust-registration
Startup|01-startup|Society Registration|society-registration
Startup|01-startup|UAE Business Registration|uae-business-registration
Startup|01-startup|Public Limited Company Registration|public-limited-company
Startup|01-startup|Producer Company Registration|producer-company
Startup|01-startup|Branch Office Registration (Foreign Company)|branch-office-registration
Startup|01-startup|Liaison Office Registration in India|liaison-office-registration-india
Startup|01-startup|Project Office Registration|project-office-registration
Startup|01-startup|Franchise Business Registration|franchise-business-registration
Registrations|02-registrations|Udyam / MSME Registration|msme-registration
Registrations|02-registrations|IEC (Import Export Code) Registration|iec-registration
Registrations|02-registrations|IEC Renewal Online|iec-renewal-online
Registrations|02-registrations|Professional Tax Registration|professional-tax-registration
Registrations|02-registrations|LEI Code Registration|lei-code-registration
Registrations|02-registrations|ICEGATE Registration|icegate-registration
Registrations|02-registrations|APEDA Registration Online|apeda-registration-online
Registrations|02-registrations|RCMC Registration|rcmc-registration
Registrations|02-registrations|NSIC Registration|nsic-registration
Registrations|02-registrations|GeM (Government e-Marketplace) Registration|gem-registration-online
Registrations|02-registrations|Spices Board Registration|spice-board-registration
Registrations|02-registrations|Barcode Registration|barcode-registration
Registrations|02-registrations|Digital Signature Certificate (DSC)|digital-signature-certificate
Registrations|02-registrations|Digital Signature - DGFT Version|dgft-digital-signature
Registrations|02-registrations|DSC Renewal|dsc-renewal
Registrations|02-registrations|FSSAI Registration|fssai
Registrations|02-registrations|FSSAI Basic / State License|fssai-state-license
Registrations|02-registrations|FSSAI Central License|central-fssai-license
Registrations|02-registrations|FSSAI License Renewal|fssai-license-renewal
Registrations|02-registrations|ISO Certification / Registration Online|iso-certification
Registrations|02-registrations|Shop & Establishment License|shop-establishment-license
Registrations|02-registrations|Trade License|trade-license
Registrations|02-registrations|Drug License Registration|drug-license-registration
Registrations|02-registrations|Cosmetic License Registration|cosmetic-license-registration
Registrations|02-registrations|Fire License Registration|fire-license-registration
Registrations|02-registrations|FCRA Registration|fcra-registration
Registrations|02-registrations|80G and 12A Registration|80g-and-12a-registration
Registrations|02-registrations|12AA Registration|12aa-registration
Registrations|02-registrations|Section 12A Registration|section-12a-registration
Registrations|02-registrations|Section 80G Registration|section-80g-registration
Registrations|02-registrations|Darpan (NGO Darpan) Registration|darpan-registration
Registrations|02-registrations|LMPC / Legal Metrology Packaged Commodities Certificate|legal-metrology-packaged-commodities-certificate
Registrations|02-registrations|ESIC Registration|esic-registration
GST|03-gst|GST Registration Online|online-gst-registration
GST|03-gst|GST Advisory Services|gst-advisory-services
GST|03-gst|GST Notice Reply|gst-notice-reply
GST|03-gst|GST Revocation Online|gst-revocation-online
GST|03-gst|GST Registration for Foreigners|gst-registration-for-foreigners
GST|03-gst|GST Registration Amendment|gst-registration-amendment
GST|03-gst|Virtual Office Setup for GST Registration|virtual-office
GST|03-gst|GST Registration Cancellation|gst-registration-cancel
GST|03-gst|GST Return Filing Online|gst-return-filing
GST|03-gst|GST LUT Filing|gst-lut
GST|03-gst|LUT Renewal|lut-renewal
GST|03-gst|GST Invoicing and Filing Software|gst-software
GST|03-gst|GSTR-10 Return Filing|gstr-10-return-filing
GST|03-gst|GST Annual Return Filing|gst-annual-return-filing
GST|03-gst|GST Nil Return Filing|gst-nil-return-filing
GST|03-gst|GST Audit|gst-audit
MCA|04-mca-accounting-advisory-closure|Secretarial Audit|secretarial-audit
MCA|04-mca-accounting-advisory-closure|Due Diligence|due-diligence
MCA|04-mca-accounting-advisory-closure|Business Plan Preparation|business-plan
MCA|04-mca-accounting-advisory-closure|Virtual CFO Services|virtual-cfo-services
MCA|04-mca-accounting-advisory-closure|Accounting / Book Keeping|accounting
MCA|04-mca-accounting-advisory-closure|Accounts Payable Service|accounts-payable-service
MCA|04-mca-accounting-advisory-closure|Accounts Receivable Services|accounts-receivable-services
MCA|04-mca-accounting-advisory-closure|Tax Audit|tax-audit
MCA|04-mca-accounting-advisory-closure|Payroll Services / Management|payroll-management
MCA|04-mca-accounting-advisory-closure|Forensic Audit|forensic-audit
MCA|04-mca-accounting-advisory-closure|Financial Report Preparation|financial-report-preparation
MCA|04-mca-accounting-advisory-closure|Legal Advisory Services|legal-advisory-services
MCA|04-mca-accounting-advisory-closure|Business Advisory & Corporate Consulting Services|professional-advisory-services
MCA|04-mca-accounting-advisory-closure|Power of Attorney (POA) Drafting Online|power-of-attorney-poa-drafting-online
MCA|04-mca-accounting-advisory-closure|Legal Notice Drafting|legal-notice-drafting
MCA|04-mca-accounting-advisory-closure|Closure of Private Limited Company|closure-of-private-limited-company
MCA|04-mca-accounting-advisory-closure|Closure of LLP|closure-of-limited-liability-partnership-llp
MCA|04-mca-accounting-advisory-closure|Closure of One Person Company|closure-of-one-person-company
MCA|04-mca-accounting-advisory-closure|Dormant Company Registration|dormant-company-registration
MCA|04-mca-accounting-advisory-closure|Liquidation of a Company|liquidation-of-a-company
MCA|04-mca-accounting-advisory-closure|Voluntary Liquidation of a Company|voluntary-liquidation-of-a-company
MCA|04-mca-accounting-advisory-closure|Compulsory Liquidation of a Company|compulsory-liquidation-of-company
MCA|04-mca-accounting-advisory-closure|Revival of Struck Off Company|revival-of-struck-off-company
MCA|04-mca-accounting-advisory-closure|Strike Off of a Company|strike-off-of-a-company
Compliance|05-compliance|Annual Compliance for Private Limited Company|annual-compliance-of-a-private-limited-company
Compliance|05-compliance|Annual Filing for LLP|annual-filing-for-llp
Compliance|05-compliance|Section 8 Company Compliance|section-8-company-compliance
Compliance|05-compliance|Annual Compliance for One Person Company|annual-compliance-for-one-person-company
Compliance|05-compliance|DIR-3 KYC Filing Online|dir-3-kyc-filing-online
Compliance|05-compliance|Share Transfer|share-transfer
Compliance|05-compliance|ADT-1 Filing|adt-1-filing
Compliance|05-compliance|Partnership Firm Compliance|partnership-firm-compliance
Compliance|05-compliance|DPT-3 Filing Online|dpt-3-filing-online
Compliance|05-compliance|Sole Proprietorship Compliance|sole-proprietorship-compliance
Compliance|05-compliance|LLP Form 11 Filing|llp-form-11-filing
Compliance|05-compliance|DIN Reactivation Online|din-reactivation-online
Compliance|05-compliance|FSSAI Annual Return Filing|fssai-annual-return
Compliance|05-compliance|Dematerialisation of Shares|dematerialisation-of-shares
Compliance|05-compliance|Form MGT-7 Filing|form-mgt-7-filing
Compliance|05-compliance|Form AOC-4 Filing|form-aoc-4-filing
Compliance|05-compliance|LLP Form 8 Filing|llp-form-8-filing
Compliance|05-compliance|ROC Annual Filing|roc-annual-filing
Compliance|05-compliance|Add a New Partner in LLP|add-a-new-partner-in-llp
Compliance|05-compliance|Removal of Partner from LLP|removal-of-partner-from-llp
Compliance|05-compliance|Event-Based Compliance for Companies|event-based-compliances-in-a-company
Compliance|05-compliance|Change in Object Clause|change-in-object-clause
Compliance|05-compliance|Appointment and Resignation of Director|appointment-and-resignation-of-directors
Compliance|05-compliance|Change in Name Clause|change-in-name-clause
Compliance|05-compliance|Removal of Director|remove-directors
Compliance|05-compliance|Change in Share Capital|change-in-share-capital
Compliance|05-compliance|Change in Registered Office Address|change-of-registered-office
Compliance|05-compliance|Company Name Change|company-name-change
Compliance|05-compliance|MOA Amendment|moa-amendment
Compliance|05-compliance|AOA Amendment|aoa-amendment
Compliance|05-compliance|Increase Authorized Capital|increase-authorized-capital
Compliance|05-compliance|Amendment of LLP Agreement|amendment-of-llp-agreement
Compliance|05-compliance|Conversion of Sole Proprietorship to Pvt Ltd|sole-proprietorship-to-private-limited-company
Compliance|05-compliance|Conversion of Pvt Ltd to Public Ltd|conversion-of-private-limited-to-public-limited
Compliance|05-compliance|Conversion of LLP to Pvt Ltd|conversion-of-llp-to-private-company
Compliance|05-compliance|Conversion of OPC into Private Company|conversion-of-opc-into-private-company
Compliance|05-compliance|Conversion of Partnership Firm to LLP Online|conversion-of-partnership-firm-to-llp
Compliance|05-compliance|Private Limited Company to One Person Company|private-limited-company-to-one-person-company
Trademark|06-trademark-ipr|Trademark Registration Online|trade-mark-registration
Trademark|06-trademark-ipr|Trademark Renewal|trademark-renewal
Trademark|06-trademark-ipr|Trademark Objection|trademark-objection
Trademark|06-trademark-ipr|Trademark Rectification|trademark-rectification
Trademark|06-trademark-ipr|Trademark Assignment|trademark-assignment
Trademark|06-trademark-ipr|International Trademark Registration|international-trade-mark-registration
Trademark|06-trademark-ipr|Intellectual Property Dispute|intellectual-property-dispute
Trademark|06-trademark-ipr|Trademark Opposition|trademark-opposition
Trademark|06-trademark-ipr|Expedited Trademark Registration|expedited-trademark-registration
Trademark|06-trademark-ipr|Trademark Transfer|trademark-transfer
Trademark|06-trademark-ipr|Logo Designing|logo-designing
Trademark|06-trademark-ipr|Wordmark Registration|wordmark-registration
Trademark|06-trademark-ipr|Trademark Hearing|trademark-hearing
Trademark|06-trademark-ipr|Multiclass Trademark Registration|multiclass-trademark-registration
Trademark|06-trademark-ipr|Trademark Infringement Notice|trademark-infringement-notice
Trademark|06-trademark-ipr|Trademark Restoration|trademark-restoration
Trademark|06-trademark-ipr|Trademark Licensing|trademark-licensing
Trademark|06-trademark-ipr|Patent Registration Online|patent-registration
Trademark|06-trademark-ipr|Provisional Patent|provisional-patent
Trademark|06-trademark-ipr|Patent Search|patent-search
Trademark|06-trademark-ipr|Patent Proofreading|patent-proofreading
Trademark|06-trademark-ipr|Patent Opposition|patent-opposition
Trademark|06-trademark-ipr|Patent Renewal|patent-renewal
Trademark|06-trademark-ipr|Patent Revocation|patent-revocation
Trademark|06-trademark-ipr|Patent Licensing|patent-licensing
Trademark|06-trademark-ipr|Patent Monitoring|patent-monitoring
Trademark|06-trademark-ipr|Patent Infringement|patent-infringement
Trademark|06-trademark-ipr|Patent Docketing|patent-docketing
Trademark|06-trademark-ipr|Patent Drawing|patent-drawing
Trademark|06-trademark-ipr|Patent Due Diligence|patent-due-diligence
Trademark|06-trademark-ipr|Copyright Registration|copyright-registration
Trademark|06-trademark-ipr|Copyright Objection|copyright-objection
Trademark|06-trademark-ipr|Copyright Assignment|copyright-assignment
Trademark|06-trademark-ipr|Copyright Licensing|copyright-licensing
Trademark|06-trademark-ipr|Music Copyright|music-copyright
Trademark|06-trademark-ipr|Design Registration|design-registration
Trademark|06-trademark-ipr|Design Objection|design-objection
Trademark|06-trademark-ipr|Design Registration Renewal and Restoration|design-registration-renewal-and-restoration
Trademark|06-trademark-ipr|Registration of Geographical Indication|registration-of-geographical-indication
Income Tax|07-income-tax|Income Tax Return Filing Online|income-tax-return-filing
Income Tax|07-income-tax|TDS Return Filing|tds-return
Income Tax|07-income-tax|PF Return Filing|pf-return-filing
Income Tax|07-income-tax|ESI Return Filing|esi-return-filing
Income Tax|07-income-tax|PT Return Filing|pt-return-filing
Income Tax|07-income-tax|Income Tax Notice Reply|income-tax-notice-reply
Income Tax|07-income-tax|TAN Registration Online|tan-registration-online
Income Tax|07-income-tax|Business Tax Filing|business-tax-filing
Income Tax|07-income-tax|ITR-1 Form Filing|itr-1-form-filing
Income Tax|07-income-tax|ITR-2 Form Filing|itr-2-form-filing
Income Tax|07-income-tax|ITR-3 Form Filing|itr-3-form-filing
Income Tax|07-income-tax|ITR-4 Form Filing|itr-4-form-filing
Income Tax|07-income-tax|ITR-5 Form Filing|itr-5-form-filing
Income Tax|07-income-tax|ITR-6 Form Filing|itr-6-form-filing
Income Tax|07-income-tax|ITR-7 Form Filing|itr-7-form-filing
Income Tax|07-income-tax|15CA and 15CB Filing|15ca-and-15cb-filing
Regulatory|08-regulatory-rbi-irda|NBFC Registration|nbfc-registration
Regulatory|08-regulatory-rbi-irda|Takeover of NBFC|takeover-of-nbfc
Regulatory|08-regulatory-rbi-irda|NBFC Annual Compliance|nbfc-compliance
Regulatory|08-regulatory-rbi-irda|NBFC Account Aggregator License|nbfc-account-aggregator-license
Regulatory|08-regulatory-rbi-irda|Funding in NBFC|funding-in-nbfc
Regulatory|08-regulatory-rbi-irda|FFMC License|apply-ffmc-license-online
Regulatory|08-regulatory-rbi-irda|Microfinance Company Registration|micro-finance-company-registration
Regulatory|08-regulatory-rbi-irda|Housing Finance Company Registration|housing-finance-company-registration
Regulatory|08-regulatory-rbi-irda|Prepaid Wallet License|prepaid-wallet-license
Regulatory|08-regulatory-rbi-irda|Peer to Peer (P2P) Lending License|peer-to-peer-lending-license
Regulatory|08-regulatory-rbi-irda|Payment Bank License|payment-bank-license
Regulatory|08-regulatory-rbi-irda|Payment Gateway License|payment-gateway-license
Regulatory|08-regulatory-rbi-irda|Mobile Wallet License|mobile-wallet-license
Regulatory|08-regulatory-rbi-irda|FDI Filing with RBI|fdi-filing-with-rbi
Regulatory|08-regulatory-rbi-irda|FLA Return Filing|fla-return-filing
Regulatory|08-regulatory-rbi-irda|Insurance Company License|insurance-company-license
Regulatory|08-regulatory-rbi-irda|Insurance Web Aggregator License|insurance-web-aggregator-license
Regulatory|08-regulatory-rbi-irda|Insurance Broker License|insurance-broker-license
Regulatory|08-regulatory-rbi-irda|Insurance Surveyors and Loss Assessors Registration|insurance-surveyors-and-loss-assessors-registration
Regulatory|08-regulatory-rbi-irda|Insurance Marketing Firm Registration|insurance-marketing-firm-registration
Regulatory|08-regulatory-rbi-irda|Insurance Self Network Platform (ISNP)|insurance-self-network-platform-isnp
Legal Drafting|09-legal-drafting|Founders Agreement|founders-agreement
Legal Drafting|09-legal-drafting|Shareholders Agreement|shareholders-agreement
Legal Drafting|09-legal-drafting|Share Purchase Agreement|share-purchase-agreement
Legal Drafting|09-legal-drafting|Non-Disclosure Agreement (NDA)|non-disclosure-agreement
Legal Drafting|09-legal-drafting|Service Level Agreement (SLA)|service-level-agreement
Legal Drafting|09-legal-drafting|Franchise Agreement|franchise-agreement
Legal Drafting|09-legal-drafting|Vendor Agreement Drafting|vendor-agreement-drafting
Legal Drafting|09-legal-drafting|Consultancy Agreement Drafting|consultancy-agreement-drafting
Legal Drafting|09-legal-drafting|Loan Agreement Format|loan-agreement-format
Legal Drafting|09-legal-drafting|Investment Agreement Format|investment-agreement-format
Legal Drafting|09-legal-drafting|Memorandum of Understanding (MOU)|memorandum-of-understanding
Legal Drafting|09-legal-drafting|Employment Agreement Format|employment-agreement-format
Legal Drafting|09-legal-drafting|Employment Offer Letter|employment-offer-letter
Legal Drafting|09-legal-drafting|Resignation Letter|resignation-letter
Legal Drafting|09-legal-drafting|Rental Agreement Format|rental-agreement-format
Legal Drafting|09-legal-drafting|Gift Deed Registration|gift-deed-registration
Legal Drafting|09-legal-drafting|Brand Name Registration|brand-name-registration
Tools|10-tools|Company Name Search|company-search
Tools|10-tools|Trademark Name Search|trademark-search
Tools|10-tools|Trademark Class Search|trademark-class-search
Tools|10-tools|GST Calculator|free-gst-calculator
Tools|10-tools|HRA Calculator|hra-calculator
Tools|10-tools|HSN Code Finder|hsn-calculator
'@ -split "`n" | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne '' }

$manifest = foreach ($r in $rows) {
  $p = $r -split '\|'
  [pscustomobject]@{
    Category = $p[0]
    GroupFolder = $p[1]
    Service = $p[2]
    Slug = $p[3]
    URL = "https://www.kanakkupillai.com/$($p[3])"
  }
}

$manifest | Export-Csv -Path "$root\_manifest.csv" -NoTypeInformation -Encoding utf8
foreach ($g in ($manifest.GroupFolder | Sort-Object -Unique)) {
  New-Item -ItemType Directory -Force -Path "$root\$g" | Out-Null
}
"Manifest rows: $($manifest.Count)"
"Groups: $(($manifest.GroupFolder | Sort-Object -Unique) -join ', ')"
$manifest | Group-Object Category | ForEach-Object { "  {0}: {1}" -f $_.Name, $_.Count }
