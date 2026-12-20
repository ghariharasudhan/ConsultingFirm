# Kanakkupillai — Full Services Documentation

Every service offered on **https://www.kanakkupillai.com**, documented from the site's own pages and captured on **2026-09-09**.

**228 services** across **10 service groups.** Each service has three files in its group folder:

| File | What it is |
|---|---|
| `<slug>.source.html` | the raw HTML exactly as served by kanakkupillai.com |
| `<slug>.content.txt` | cleaned, readable text extracted from that HTML (intermediate) |
| `<slug>.md` | the structured write-up (What is it? / Eligibility / Documents / Process / Other details) |

## Folder layout

```
kanakkupillai-services/
├── README.md                          ← this file
├── kanakkupillai-services-master.md    ← single-file catalogue of all 228 services (read this first)
├── kanakkupillai-services-master.csv   ← one row per service: Category, Service, What is it, Documents, Process, Timeline, Fees, Eligibility, Other Details
├── _manifest.csv                      ← Category | GroupFolder | Service | Slug | URL
├── _download_log.csv                  ← HTTP status + byte size of every page capture (all 228 = HTTP 200)
├── _data/                             ← intermediate structured JSON, one file per group (source for the generator)
│
├── 01-startup/                        (18) entity formation — Pvt Ltd, LLP, OPC, Partnership, Proprietorship,
│                                           Section 8, Trust, Society, Indian Subsidiary, Public Ltd, Producer Co,
│                                           Branch / Liaison / Project Office, Startup India, UAE, Franchise
├── 02-registrations/                  (33) statutory & licence registrations — Udyam/MSME, IEC (+renewal), DSC
│                                           (+DGFT +renewal), FSSAI (basic/state/central + renewal), ISO, Shop &
│                                           Establishment, Trade / Drug / Cosmetic / Fire licences, 12A/80G/12AA,
│                                           FCRA, Darpan, LEI, ICEGATE, APEDA, RCMC, NSIC, GeM, Spices Board,
│                                           Barcode, LMPC, Professional Tax, ESIC
├── 03-gst/                            (16) GST registration (+for foreigners, amendment, cancellation, revocation),
│                                           virtual office, return filing (regular / nil / annual / GSTR-10), LUT
│                                           (+renewal), GST software, GST audit, GST advisory, GST notice reply
├── 04-mca-accounting-advisory-closure/(24) secretarial & tax audit, due diligence, business plan, virtual CFO,
│                                           accounting, AP/AR, payroll, forensic audit, financial reports, legal
│                                           advisory, business advisory, POA & legal-notice drafting; company/LLP/OPC
│                                           closure (strike-off), dormant status, liquidation (voluntary/compulsory),
│                                           strike-off, revival of struck-off company
├── 05-compliance/                     (38) annual compliance (Pvt Ltd / LLP / OPC / Section 8 / partnership /
│                                           proprietorship), ROC filings (AOC-4, MGT-7/7A, ADT-1, DIR-3 KYC, DPT-3,
│                                           LLP Form 8/11, FSSAI annual return), DIN reactivation, share transfer,
│                                           dematerialisation; event-based filings (director/partner/capital/office/
│                                           name/object changes, MOA/AOA amendment, increase authorised capital,
│                                           LLP agreement amendment); 6 entity conversions
├── 06-trademark-ipr/                  (39) trademark (registration, wordmark, multiclass, expedited, renewal,
│                                           restoration, objection, opposition, hearing, rectification, assignment,
│                                           transfer, licensing, international/Madrid, infringement notice), logo
│                                           design, IP disputes; patent (registration, provisional, search,
│                                           proofreading, opposition, renewal, revocation, licensing, monitoring,
│                                           infringement, docketing, drawing, due diligence); copyright (registration,
│                                           objection, assignment, licensing, music); design (registration, objection,
│                                           renewal/restoration); Geographical Indication
├── 07-income-tax/                     (16) ITR filing (general + ITR-1 to ITR-7), TDS / PF / ESI / PT return filing,
│                                           TAN registration, income-tax notice reply, business tax filing, 15CA/15CB
├── 08-regulatory-rbi-irda/            (21) RBI: NBFC registration / takeover / annual compliance / funding, NBFC
│                                           Account Aggregator, FFMC, microfinance, housing finance, prepaid wallet,
│                                           P2P lending, payment bank, payment gateway (PA), mobile wallet, FDI
│                                           filing, FLA return. IRDAI: insurance company / web aggregator / broker
│                                           licences, surveyors & loss assessors, insurance marketing firm, ISNP
├── 09-legal-drafting/                 (17) founders / shareholders / share purchase / investment agreements, NDA,
│                                           SLA, franchise, vendor, consultancy, loan agreements, MOU, employment
│                                           agreement / offer letter / resignation letter, rental agreement, gift
│                                           deed registration, brand name registration
└── 10-tools/                          (6)  free utilities — company name search, trademark name search, trademark
                                            class search, GST calculator, HRA calculator, HSN code finder
```

## Per-service write-up format (`<slug>.md`)

1. **Header table** — Service Category, Service, Provider, Source URL, Typical Timeline, Indicative Fees
2. **What is it?** — definition / overview, with the governing law/regulator where relevant
3. **Who needs it / Eligibility** — where the page specifies it
4. **Documents Required** — the full list as stated on the page
5. **Process / Steps** — the step-by-step procedure
6. **Other Details** — regulator, benefits, penalties, compliance notes, statutory references, alternatives

## Notes & caveats

- Content is sourced from Kanakkupillai's own marketing/service pages, supplemented with standard statutory context (Act, form numbers, thresholds) for accuracy. Details, thresholds and government fees change — always confirm against the live page (URL in each file) and the relevant authority (MCA, GST/CBIC, CBDT, IP India, RBI, IRDAI, NHB, FSSAI, DGFT).
- **"Indicative Fees"** are Kanakkupillai's own **service charges / package prices** as displayed on the page; they exclude government fees, GST and stamp duty unless stated. Many pages show a range or "starting at" price.
- All 228 pages were captured successfully (HTTP 200 — see `_download_log.csv`).
- Kanakkupillai also publishes hundreds of city/state landing pages (e.g. "company registration in <city>"). Those are the **same services** localised for SEO and are **not** documented separately here.
- A handful of services appear in more than one place on the site (e.g. Brand Name Registration ≈ Wordmark/Trademark Registration; Trademark Transfer ≈ Trademark Assignment); each is documented under the group where the site lists it.
