Yes. The requirement is essentially a **Service Request & Audit/Compliance Work Management Platform**, where the service catalog drives team routing, documents, queries, workflow, commercial approvals, invoicing/payment, and final delivery.

Below is a requirements document we can use as the baseline before moving into detailed screen design.

## 1. Purpose

The proposed system will provide a unified platform for customers to request audit, tax, compliance, accounting, registration, certification, and related professional services and for internal audit/service teams to manage those requests through completion.

The platform should support the complete lifecycle:

**Service Selection → Request Creation → Document Submission → Team Queue → Allocation → Processing → Queries/Clarifications → Commercial/Payment Activities → Delivery → Closure**

The system must be **configuration-driven**, because different services can have different workflows, document requirements, payment points, approval requirements, and delivery processes.

---

# 2. User Roles

| Role                      | Primary Responsibility                                                                                                             |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Customer                  | Request services, upload documents, respond to queries, approve estimates where applicable, make payments and receive deliverables |
| Audit/Service Team Member | Pick work from common queue, review documents, process requests, raise queries and complete assigned work                          |
| Reviewer / Senior Auditor | Review work performed before customer delivery where required                                                                      |
| Team Lead                 | Manage service-specific team, assignments, workload and escalations                                                                |
| Finance Team              | Manage estimates, invoices, payment confirmation and financial status                                                              |
| Admin                     | Configure services, workflows, teams, statuses, document requirements, users and other masters                                     |
| Management                | Monitor service requests, workload, turnaround time, revenue, pending payments and operational KPIs                                |

The term **Audit Team** can initially be used collectively for GST, Income Tax, Accounting, Registration and other service teams. Later, if necessary, we can rename this internally to **Service Team** or **Operations Team**, since not every service may technically be an audit.

---

# 3. Service Catalogue

The system shall maintain a configurable **Service Master**.

Instead of hardcoding GST, audit, registration, etc. into the application, each offering shall be configured as a service.

Example:

| Service Code | Service           | Service Group | Responsible Team |
| ------------ | ----------------- | ------------- | ---------------- |
| GST-REG      | GST Registration  | GST           | GST Team         |
| GST-RET      | GST Return Filing | GST           | GST Team         |
| ITR          | Income Tax Return | Income Tax    | Tax Team         |
| AUDIT        | Statutory Audit   | Audit         | Audit Team       |
| ROC          | ROC Filing        | Compliance    | Compliance Team  |

The actual service catalogue can later be derived from Kannakupillai or the audit firm's own service catalogue.

Each service should support configuration for:

* Responsible team
* Description
* Required documents
* Optional documents
* Workflow
* SLA / expected turnaround time
* Query handling
* Review requirement
* Budget/estimate approval requirement
* Pricing method
* Payment requirement
* Payment stage
* Invoice requirement
* Delivery requirement
* Final deliverables
* Customer communication templates
* Active/inactive status

This is one of the most important design principles: **the application should not contain separate code for every service wherever it can be avoided.**

---

# 4. Customer Service Request

The customer shall be able to select a service and create a service request.

A unique request number shall be generated.

Example:

**SR-2026-000123**

The request should capture information such as:

| Information       | Description                     |
| ----------------- | ------------------------------- |
| Request Number    | System generated                |
| Customer          | Individual / Company            |
| Service           | Requested service               |
| Service Category  | GST / Tax / Audit etc.          |
| Request Date      | Creation date                   |
| Financial Year    | Where applicable                |
| Assessment Period | Where applicable                |
| Priority          | Normal / Urgent etc.            |
| Description       | Customer comments               |
| Documents         | Uploaded supporting documents   |
| Status            | Current lifecycle status        |
| Assigned Team     | Derived from service            |
| Assigned To       | Audit/service team member       |
| SLA Due Date      | Calculated based on service     |
| Commercial Status | Estimate/invoice/payment status |
| Delivery Status   | Pending/Delivered etc.          |

The actual request fields may differ by service. Therefore, the system should eventually support **service-specific additional fields**.

---

# 5. Document Management

Documents are central to the service request.

When a customer selects a service, the system should show the documents normally required for that service.

Example for a GST-related service:

**Required Documents**

