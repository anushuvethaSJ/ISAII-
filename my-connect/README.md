# MY CONNECT – PART 1: Project Foundation, Architecture & Authentication
### Enterprise Tele-calling ERP & CRM Platform

MY CONNECT is a centralized, multi-branch Enterprise Tele-calling ERP and CRM platform designed to handle large-scale lead management, automated outbound dialing, team hierarchies, and real-time operations across multiple regional offices.

This is **Part 1 of a 10-part project**, establishing the architectural foundation, database schemas, role-based access control (RBAC), and authentication system.

---

## 1. Technology Stack

| Layer | Technology | Version / Specification |
|---|---|---|
| **Backend Framework** | Laravel | 11.x (REST API Architecture) |
| **Language** | PHP | 8.2+ with strict typing and Enums |
| **Authentication** | Laravel Sanctum | Token-based with fine-grained role abilities |
| **Database** | MySQL | 8.0 with foreign keys, indexes, and soft deletes |
| **Real-time Infrastructure** | Laravel Reverb & Redis | WebSockets for live call status & branch presence |
| **Frontend Framework** | Next.js | 15.x (React 19, TypeScript, App Router) |
| **Styling** | Tailwind CSS | Dark theme with modern enterprise glassmorphism |
| **Prepared Integrations** | Exotel / Plivo, FCM, AWS S3 | Architecture interfaces & config stubs |

---

## 2. Project Architecture & Directory Layout

```
my-connect/
├── backend/                              # Laravel REST API Application
│   ├── app/
│   │   ├── Enums/
│   │   │   ├── UserRole.php              # SUPER_ADMIN, BRANCH_ADMIN, TEAM_LEADER, EMPLOYEE
│   │   │   └── UserStatus.php            # ACTIVE, INACTIVE, SUSPENDED
│   │   ├── Http/
│   │   │   ├── Controllers/Api/
│   │   │   │   ├── BaseApiController.php # Standard JSON envelope helper
│   │   │   │   ├── AuthController.php    # login, logout, logoutAll, me
│   │   │   │   └── ProfileController.php # changePassword
│   │   │   ├── Middleware/
│   │   │   │   ├── EnsureAccountIsActive.php # Deactivated account gatekeeper
│   │   │   │   └── RoleMiddleware.php        # Granular role enforcement
│   │   │   └── Requests/Auth/
│   │   │       ├── LoginRequest.php          # Brute-force rate limiting & validation
│   │   │       └── ChangePasswordRequest.php # Complex password rules
│   │   ├── Models/
│   │   │   ├── User.php                      # Sanctum tokens, roles, branch relation
│   │   │   └── Branch.php                    # Multi-branch directory model
│   │   ├── Services/
│   │   │   ├── AuthService.php               # Token generation, telemetry, audit logs
│   │   │   └── Integrations/                 # Future module architectural contracts:
│   │   │       ├── Telephony/TelephonyProviderInterface.php (Exotel / Plivo)
│   │   │       ├── Notification/PushNotificationInterface.php (Flutter / FCM)
│   │   │       └── Storage/SecureStorageInterface.php (AWS S3 Private)
│   │   └── Providers/
│   ├── config/
│   │   ├── integrations.php             # Exotel, Plivo, FCM, S3 configuration stubs
│   │   └── broadcasting.php             # Laravel Reverb WebSocket channels
│   ├── database/
│   │   ├── migrations/
│   │   │   ├── 2026_01_01_000001_create_branches_table.php
│   │   │   ├── 2026_01_01_000002_create_users_table.php
│   │   │   ├── 2026_01_01_000003_create_personal_access_tokens_table.php
│   │   │   └── 2026_01_01_000004_create_auth_activity_logs_table.php
│   │   └── seeders/
│   │       ├── BranchSeeder.php          # Mumbai HQ, Delhi North, Bengaluru Hub
│   │       ├── UserSeeder.php            # 4 roles + deactivated test user
│   │       └── DatabaseSeeder.php
│   ├── routes/
│   │   ├── api.php                       # Versioned REST endpoints (/api/v1/...)
│   │   └── channels.php                  # WebSocket broadcast channels
│   ├── .env.example
│   └── composer.json
│
├── frontend/                             # Next.js App Router Application
│   ├── src/
│   │   ├── app/
│   │   │   ├── layout.tsx                # Root layout with AuthProvider
│   │   │   ├── page.tsx                  # Gateway router
│   │   │   ├── login/page.tsx            # Login page with Quick-Role Switcher
│   │   │   ├── unauthorized/page.tsx     # 403 Forbidden handler
│   │   │   └── dashboard/
│   │   │       ├── layout.tsx            # TopNav, Sidebar & Session Check
│   │   │       ├── super-admin/page.tsx  # Super Admin Executive Dashboard
│   │   │       ├── branch-admin/page.tsx # Branch Operations Dashboard
│   │   │       ├── team-leader/page.tsx  # Team Leader Supervised Calling Station
│   │   │       └── employee/page.tsx     # Telecaller Calling Station
│   │   ├── components/
│   │   │   ├── ui/ (Button, Input, Card, Badge)
│   │   │   ├── layout/ (Header, Sidebar, ProtectedRoute)
│   │   │   └── auth/ (LoginForm)
│   │   ├── context/AuthContext.tsx       # Auth state, login/logout, rehydration
│   │   ├── lib/api.ts                    # REST client with offline fallback
│   │   └── types/auth.ts                 # Full TypeScript definitions
│   ├── package.json
│   ├── tsconfig.json
│   └── tailwind.config.ts
└── README.md
```

