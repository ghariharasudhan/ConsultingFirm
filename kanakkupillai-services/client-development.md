Build a modern responsive web application prototype for an **Audit, Tax, Accounting and Compliance Services Platform**.

This is the **Client Portal after login**.

For now, implement the **Services page only**, along with the application shell/navigation. Do not build the complete service-request workflow yet.

## Business Context

The platform is used by customers to request professional services from an audit/accounting firm.

The overall future journey will be:

**Select Service → Create Service Request → Upload Documents → Submit → Audit Team Processing → Queries/Clarifications → Payment → Delivery**

The current prototype should focus on the first step:

**Finding and selecting a service.**

---

## Application Layout

Create a professional enterprise web application.

### Top Header

Include:

* Company/product logo placeholder on the left
* Page/application name
* Notification icon
* Help icon
* Logged-in customer name
* Profile/avatar menu

Use sample logged-in customer:

**ABC Enterprises**

### Left Navigation

Include:

* Dashboard
* Services
* My Requests
* Queries
* Payments
* Documents
* Profile

Highlight **Services** as the currently selected menu.

Keep the navigation clean and compact.

---

# Services Page

Page title:

**Services**

Subtitle:

**Select a service to get started. Our team will guide you through the required documents and next steps.**

Provide a prominent search box:

**Search services...**

Provide category filters.

Example categories:

* All Services
* GST
* Income Tax
* Accounting
* Audit & Assurance
* Registration
* Corporate Compliance

The categories should be easy to extend later.

---

# Service Cards

Display services as clean cards in a responsive grid.

Each card should contain:

* Simple professional icon
* Service name
* Service category
* Short description
* Expected turnaround time, where appropriate
* **Request Service** button

Use realistic sample data such as:

### GST Registration

Category: GST

Description:
Register your business under GST and obtain your GSTIN with assistance from our tax professionals.

Turnaround:
3–7 working days

Button:
**Request Service**

---

### GST Return Filing

Category: GST

Description:
Prepare and file periodic GST returns based on your business transactions and supporting records.

Turnaround:
2–3 working days

Button:
**Request Service**

---

### Income Tax Return Filing

Category: Income Tax

Description:
Preparation and filing of income tax returns for individuals and businesses.

Turnaround:
2–5 working days

Button:
**Request Service**

---

### Tax Audit

Category: Audit & Assurance

Description:
Professional review and preparation of tax audit requirements and supporting documentation.

Turnaround:
Based on scope

Button:
**Request Service**

---

### Statutory Audit

Category: Audit & Assurance

Description:
Statutory audit services including document review, audit procedures and final reporting.

Turnaround:
Based on scope

Button:
**Request Service**

---

### Accounting & Bookkeeping

Category: Accounting

Description:
Periodic accounting and bookkeeping support including transaction recording and account reconciliation.

Turnaround:
Ongoing service

Button:
**Request Service**

---

### Private Limited Company Registration

Category: Registration

Description:
Assistance with incorporation of a private limited company and required statutory registrations.

Turnaround:
7–10 working days

Button:
**Request Service**

---

### LLP Registration

Category: Registration

Description:
End-to-end assistance for Limited Liability Partnership registration and documentation.

Turnaround:
7–10 working days

Button:
**Request Service**

---

### ROC Annual Filing

Category: Corporate Compliance

Description:
Preparation and filing of annual statutory forms and compliance documents with ROC.

Turnaround:
3–5 working days

Button:
**Request Service**

---

### TDS Return Filing

Category: Income Tax

Description:
Preparation and filing of periodic TDS returns along with validation of supporting information.

Turnaround:
2–3 working days

Button:
**Request Service**

---

## Interaction

Search should filter services by:

* Service name
* Description
* Category

Selecting a category should filter the service cards.

Provide an **All Services** option to remove the category filter.

Clicking **Request Service** should currently navigate to a simple placeholder page/modal showing:

**Request <Service Name>**

and:

**Step 1 – Request Details**
**Step 2 – Documents**
**Step 3 – Review & Submit**

Do not implement these steps fully yet. This is only to demonstrate where the user will go from the Services page.

---

# Important UX Requirements

The page should feel like a **professional financial/audit services application**, not an e-commerce shopping website.

Avoid:

* Product prices on service cards
* Shopping cart concepts
* Flashy gradients
* Oversized illustrations
* Excessive animations
* Consumer marketplace appearance

Use:

* White/light neutral background
* Professional typography
* Subtle borders/shadows
* Consistent spacing
* Clear hierarchy
* Compact enterprise-style cards
* Responsive design

The user should be able to understand within a few seconds:

**What services are available → Which category they belong to → What the service does → How to request it.**

---

# Technical Expectations

Build reusable components for:

* ApplicationHeader
* Sidebar
* ServiceCategoryFilter
* ServiceSearch
* ServiceCard
* ServicesGrid

Keep service data separate from the UI so that later the services can come from an API/database instead of being hardcoded.

Create a sample service data structure containing fields such as:

* id
* serviceCode
* serviceName
* category
* shortDescription
* turnaroundTime
* icon
* active

Design the page so additional services and categories can be added without modifying the page layout.

For this iteration, concentrate on producing a **polished, working Services page after client login** rather than implementing the entire application.
