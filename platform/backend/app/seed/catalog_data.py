"""Curated starting catalog: the subset of the 228 researched services the firm
offers first. Descriptions, eligibility and timelines are pulled from
kanakkupillai-services-master.csv at import time (matched by `source_slug`);
everything the platform acts on (checklist, internal steps, fees, gates) is
curated here.

NOTE: fees are placeholders taken from market research, and the CSV text was
written for a different firm. Both must be reviewed in the firm's own voice
before go-live.
"""

TEAMS = [
    {"code": "GST", "name": "GST Team"},
    {"code": "TAX", "name": "Tax & Audit Team"},
    {"code": "CORP", "name": "Registrations & Compliance Team"},
]

CATEGORIES = [
    {"code": "gst", "name": "GST", "icon": "receipt"},
    {"code": "income-tax", "name": "Income Tax", "icon": "landmark"},
    {"code": "audit", "name": "Audit & Assurance", "icon": "shield-check"},
    {"code": "registration", "name": "Business Registration", "icon": "building"},
    {"code": "compliance", "name": "Corporate Compliance", "icon": "file-check"},
    {"code": "accounting", "name": "Accounting", "icon": "book-open"},
    {"code": "trademark", "name": "Trademark & IP", "icon": "badge"},
]

D = lambda name, desc=None, mandatory=True, multiple=False: {  # noqa: E731
    "name": name, "description": desc, "mandatory": mandatory, "cardinality": "multiple" if multiple else "single"}

