# MY CONNECT – PART 1: Project Foundation, Architecture & Authentication
### Enterprise Tele-calling ERP & CRM Platform

MY CONNECT is a centralized, multi-branch Enterprise Tele-calling ERP and CRM platform.

This is **Part 1 of a 10-part project**, establishing the architectural foundation, database schemas, role-based access control (RBAC), and authentication system.

The full project code is organized under [`my-connect/`](./my-connect/):
- **Backend (Laravel 11, Sanctum, Reverb, MySQL 8)**: [`my-connect/backend/`](./my-connect/backend/)
- **Frontend (Next.js 15, TypeScript, Tailwind CSS)**: [`my-connect/frontend/`](./my-connect/frontend/)
- **Documentation**: [`my-connect/README.md`](./my-connect/README.md)

### Pre-Seeded Test Credentials
Password for all accounts: `Password@123`
- **Super Admin**: `superadmin@myconnect.com` (Global Scope)
- **Branch Admin**: `branchadmin.mum@myconnect.com` (Mumbai HQ `BR-MUM-01`)
- **Team Leader**: `teamleader.mum@myconnect.com` (Mumbai HQ `BR-MUM-01`)
- **Employee**: `telecaller1.mum@myconnect.com` (Mumbai HQ `BR-MUM-01`)
- **Deactivated User**: `inactive.user@myconnect.com` (Verifies Security Lockout)