* PAN
* Aadhaar
* Incorporation Certificate
* Address Proof
* Bank Details

This list must be configurable by service.

Documents should support:

* Mandatory/optional classification
* Multiple files against a document type
* Upload date/time
* Uploaded by
* Version
* Description/comments
* Document type/category
* Download/view
* Replacement/new version
* Audit history

Additional documents can be requested by the audit team during processing.

The customer can subsequently upload those documents against the same service request.

Documents should **not be overwritten**. Previous versions should remain available for traceability.

---

# 6. Service Team Routing

Each service shall be mapped to a responsible team.

For example:

**GST Registration → GST Team**

When a customer submits the request, the system automatically routes the request to the appropriate team's **Common Queue**.

At this point:

**Assigned Team = GST Team**
**Assigned To = Unassigned**

The request remains available to authorized GST team members.

---

# 7. Common Work Queue

Each service team shall have a common work queue.

Example:

### GST Team – Common Queue

| Request  | Customer | Service          | Received | SLA    | Assigned To |
| -------- | -------- | ---------------- | -------- | ------ | ----------- |
| SR-00123 | ABC Ltd  | GST Registration | 20-Sep   | 25-Sep | Unassigned  |
| SR-00124 | XYZ Ltd  | GST Return       | 20-Sep   | 23-Sep | Unassigned  |

The queue should display all pending/unallocated requests belonging to that team.

An authorized team member can select:

**Allocate to Me**

After allocation:

**Assigned To = Current User**

The request moves from the **Common Queue** to the user's **My Work** queue.

The design should also allow Team Leads to assign/reassign requests to another team member.

---

# 8. My Work

Every audit/service team member shall have a personal work queue.

The queue should show requests allocated to that user and their current status.

Example:

| Request  | Customer | Service          | Status        | SLA Due | Queries | Payment |
| -------- | -------- | ---------------- | ------------- | ------- | ------: | ------- |
| SR-00123 | ABC Ltd  | GST Registration | Working       | 25-Sep  |       0 | N/A     |
| SR-00118 | DEF Ltd  | GST Filing       | Pending Query | 22-Sep  |       2 | Paid    |

The user should be able to open the request and perform the required processing activities.

---

# 9. Service Request Workspace

The service request should become the **central workspace** for processing the engagement.

It should provide a consolidated view of:

**Request Details → Customer → Documents → Workflow → Queries → Internal Work → Commercials → Payment → Delivery → Activity History**

The audit team should not have to move between several unrelated screens to understand one request.

---

# 10. Workflow Management

Different services will have different workflows.

Therefore, workflow must be **configured against the service**, rather than coded directly into the application.

A simple service may follow:

**Customer Created → Team Working → Delivered**

Another may follow:

**Customer Created → Document Verification → Team Working → Pending Query → Team Working → Pending Payment → Delivered**

Another could require:

**Customer Created → Estimate Preparation → Customer/Budget Approval → Payment → Team Working → Review → Delivered**

Therefore, the system needs two related concepts:

### Workflow Step

Represents where the work is within the service process.

Examples:

* Request Received
* Document Verification
* Preparation
* Audit Review
* Senior Review
* Filing
* Approval
* Delivery

### Request Status

Represents the overall state visible to users.

Initial statuses may include:

**Customer Created → Audit Team Working → Pending Queries → Pending Payment → Delivered**

Additional statuses must be configurable without redesigning the application.

---

# 11. Query / Clarification Management

During processing, the audit team may identify missing information or require clarification.

The auditor should be able to raise a **Query** against the service request.

A query should contain:

| Field               | Description                       |
| ------------------- | --------------------------------- |
| Query Number        | System generated                  |
| Request Number      | Parent request                    |
| Query               | Question/clarification required   |
| Raised By           | Audit member                      |
| Raised Date         | Date/time                         |
| Due Date            | Expected response                 |
| Attachment          | Optional supporting document      |
| Status              | Open/Responded/Closed             |
| Customer Response   | Customer clarification            |
| Response Date       | Date/time                         |
| Response Attachment | Additional document if applicable |

Multiple queries may exist against one service request.

The customer should see outstanding queries from their portal.

The customer can:

**Reply with text / Upload supporting documents / Both**

When appropriate, the request status becomes:

**Pending Queries**

After the customer responds, it can return to:

**Audit Team Working**

The original query and every response should remain permanently available as part of the service request history.

---

# 12. Internal Notes vs Customer Queries

The system should distinguish between:

### Customer Query

Visible to customer and requires customer response.

### Internal Note

Visible only to authorized internal users.

This prevents internal discussions, observations and review comments from inadvertently being exposed to customers.

---

# 13. Commercial / Budgetary Approval

Some services may require commercial approval before work begins.

For such services:

**Request → Review → Estimate/Quotation → Customer Approval → Proceed**

The system should support:

* Proposed amount
* Taxes
* Discount if permitted
* Final amount
* Estimate/quotation document
* Submitted date
* Customer approval
* Customer rejection
* Revision
* Approval history

Budgetary approval should be configurable at service level.

For example:

**Budget Approval Required = Yes/No**

A service requiring approval should not proceed beyond the configured workflow point until approval has been received, unless an authorized override exists.

---

# 14. Invoice Management

The audit/service team or Finance shall be able to raise an invoice against a service request.

One request may potentially have one or more invoices.

Invoice information may include:

* Invoice number
* Invoice date
* Service request
* Customer
* Service
* Base amount
* Tax
* Total amount
* Due date
* Payment status
* Invoice document
* Payment reference

Invoice creation may occur at different points depending upon the service.

---

# 15. Payment Configuration

Payment should **not be tied to one fixed workflow position**.

Different services may have different commercial models.

Examples:

| Model               | Example Flow                                   |
| ------------------- | ---------------------------------------------- |
| Advance Payment     | Request → Payment → Work → Delivery            |
| During Execution    | Request → Work → Payment → Continue → Delivery |
| Before Delivery     | Request → Work Complete → Payment → Delivery   |
| After Delivery      | Request → Work → Delivery → Payment            |
| No Payment Tracking | Request → Work → Delivery                      |

This should therefore be configured against the service/workflow.

The payment lifecycle may contain:

**Not Requested → Payment Requested → Pending Payment → Paid**

Other statuses such as Partially Paid, Waived, Refunded or Overdue can be introduced if required.

---

# 16. Payment Recording

Initially, the system may simply record payment confirmation.

Later it can integrate with a payment gateway.

Payment information should include:

* Invoice
* Amount
* Payment date
* Payment mode
* Transaction/reference number
* Payment proof
* Verified by
* Verification date
* Payment status

Where online payment is implemented, confirmation should ideally be received automatically from the payment provider.

---

# 17. Service Processing

The exact work performed will depend upon the selected service.

The platform should provide a generic processing framework while allowing service-specific workflow steps.

At each step, the user should be able to:

* View customer/request information
* Review documents
* Add internal notes
* Raise customer queries
* Upload working/supporting documents
* Complete the current activity
* Move to the permitted next step
* Initiate commercial/payment activities where applicable
* Record completion comments

All transitions must be recorded.

---

# 18. Review / Maker-Checker

Some professional services may require internal review before customer delivery.

This should be configurable.

Example:

**Preparer → Reviewer → Customer Delivery**

The same user should optionally be prevented from both preparing and approving the work where segregation of duties is required.

The system should support:

* Submitted for review
* Reviewer
* Review comments
* Returned for correction
* Resubmitted
* Approved
* Approval date

This capability can be enabled only for services requiring it.

---

# 19. Service Delivery

Once processing is complete, the service can be delivered to the customer.

Deliverables could include:

* Audit report
* Certificate
* Tax filing acknowledgement
* Registration certificate
* Compliance report
* Filing receipt
* Calculation statement
* Other service-specific documents

The auditor uploads the final deliverable and completes the delivery.

The system records:

**Delivered By / Delivered Date / Deliverable Documents / Comments**

Depending on service configuration, delivery may be:

**Allowed only after payment**

or

**Allowed irrespective of payment**

This is an important configurable business rule.

---

# 20. Closure

Delivery and closure should preferably be treated separately internally.

For example:

**Delivered → Closed**

A request may be delivered but remain commercially open because payment is outstanding.

This gives us two dimensions:

**Operational Status:** Delivered
**Commercial Status:** Payment Pending

Once all mandatory conditions are satisfied, the request can be closed.