---

## 3. Four User Roles & RBAC Matrix

| Role | Hierarchy | Scope | Accessible Routes / Endpoints | Token Abilities |
|---|---|---|---|---|
| **Super Admin** | Level 40 | Global (All Branches) | `/dashboard/super-admin`<br>`/api/v1/super-admin/*` | `['*']` (Full access) |
| **Branch Admin** | Level 30 | Assigned Branch | `/dashboard/branch-admin`<br>`/api/v1/branch-admin/*` | `['branch:*', 'users:manage-branch', 'leads:read-branch']` |
| **Team Leader** | Level 20 | Assigned Team | `/dashboard/team-leader`<br>`/api/v1/team-leader/*` | `['team:*', 'leads:read-team', 'calls:monitor-team']` |
| **Employee** | Level 10 | Personal Queue | `/dashboard/employee`<br>`/api/v1/employee/*` | `['leads:read-assigned', 'calls:initiate', 'calls:log']` |

---

## 4. Pre-Seeded Test Credentials

All seeded accounts use password: `Password@123`

| Role | Seeded Email | Branch Assigned | Purpose |
|---|---|---|---|
| **Super Admin** | `superadmin@myconnect.com` | Global (All Branches) | Organization-wide oversight, branch metrics |
| **Branch Admin** | `branchadmin.mum@myconnect.com` | Mumbai HQ (`BR-MUM-01`) | Regional office management |
| **Team Leader** | `teamleader.mum@myconnect.com` | Mumbai HQ (`BR-MUM-01`) | Team supervisor & live queue |
| **Employee** | `telecaller1.mum@myconnect.com` | Mumbai HQ (`BR-MUM-01`) | Telecaller workstation |
| **Deactivated User** | `inactive.user@myconnect.com` | Mumbai HQ (`BR-MUM-01`) | Verifies account lockout security check |

> **Interactive Note**: The Next.js login page contains **one-click role buttons** that instantly populate credentials for each role, allowing immediate testing of role redirection and authorization.

---

## 5. Security & Authentication Implementation Details

1. **Password Hashing**: `bcrypt` with configurable work factor (12 rounds) via `Hash::make()`.
2. **Session / Token Management**:
   - Laravel Sanctum personal access tokens (`Bearer <token>`).
   - Token capabilities resolved per role.
   - Support for single-device logout (`currentAccessToken()->delete()`) and all-device logout (`tokens()->delete()`).
3. **Brute-Force Rate Limiting**:
   - `LoginRequest` throttles invalid attempts to 5 attempts per minute per `email + IP`.
   - Returns standard HTTP 429 / Lockout error with remaining seconds.
4. **Account State Enforcement**:
   - `EnsureAccountIsActive` middleware blocks any request from a user with status `inactive` or `suspended`.
   - Immediately revokes their active token.
5. **Audit Logging**:
   - All login successes, login failures, logouts, and password modifications are permanently recorded in `auth_activity_logs` with IP, User-Agent, and metadata.

---

## 6. How to Run the Project

### Running the Frontend (Next.js):
```powershell
cd my-connect/frontend
npm install
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### Running the Backend (Laravel):
```powershell
cd my-connect/backend
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate --seed
php artisan serve
```
Backend API will be live at [http://127.0.0.1:8000/api/v1](http://127.0.0.1:8000/api/v1).

---

## 7. Upcoming Parts Roadmap (Parts 2 to 10)
- **Part 2**: Branch Management, Team Hierarchy & Personnel Allocation
- **Part 3**: Multi-Source Lead Ingestion, Deduplication & Intelligent Distribution
- **Part 4**: Telephony Integration (Exotel / Plivo Click-to-Call & Webhooks)
- **Part 5**: Real-Time Call Monitoring, Live Barging, Whisper & CDR
- **Part 6**: Lead Pipeline Stages, Dispositions & Follow-up Reminders
- **Part 7**: Telecaller Daily Targets, Performance Gamification & KPIs
- **Part 8**: Automated Call Recording Ingestion to Private AWS S3
- **Part 9**: Mobile App Support (Flutter & Firebase Cloud Messaging)
- **Part 10**: Advanced Executive Analytics, Conversion Funnels & Export Engine
