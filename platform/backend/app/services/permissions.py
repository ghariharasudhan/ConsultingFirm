"""Permissions a role can hold. Roles themselves are data, edited by admins."""

WORK = "work"                    # work on requests of the teams one belongs to
REVIEW = "review"                # review work items sent for review
PAYMENTS = "payments"            # request and confirm payments
APPROVE_CUSTOMERS = "approve_customers"  # approve or reject new-customer registrations
VIEW_ALL = "view_all"            # see every request, whatever the team
MANAGE_USERS = "manage_users"    # staff users, roles and teams
MANAGE_CATALOG = "manage_catalog"  # service categories and services
MANAGE_STATUSES = "manage_statuses"  # the status master

ALL = {
    WORK: "Work on requests of their teams",
    REVIEW: "Review work before delivery",
    PAYMENTS: "Request and confirm payments",
    APPROVE_CUSTOMERS: "Approve new customers",
    VIEW_ALL: "See all requests",
    MANAGE_USERS: "Manage staff, roles and teams",
    MANAGE_CATALOG: "Manage the service catalog",
    MANAGE_STATUSES: "Manage the status master",
}

ADMIN_ROLE_NAME = "Administrator"