This is cleaner than trying to represent every possible combination using a single status field.

---

# 21. Status Architecture

I recommend that we **do not create one enormous status list** combining workflow, query and payment information.

Instead, maintain separate dimensions:

| Dimension         | Example                                          |
| ----------------- | ------------------------------------------------ |
| Request Status    | Created / In Progress / Delivered / Closed       |
| Workflow Step     | Document Review / Preparation / Review / Filing  |
| Query Status      | No Query / Customer Response Pending / Responded |
| Commercial Status | Estimate Pending / Approved / Invoice Raised     |
| Payment Status    | Not Required / Pending / Partially Paid / Paid   |
| Assignment Status | Unassigned / Assigned                            |

The UI can still show a simple customer-facing status such as:

> **Pending Information from You**

while internally maintaining the detailed state.

This will make future service configuration considerably easier.

---

# 22. SLA and Turnaround Time

Each service should have an expected turnaround time.

The system should calculate:

**Received Date → Target Completion Date**

SLA measurement should consider customer dependencies.

For example, when the request is waiting for customer clarification, the business may decide to pause the SLA clock.

Configuration should support whether SLA pauses during:

* Customer query
* Budget approval
* Customer payment
* External authority dependency

This will be useful later for operational reporting.

---

# 23. Notifications

Notifications should be triggered for important events.

Examples include:

* Request successfully submitted
* New request received by team
* Request allocated
* Query raised
* Customer responded
* Additional document uploaded
* Estimate submitted
* Estimate approved/rejected
* Invoice raised
* Payment requested
* Payment received
* Work submitted for review
* Work returned by reviewer
* Service delivered
* SLA approaching
* SLA breached

Channels can initially be:

**In-App + Email**

SMS/WhatsApp can be added later if required.

---

# 24. Complete Audit Trail

Given the nature of the application, auditability should be built in from the beginning.

The system should record important activities such as:

**21-Sep 10:15 – Customer created request**
**21-Sep 10:18 – Customer uploaded PAN.pdf**
**21-Sep 11:05 – Request allocated to Auditor A**
**21-Sep 14:30 – Auditor raised Query Q-001**
**22-Sep 09:10 – Customer responded to Q-001**
**22-Sep 09:11 – Customer uploaded BankStatement.pdf**
**23-Sep 15:20 – Invoice INV-123 raised**
**23-Sep 17:40 – Payment received**
**24-Sep 12:15 – Service delivered**

The audit trail should not be editable by normal users.

---

# 25. Customer Dashboard

Customers should have a simple dashboard showing their service engagements.

Useful summary information:

**Active Requests | Action Required from Me | Pending Payments | Completed Services**

The customer should be able to see:

* Current requests
* Current status
* Pending queries
* Documents requested
* Estimates awaiting approval
* Outstanding payments
* Delivered services
* Final deliverables

The customer experience should remain much simpler than the internal audit team's interface.

---

# 26. Audit Team Dashboard

Audit/service users should see operational information such as:

**My Work | Common Queue | Pending Customer Response | Due Today | Overdue | Pending Review**

This becomes their daily working dashboard.

---

# 27. Team Lead Dashboard

The Team Lead needs visibility across the entire team.

Important information includes:

* Unallocated requests
* Workload by team member
* Requests by status
* SLA approaching
* SLA breached
* Pending customer queries
* Pending review
* Aging requests
* Completed work
* Reassignment requirements

This will help Team Leads balance workload instead of merely responding to overdue requests.

---

# 28. Management Dashboard

Management reporting can eventually include:

* Requests received
* Requests completed
* Requests pending
* Requests by service
* Requests by team
* Turnaround time
* SLA compliance
* Aging
* Query turnaround
* Employee/team workload
* Revenue
* Invoices raised
* Outstanding payment
* Revenue by service
* Customer trends

Detailed KPI definitions can be finalized later.

---

# 29. Administration and Configuration

A strong administration layer is essential because the product needs to support different audit firms and future services.

Major configurations should include:

**Organization → Services → Teams → Users → Workflows → Documents → Commercial Rules → Notifications**

Important masters include:

