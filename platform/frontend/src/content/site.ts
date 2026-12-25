import type { StaticImageData } from "next/image";
import northwindFoods from "./clients/northwind-foods.svg";
import bluepeakTextiles from "./clients/bluepeak-textiles.svg";
import kaveriLogistics from "./clients/kaveri-logistics.svg";
import lumenHealth from "./clients/lumen-health.svg";
import orbitSoftware from "./clients/orbit-software.svg";
import saffronExports from "./clients/saffron-exports.svg";
import greenleafTrust from "./clients/greenleaf-trust.svg";
import meridianRealty from "./clients/meridian-realty.svg";

/**
 * Website copy that isn't in the service catalog.
 *
 * PLACEHOLDER CONTENT: the people, clients, figures, address and phone
 * numbers below are samples so the layout can be reviewed. Replace every item
 * with the firm's real details (and get clients' permission before showing
 * their names) before the site goes live.
 */

export const SITE = {
  tagline: "Chartered accountants & company secretaries",
  heroTitle: "Tax, audit and compliance",
  heroTitleEnd: "done right, on time.",
  heroText:
    "From registering your business to annual audits, our qualified team handles the paperwork, deadlines and filings so you can run your business. Track every step online.",
  email: "hello@brrconsultancy.example",
  phones: ["+91 98410 73233", "+91 98410 33386"],
  whatsapp: "+91 90000 00000",
  address: ["513D, Phase II, 5th Floor, Spencer Plaza Office Complex", "769 Anna Salai, Mount Road, Chennai 600002"],
  hours: "Mon–Sat, 9:30 am – 6:30 pm",
};

export const STATS = [
  { value: "15+", label: "Years in practice" },
  { value: "2,400+", label: "Businesses served" },
  { value: "38,000+", label: "Filings completed" },
  { value: "98%", label: "Filed before the due date" },
];

export const STEPS = [
  { title: "Choose a service", text: "Browse our services, see what's included, the documents needed and the fee upfront." },
  { title: "Share documents securely", text: "Upload through your private client portal — no email attachments, everything versioned." },
  { title: "We do the work", text: "A named expert prepares, a senior reviews, and you can see progress at every step." },
  { title: "Receive your deliverables", text: "Certificates, acknowledgements and reports land in your portal, ready to download." },
];

export const WHY = [
  { icon: "user-check", title: "A named expert, not a call centre", text: "Every request is owned by a qualified professional who knows your file." },
  { icon: "shield", title: "Two-level review", text: "Work on audits and returns is checked by a senior before it reaches you." },
  { icon: "lock", title: "Secure document vault", text: "Encrypted storage, access logging and no documents passed around by email." },
  { icon: "receipt", title: "Fees you know upfront", text: "Fixed fees where possible; for larger work, an estimate you approve first." },
  { icon: "activity", title: "Track everything online", text: "Status, questions, invoices and deliverables in one place, any time." },
  { icon: "bell", title: "We remember the deadlines", text: "Recurring filings are scheduled and you're reminded well before they fall due." },
];

/** In order of seniority: the first is the head of the firm. The last four are sample people. */
export const LEADERS: { name: string; role: string; creds?: string; bio: string }[] = [
  { name: "V. Rajalakshmi", role: "Principal", creds: "Chartered Accountant", bio: "Heads the firm. GST audit, internal audit, statutory audit, tax audit and indirect tax advisory." },
  { name: "Rengaraj", role: "Leadership team", bio: "Works with clients on audit, tax and compliance, staying involved from the first discussion to the final delivery." },
  { name: "R. Srinivasan", role: "Partner – Audit & Assurance", creds: "FCA, DISA", bio: "Leads the audit and assurance practice; 25 years across manufacturing and family businesses." },
  { name: "Meera Krishnan", role: "Partner – Direct Tax", creds: "FCA, LLB", bio: "Advises on income tax, tax audits and litigation; former tax consultant with a Big Four firm." },
  { name: "Arvind Natarajan", role: "Partner – GST & Indirect Tax", creds: "ACA, ACMA", bio: "Heads GST registrations, returns, audits and departmental representation." },
  { name: "Sangeetha Raman", role: "Head – Corporate Compliance", creds: "FCS", bio: "Company secretary handling incorporations, ROC filings and board compliance." },
];

export const INDUSTRIES = [
  "Manufacturing", "Retail & e-commerce", "IT & SaaS", "Healthcare", "Real estate", "Startups", "Exporters", "NGOs & trusts",
];

/** Sample clients with stand-in logos. For a real one: save its logo (SVG or PNG) in ./clients, import it above, add a line here. */
export const CLIENTS: { name: string; logo: StaticImageData }[] = [
  { name: "Northwind Foods", logo: northwindFoods },
  { name: "Bluepeak Textiles", logo: bluepeakTextiles },
  { name: "Kaveri Logistics", logo: kaveriLogistics },
  { name: "Lumen Health", logo: lumenHealth },
  { name: "Orbit Software", logo: orbitSoftware },
  { name: "Saffron Exports", logo: saffronExports },
  { name: "Greenleaf Trust", logo: greenleafTrust },
  { name: "Meridian Realty", logo: meridianRealty },
];

export const FAQ = [
  { q: "How do I start?", a: "Pick a service and send us an enquiry, or call us. We set up your secure client login, and from there you submit the request and documents online. An expert is assigned within one working day." },
  { q: "Are your fees fixed?", a: "Most registrations and filings have a fixed fee shown on the service page. Audits, notices and advisory work are scoped first — you receive an estimate and work starts only after you approve it." },
  { q: "How are my documents kept safe?", a: "Documents are uploaded to your private portal, stored encrypted and only visible to the team working on your request. Every access is logged." },
  { q: "Can you take over filings from my current consultant?", a: "Yes. Share your previous returns and login details for the relevant portals and we'll reconcile and continue from the next due date." },
  { q: "Do you work with businesses outside Chennai?", a: "Yes. Everything — documents, questions, approvals and payment — happens online, so we work with clients across India." },
];