SERVICES = [
    {
        "code": "GST-REG", "source_slug": "online-gst-registration", "name": "GST Registration", "category": "gst",
        "team": "GST", "icon": "receipt",
        "summary": "Register your business under GST and get your GSTIN, with an expert handling the application end to end.",
        "turnaround_days": 7, "base_fee": "1499", "payment_stage": "advance",
        "documents": [
            D("PAN card", "PAN of the business, or of the proprietor for a proprietorship"),
            D("Aadhaar of proprietor / partners / directors"),
            D("Photograph of proprietor / partners / directors", multiple=True),
            D("Proof of place of business", "Electricity bill, property tax receipt or rent agreement"),
            D("Bank proof", "Cancelled cheque or first page of bank statement"),
            D("Incorporation certificate / partnership deed", "Not needed for a proprietorship", mandatory=False),
        ],
        "steps": [("Verify documents", 1), ("Prepare GST REG-01", 1), ("File application and Aadhaar authentication", 1),
                  ("Respond to officer queries", 3), ("Obtain GSTIN certificate", 1)],
    },
    {
        "code": "GST-RET", "source_slug": "gst-return-filing", "name": "GST Return Filing", "category": "gst",
        "team": "GST", "icon": "file-spreadsheet", "needs_financial_year": True,
        "summary": "Monthly or quarterly GSTR-1 and GSTR-3B prepared from your books, reconciled and filed on time.",
        "turnaround_days": 4, "base_fee": "999", "payment_stage": "before_delivery", "requires_review": True,
        "documents": [
            D("Sales invoices / sales register", "For the return period", multiple=True),
            D("Purchase invoices / purchase register", "For the return period", multiple=True),
            D("Bank statement for the period", mandatory=False),
        ],
        "steps": [("Collect and check data", 1), ("Reconcile purchases with GSTR-2B", 1),
                  ("Prepare GSTR-1 and GSTR-3B", 1), ("Client confirmation", 1)],
    },
    {
        "code": "GST-LUT", "source_slug": "gst-lut", "name": "GST LUT Filing", "category": "gst", "team": "GST",
        "icon": "plane", "needs_financial_year": True,
        "summary": "File your Letter of Undertaking so you can export goods or services without paying IGST.",
        "turnaround_days": 3, "base_fee": "999", "payment_stage": "advance",
        "documents": [D("GST registration certificate"), D("PAN of the business"),
                      D("Authorised signatory's ID proof")],
        "steps": [("Prepare Form RFD-11", 1), ("File and obtain acknowledgement", 1)],
    },
    {
        "code": "GST-ANNUAL", "source_slug": "gst-annual-return-filing", "name": "GST Annual Return (GSTR-9 / 9C)",
        "category": "gst", "team": "GST", "icon": "calendar-check", "needs_financial_year": True,
        "summary": "Annual GST return and reconciliation statement, tied out to your audited books.",
        "turnaround_days": 15, "base_fee": None, "requires_estimate": True, "requires_review": True,
        "payment_stage": "advance",
        "documents": [D("Audited financial statements"), D("Monthly GSTR-1 and GSTR-3B summaries", multiple=True),
                      D("Purchase register for the year"), D("Sales register for the year")],
        "steps": [("Scope and estimate", 1), ("Reconcile books with returns", 5), ("Prepare GSTR-9 / 9C", 3),
                  ("Client confirmation", 2), ("File annual return", 1)],
    },
    {
        "code": "GST-NOTICE", "source_slug": "gst-notice-reply", "name": "GST Notice Reply", "category": "gst",
        "team": "GST", "icon": "mail-warning",
        "summary": "An expert reviews the notice, prepares a reply with supporting evidence and represents you.",
        "turnaround_days": 10, "base_fee": None, "requires_estimate": True, "requires_review": True,
        "payment_stage": "advance",
        "documents": [D("Copy of the notice"), D("Returns for the period in question", multiple=True),
                      D("Supporting documents", mandatory=False, multiple=True)],
        "steps": [("Assess the notice and scope", 1), ("Draft reply", 3), ("Client confirmation", 2),
                  ("File reply", 1)],
    },
    {
        "code": "ITR", "source_slug": "income-tax-return-filing", "name": "Income Tax Return Filing",
        "category": "income-tax", "team": "TAX", "icon": "landmark", "needs_financial_year": True,
        "summary": "Income tax return prepared and filed by a tax expert, for individuals and businesses.",
        "turnaround_days": 5, "base_fee": "1500", "payment_stage": "after_delivery",
        "delivery_requires_payment": False,
        "documents": [D("PAN card"), D("Aadhaar card"), D("Form 16", "If salaried", mandatory=False),
                      D("Annual Information Statement (AIS) / Form 26AS"),
                      D("Bank statements", "All accounts, for the financial year", multiple=True),
                      D("Investment and deduction proofs", mandatory=False, multiple=True)],
        "steps": [("Review documents", 1), ("Compute income and tax", 2), ("Client confirmation of computation", 1),
                  ("File return and e-verify", 1)],
    },
    {
        "code": "TDS-RET", "source_slug": "tds-return", "name": "TDS Return Filing", "category": "income-tax",
        "team": "TAX", "icon": "percent", "needs_financial_year": True,
        "summary": "Quarterly TDS returns (24Q / 26Q) prepared from your challans and deductee details.",
        "turnaround_days": 4, "base_fee": "1999", "payment_stage": "advance",
        "documents": [D("TAN details"), D("TDS challans for the quarter", multiple=True),
                      D("Deductee details (PAN, amount, date)")],
        "steps": [("Validate challans and deductee data", 1), ("Prepare return", 1), ("File and download Form 16A", 1)],
    },
    {
        "code": "TAX-AUDIT", "source_slug": "tax-audit", "name": "Tax Audit", "category": "audit", "team": "TAX",
        "icon": "shield-check", "needs_financial_year": True,
        "summary": "Tax audit under section 44AB with Form 3CA/3CB and 3CD, filed before the due date.",
        "turnaround_days": 30, "base_fee": None, "requires_estimate": True, "requires_review": True,
        "payment_stage": "before_delivery",
        "documents": [D("Financial statements", "Balance sheet, P&L and cash flow"),
                      D("Books of account, ledgers and trial balance", multiple=True),
                      D("Bank statements", multiple=True), D("GST returns for the year", multiple=True),
                      D("TDS returns and challans", multiple=True), D("Fixed asset register"),
                      D("Previous year's tax audit report and ITR", mandatory=False)],
        "steps": [("Engagement and scoping", 2), ("Verify books, turnover and deductions", 10),
                  ("Prepare Form 3CD", 5), ("Issue audit report (3CA / 3CB)", 2), ("File report on the portal", 1)],
    },
    {
        "code": "ACCT", "source_slug": "accounting", "name": "Accounting & Bookkeeping", "category": "accounting",
        "team": "TAX", "icon": "book-open",
        "summary": "Monthly bookkeeping, bank reconciliation and management reports, priced to your transaction volume.",
        "turnaround_days": 10, "base_fee": None, "requires_estimate": True, "payment_stage": "after_delivery",
        "delivery_requires_payment": False,
        "documents": [D("Bank statements for the period", multiple=True), D("Sales and purchase invoices", multiple=True),
                      D("Expense bills", mandatory=False, multiple=True)],
        "steps": [("Scope and estimate", 1), ("Record transactions", 5), ("Reconcile bank and ledgers", 2),
                  ("Prepare reports", 2)],
    },
    {
        "code": "PVT-REG", "source_slug": "private-limited-company-registration",
        "name": "Private Limited Company Registration", "category": "registration", "team": "CORP",
        "icon": "building", "summary": "Incorporate your private limited company, including DSC, name approval, PAN and TAN.",
        "turnaround_days": 12, "base_fee": "6999", "payment_stage": "advance",
        "documents": [D("PAN of all directors"), D("Aadhaar of all directors"),
                      D("Photographs of all directors", multiple=True),
                      D("Address proof of directors", "Bank statement or utility bill, under 2 months old", multiple=True),
                      D("Registered office address proof", "Utility bill under 2 months old"),
                      D("NOC from the property owner")],
        "steps": [("Obtain DSC for directors", 2), ("Reserve company name (SPICe+ Part A)", 2),
                  ("Draft MoA and AoA", 2), ("File SPICe+ Part B and linked forms", 2),
                  ("Obtain Certificate of Incorporation, PAN and TAN", 4)],
    },
    {
        "code": "LLP-REG", "source_slug": "limited-liability-partnership", "name": "LLP Registration",
        "category": "registration", "team": "CORP", "icon": "users",
        "summary": "Register a limited liability partnership with DSC, name approval and the LLP agreement.",
        "turnaround_days": 15, "base_fee": "5999", "payment_stage": "advance",
        "documents": [D("PAN of all partners"), D("Aadhaar of all partners"), D("Photographs of all partners", multiple=True),
                      D("Registered office address proof"), D("NOC from the property owner")],
        "steps": [("Obtain DSC for designated partners", 2), ("Reserve LLP name (RUN-LLP)", 3),
                  ("File FiLLiP incorporation form", 4), ("Draft and file LLP agreement (Form 3)", 6)],
    },
    {
        "code": "MSME", "source_slug": "msme-registration", "name": "Udyam (MSME) Registration",
        "category": "registration", "team": "CORP", "icon": "factory",
        "summary": "Get your Udyam registration certificate to access MSME benefits and schemes.",
        "turnaround_days": 2, "base_fee": "499", "payment_stage": "advance",
        "documents": [D("Aadhaar of proprietor / authorised signatory"), D("PAN of the business"),
                      D("Bank account details")],
        "steps": [("Verify details", 1), ("File Udyam registration", 1)],
    },
    {
        "code": "ROC-ANNUAL", "source_slug": "annual-compliance-of-a-private-limited-company",
        "name": "Annual Compliance – Private Limited Company", "category": "compliance", "team": "CORP",
        "icon": "file-check", "needs_financial_year": True,
        "summary": "AOC-4, MGT-7, director KYC and board compliances for the year, filed with the ROC.",
        "turnaround_days": 20, "base_fee": "12999", "payment_stage": "advance", "requires_review": True,
        "documents": [D("Audited financial statements"), D("Board's report"), D("Auditor's report"),
                      D("Shareholding pattern"), D("Minutes of board and general meetings", mandatory=False, multiple=True)],
        "steps": [("Collect financials and minutes", 3), ("Director KYC (DIR-3 KYC)", 2),
                  ("Prepare AOC-4 and MGT-7", 5), ("File with ROC", 2)],
    },
    {
        "code": "TM-REG", "source_slug": "trade-mark-registration", "name": "Trademark Registration",
        "category": "trademark", "team": "CORP", "icon": "badge",
        "summary": "Search, class selection and filing of your trademark application, with status tracking.",
        "turnaround_days": 5, "base_fee": "6499", "payment_stage": "advance",
        "documents": [D("Logo or wordmark", "Image file, or the exact word to protect"),
                      D("Applicant ID proof"), D("Udyam certificate", "For the reduced fee", mandatory=False),
                      D("Signed TM-48 authorisation")],
        "steps": [("Trademark search", 1), ("Class selection and application", 2), ("File TM-A", 1),
                  ("Share filing receipt", 1)],
    },
]