* Service Category
* Service
* Team
* User
* Role
* Customer
* Workflow
* Workflow Step
* Status
* Required Document
* SLA
* Pricing/Commercial Rules
* Payment Rules
* Notification Template

---

# 30. Security

The platform should use role-based access control.

A customer should access only their organization's requests and documents.

An audit member should access work according to team/service authorization.

Team Leads should have broader visibility over their team.

Sensitive documents should require controlled access.

At minimum, the platform should capture:

* Login history
* Document access
* Document upload/download
* Assignment/reassignment
* Status changes
* Financial actions
* Approval activities
* Delivery activities

---

# 31. High-Level End-to-End Flow

The primary lifecycle can be represented as:

```text
CUSTOMER
   │
   ▼
Select Service
   │
   ▼
Enter Request Details
   │
   ▼
Upload Required Documents
   │
   ▼
Submit Request
   │
   ▼
──────────────────────────────────
        AUDIT / SERVICE TEAM
──────────────────────────────────
   │
   ▼
Service Team Common Queue
   │
   ▼
Allocate / Pick Request
   │
   ▼
My Work
   │
   ▼
Review Documents
   │
   ├──────── Missing information ────────┐
   │                                     │
   ▼                                     ▼
Continue Processing              Raise Customer Query
                                         │
                                         ▼
                                  Customer Responds
                                         │
                                  Uploads Documents
                                         │
                                         └──────► Processing
   │
   ▼
Service-Specific Workflow
   │
   ├────► Estimate/Budget Approval (if required)
   │
   ├────► Internal Review (if required)
   │
   ├────► Invoice
   │
   └────► Payment (at configured stage)
   │
   ▼
Complete Service
   │
   ▼
Upload Deliverables
   │
   ▼
Deliver to Customer
   │
   ▼
Close Request
```

---

# 32. Proposed Screen Inventory

We don't need to design these screens yet, but this gives us the application boundary.

| Area       | Screen                           |
| ---------- | -------------------------------- |
| Customer   | Customer Dashboard               |
| Customer   | Service Catalogue                |
| Customer   | Create Service Request           |
| Customer   | My Service Requests              |
| Customer   | Service Request Details          |
| Customer   | Queries / Clarifications         |
| Customer   | Documents                        |
| Customer   | Estimates / Approvals            |
| Customer   | Invoices & Payments              |
| Customer   | Deliverables                     |
| Audit Team | My Dashboard                     |
| Audit Team | Common Queue                     |
| Audit Team | My Work                          |
| Audit Team | Service Request Workspace        |
| Audit Team | Document Review                  |
| Audit Team | Queries                          |
| Audit Team | Internal Notes                   |
| Audit Team | Work/Workflow Processing         |
| Audit Team | Review / Approval                |
| Commercial | Estimate / Quotation             |
| Commercial | Invoice                          |
| Commercial | Payment Tracking                 |
| Team Lead  | Team Dashboard                   |
| Team Lead  | Work Allocation                  |
| Team Lead  | Team Work Queue                  |
| Management | Management Dashboard             |
| Management | Operational Reports              |
| Admin      | Service Master                   |
| Admin      | Service Workflow Configuration   |
| Admin      | Service Document Configuration   |
| Admin      | Team Master                      |
| Admin      | User & Role Management           |
| Admin      | SLA Configuration                |
| Admin      | Commercial/Payment Configuration |
| Admin      | Notification Configuration       |

## 33. Core Product Model

Before we start screen design, I would anchor the entire product around **one object: the Service Request**.

Everything hangs from it:

```text
                    CUSTOMER
                       │
                       ▼
                    SERVICE
                       │
                       ▼
                SERVICE REQUEST
                       │
       ┌───────────────┼────────────────┐
       │               │                │
   Documents        Workflow         Assignment
       │               │                │
    Queries          Tasks             Team
       │               │
  Clarifications    Review
                       │
              ┌────────┴─────────┐
              │                  │
          Commercial          Delivery
              │                  │
        Estimate/Invoice     Deliverables
              │
           Payment
```

This is the model I would carry into the screen design and later into the database design.

One additional design decision is particularly important: **Service configuration should determine workflow, required documents, responsible team, approval requirements, payment stage and delivery rules.** If we get that foundation right, adding a new service later becomes mostly configuration rather than application development.
