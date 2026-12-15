# KCU Management System - Architecture Documentation

## Overview
This is a scalable university management system starting with Quality Assurance (QA) functionality, designed to grow into a comprehensive university management platform.

## Project Structure

```
src/
├── components/          # Shared UI components
│   ├── ui/             # Base UI components (shadcn/ui)
│   ├── AppShell.tsx    # Main application shell/layout
│   ├── ProtectedRoute.tsx  # Route protection wrapper
│   └── RoleProvider.tsx    # Role-based access control
│
├── contexts/           # React contexts
│   └── AuthContext.tsx # Authentication context
│
├── features/           # Feature-based modules (Domain-Driven Design)
│   └── qa/            # Quality Assurance feature module
│       ├── components/    # QA-specific components
│       │   ├── QAAttendanceForm.tsx
│       │   └── QAAttendanceTable.tsx
│       └── index.ts       # Feature exports
│
├── screens/            # Page-level components (organized by domain)
│   ├── qa/            # QA screens (to be organized)
│   ├── admin/         # Admin screens
│   ├── student/       # Student screens
│   ├── lecturer/      # Lecturer screens
│   └── management/    # Management screens
│
├── services/          # Business logic & data access layer
│   ├── qa.service.ts      # QA domain service
│   ├── student.service.ts # Student domain service
│   ├── staff.service.ts   # Staff domain service
│   ├── academic.service.ts # Academic domain service
│   └── report.service.ts  # Report generation service
│
├── types/             # TypeScript type definitions
│   ├── index.ts       # Core types
│   └── qa.ts         # QA-specific types
│
├── utils/            # Utility functions
│   ├── excel.ts       # Excel import/export utilities
│   └── fonts.ts      # Font utilities
│
├── hooks/             # Custom React hooks
│
├── lib/               # Library utilities
│
└── App.tsx            # Main application component with routing
```

## Domain Organization

### Quality Assurance (QA) Domain
- **Purpose**: Track lecturer attendance and teaching quality
- **Key Features**:
  - Record lecturer attendance
  - Generate QA reports matching Excel template format
  - Export reports to Excel maintaining template structure
  - Track attendance statistics by lecturer, department, school

### HR Organisation Structure
- **Screen**: `src/screens/hr/pages/HrOrganisationPage.tsx` (`/hr/organisation`), with dialogs in `src/components/hr/organisation/`
- **Service**: `src/services/organization.service.ts` (API `/hr/organization/*`)
- **Model**: one tree of offices, directorates, units, posts and schools. Staff have one home (academic department or office); leadership (Dean, Deputy Dean, office heads, acting roles) is an appointment on top. Heads of department are set per academic department.
- **Data**: the chart lives only in the database; there is no bundled organogram or bulk staff import. HR edits units and head titles here and adds staff one at a time in Employees.
- **Employee form**: `StaffFormDialog` has four sections: personal details, employment (staff number, date joined, category, job title, academic rank, PhD), placement and reporting ("Works in" an academic department or an office/unit, optional supervisor override), and system access. Supervisors default to the organisation chain. The staff number stays editable after creation so placeholder numbers can be replaced.
- **Single entry point**: HR › Employees is the only place staff (including lecturers) are added or removed, and where their employment details are edited. The Admin Lecturers tab (`/admin-lecturers`) lists every Academic-category staff member (`GET /staff?category=Academic`) and lets Admin do two things: assign courses (each class is one course taught to one intake) and change an existing login's email or password (`src/components/admin/LecturerLoginDialog.tsx`, `PATCH /admin/lecturers/:staffId/login`). Lecturers with no login are left to HR. Class lecturer pickers also list all Academic staff, not just the "Lecturer" job title.

### Staff Attendance (timekeeper)
- **Who records**: a Timekeeper (system role `Timekeeper`, created in HR › Employees) checks every employee in and out. There is no gate selection. Academic lecture attendance stays with QA and the lecturer self check-in on `/presence`.
- **Attendance Desk**: `src/screens/attendance-desk/AttendanceDeskPage.tsx` (`/attendance-desk`). Search by name or staff number, or scan the badge QR code with the camera (`src/components/attendance/BadgeScannerDialog.tsx`, `qr-scanner`). A handheld USB scanner works too: it types the `KCU1.` code into the search box and presses Enter. After picking a person there is one button: Check in if they are off campus, Check out if they are on campus. Entries must alternate (the API refuses a second check-in or a check-out without a check-in); on that error the desk reloads the staff list. Recent entries on the desk are limited to 8; the latest entry for a person can be undone for 5 minutes.
- **My Entries**: `src/screens/attendance-desk/DeskEntriesPage.tsx` (`/attendance-entries`, in the timekeeper sidebar) is a paged table with one row per visit: check-in time, check-out time (blank until they leave), time on campus and a status (On campus, Checked out, Not checked out after 16 hours, No check-in). Filters: date range, status and name.
- **Offline**: `src/lib/attendance-desk.ts` keeps the staff list and unsent entries in `localStorage` per timekeeper. Entries made without a connection keep the device time and sync automatically (every 30 seconds and when the browser comes back online). This works while the desk page stays open; there is no service worker.
- **Camera**: browsers only allow the camera on HTTPS (or `localhost`). On plain HTTP use search or a USB scanner.
- **HR view**: `src/screens/hr/pages/HrAttendancePage.tsx` (`/hr/attendance`) has tabs for the daily register, who is on campus now, the monthly summary (with a per-employee timesheet) and exceptions (missing check-out or check-in, with a Fix action). Clicking a row opens the day's entries, where HR adds a correction or voids an entry; both need a reason. Dialogs live in `src/components/hr/attendance/`.
- **Badges**: `src/lib/staff-badge-print.ts` prints one ID-card-size badge with a QR code for one employee, from the HR Employees row menu or the day-entries drawer on `/hr/attendance`.
- **Paging**: every table on `/hr/attendance` is paged by the server.
- **Service**: `src/services/staff-attendance.service.ts` (API `/staff-attendance/*`).

### Leave
- **My Leave** (`/my-leave`, `src/screens/leave/MyLeavePage.tsx`): balance cards and the staff member's requests. *Apply for leave* opens one short form (type, dates, optional half day and note; the person covering and an extra document sit under *More options*). While the dates are chosen the form shows the days used, the balance left after, the approval route, blocking problems and warnings (colleagues away, classes to cover), so mistakes are caught before sending. A rejected request can be changed and sent again from its detail panel. A banner links to approvals when requests are waiting for the person.
- **Leave Approvals** (`/leave-approvals`, `src/screens/leave/LeaveApprovalsPage.tsx`): one card per waiting request with the balance before and after, who else is away and classes affected; Approve in one click, Reject with a reason. Also where a supervisor names someone to approve while they are away. In the sidebar only for `hr.leave_approve`; supervisors reach it from My Leave and their notifications.
- **HR › Leave** (`/hr/leave`, `src/screens/hr/pages/HrLeavePage.tsx`): who is away today, all requests (status filter, search, dates, paged), CSV export, *Record leave* for someone, and *Came back early*.
- **HR › Leave settings** (`/hr/leave-settings`, `src/screens/hr/pages/HrLeaveSettingsPage.tsx`, `hr.leave_manage`): leave year and working days, leave types and their rules, public holidays, *Opening balances* (download the staff list, fill in days already taken, upload, check, then save) and balance adjustments.
- Shared pieces (apply form, request detail with history, staff picker): `src/components/hr/leave/LeaveShared.tsx`. Service: `src/services/hr-leave.service.ts` (API `/hr/leave/*`).

### Employee file and contracts
- **Employee file** (`src/components/hr/staff/StaffProfileSheet.tsx`): a side panel opened from a name on HR › Employees or HR › Contracts (`?staff=<id>` in the URL).
  - Tabs: Overview (missing items, current contract, job details), Personal, Contacts, Qualifications, Contracts and Leave balances.
  - HR edits each part in place; supervisors see only the work tabs.
  - The tab content is `StaffFileView.tsx`, shared with My Profile. The dialogs (personal details, contact, qualification, add / edit / renew / end contract, correction request, decline) are in `StaffFileDialogs.tsx`.
- **HR › Employees** (`src/screens/hr/pages/HrEmployeesPage.tsx`):
  - The "Needs attention" filter has a *Missing file details or contract* option.
  - A card at the top lists profile corrections waiting for HR, with Approve and Decline.
  - Phones get a stacked list instead of the table.
- **HR › Contracts** (`/hr/contracts`, `src/screens/hr/pages/HrContractsPage.tsx`):
  - Three summary cards (ending in 90 days and how many are not renewed, current, staff without a contract) that also act as filters.
  - A list with search, status and type filters, Renew and End early, and a CSV export.
  - The contract end reminder days.
  - Notifications link here with `?status=EndingSoon&staff=<id>`.
- **My Profile** (`/my-profile`, `src/screens/profile/MyProfilePage.tsx`, every staff account): the person's own file. They update their contact details and emergency contacts, and use *Ask HR to correct* for the rest. Contracts are read-only, with the signed copy.
- **HR Dashboard**: the "On Leave Today" card now comes from approved leave (`/hr/leave/away-today`). A new card shows contracts ending soon. Each card links to its page.
- Service: `src/services/hr-staff-file.service.ts` (API `/hr/staff-file/*`).

### Staff exit (offboarding)
- **HR › Exits** (`/hr/exits`, `src/screens/hr/pages/HrExitsPage.tsx`):
  - Three summary cards that also act as filters: resignations waiting for HR, leaving in the next 30 days (with how many still have clearance open), and left this year.
  - A list with search, status and reason filters, and *Record leaving*, which picks a person and then opens the form.
  - A CSV export, and the clearance list editor with the notice periods.
  - Notifications link here with `?exit=<id>`.
- **Exit panel** (`src/components/hr/exit/ExitDetail.tsx`, `ExitSheet`): status and next step, dates, the clearance checklist (tick or mark *not needed*), exit interview answers (HR only), documents, history, and the certificate of service (print).
  - Actions depend on who is looking. HR can accept, change, cancel and reinstate. The staff member can withdraw and take the interview. The supervisor ticks their own items.
  - The same component is used on the Exits page, in My Profile and on the supervisor page.
- **Dialogs** (`src/components/hr/exit/ExitDialogs.tsx`):
  - Record leaving shows what leaving affects (notice, unused leave, people supervised, posts) as the dates change.
  - Also: accept resignation, change details, reason prompt, resign, exit interview.
  - They reuse `FormDialog` and `Field` from `StaffFileDialogs.tsx`.
- **Employee file**: for HR, the overview shows the exit in progress or the date the person left, with a link, or a quiet *Record leaving* button (`StaffExitBanner.tsx`). Status `Terminated` is shown as "Left KCU" here and on HR › Employees, which also has a *Left KCU* status filter.
- **My Profile**: while someone is leaving, a "Leaving KCU" card sits above their file (`MyExitSection.tsx`). Otherwise a small *Resign from KCU* link sits below it.
- **Handover for people leaving** (`/exit-tasks`, `src/screens/hr/pages/ExitTasksPage.tsx`): supervisors open it from the notification. It is not in the menu.
- **HR Dashboard**: a "Leaving (30 days)" card, which links to waiting resignations when there are any.
- Service: `src/services/hr-staff-exit.service.ts` (API `/hr/exits/*`).


### University fit (academic calendar, research, study leave)
- **Leave settings** (`HrLeaveSettingsPage.tsx`): leave types have a *Staff categories* choice; an *Academic calendar* card sets the exam/teaching-week rules, which staff and leave types they cover, the resignation suggestion, and the exam weeks of each current or upcoming semester.
- **Leave request panel** (`LeaveShared.tsx`): for lecturers, "Classes during this leave" shows sessions and how many timetabled lectures have cover, with a link to Cancellations & Substitutions.
- **Employee file** (`StaffFileView.tsx`, `StaffDevelopmentSections.tsx`): highest qualification and research counts on the overview; a *Research* tab (staff add, HR verifies) and a *Study & training* tab (HR records agreements, returns and bonds; hidden from supervisors). `?tab=research|development` opens a tab from notifications on HR › Employees and My Profile.
- **Contracts** (`StaffFileDialogs.tsx`, `HrContractsPage.tsx`): part-time and visiting contracts can pick a semester (fills the dates); grade is a picklist once HR fills *Salary scales* on the Contracts page; *Renew* shows the appraisal, teaching, research and bond facts first.
- **Exit** (`ExitDialogs.tsx`, `MyExitSection.tsx`): the impact panel lists classes, lectures after the last day and service bonds, with *Use this date* for the semester end; the resign dialog suggests the semester end to lecturers.
- Services: `hr-academic.service.ts`, `hr-staff-development.service.ts`.

### Administrative appointments and terms
- **Organisation Structure** (`HrOrganisationPage.tsx`) has two tabs: *Structure* and *Appointments & terms* (`?tab=appointments`, used by reminder notifications).
- **Register** (`components/hr/organisation/AppointmentsRegister.tsx`): filters (Needs attention first, then all current, ending soon, term ended, long acting, no end date, past), search, heads only, Excel export, attach or open the appointment letter, and *Term rules* (HR settings).
- **Dialogs** (`AppointmentTermDialogs.tsx`): *Renew* (next term pre-filled from the day after the current end; asks for a reason past the term limit), *Set term* for rows without an end date, *End* with reason and last day (also used from the chart).
- **Appointment form** (`OrgAppointmentDialog.tsx`): start date defaults to today and the term end follows it (default term length from the rules); *Appointed by*; allowance and notes under *More options*.
- **Employee file / My Profile** (`StaffFileView.tsx`): current roles with term end, a badge when ending or ended, and the letter.
- Service: `hr-appointments.service.ts` (also `termEndFor`, unit-tested in `__tests__/services/hr-appointments-dates.test.ts`).

### Teaching workload
- **Page** `/teaching-workload` (`screens/hr/pages/TeachingWorkloadPage.tsx`, menu *Oversight › Teaching Workload*, permission `academic.workload`). Heads of Department see their department, Deans their school, HR, QA, the Registrar and management the university (scope comes from the API).
- Opens on *Needs attention* (over load, under load, no classes) with a one-line summary; filters by semester, department and status, and search. Each row shows hours a week against the normal range (`components/hr/workload/WorkloadBar.tsx`); clicking a person opens the classes behind the hours (`WorkloadPersonDialog.tsx`). A *By department* table for Deans and management. Excel export (by person and by department) is built in the browser.
- HR (`hr.write`) edits the normal load by rank and the reductions for posts in *Workload rules* (`WorkloadRulesDialog.tsx`), checked before saving.
- **My Profile** shows *Teaching load* for people who teach (`MyTeachingLoadCard.tsx`), with the classes on demand.
- **Assign courses** (Administration › Lecturers) shows the lecturer's load after the ticked changes before saving (`WorkloadImpactNote.tsx`, `POST /hr/workload/preview`). It warns and never blocks.
- HR Reports adds *Teaching Workload Report* (CSV).
- Service: `hr-workload.service.ts`. Tests: `__tests__/services/hr-workload.service.test.ts`, `__tests__/ui/teaching-workload-ui.test.tsx`, nav and sidebar tests.

### Future Domains (Planned)
- **Student Management**: Student records, enrollment, attendance
- **Academic Management**: Courses, classes, timetables
- **Staff Management**: Staff records, performance tracking
- **Administrative**: System settings, user management

## Key Architectural Principles

### 1. Domain-Driven Design (DDD)
- Code organized by business domain (QA, Students, Staff, etc.)
- Each domain has its own types, services, and components
- Clear separation of concerns

### 2. Service Layer Pattern
- All data operations go through service layer
- Services are domain-specific (qa.service.ts, student.service.ts)
- Easy to replace mock data with API calls later

### 3. Feature-Based Components
- Components organized by feature/domain
- Reusable components in `components/ui/`
- Domain-specific components in `features/{domain}/components/`

### 4. Type Safety
- Comprehensive TypeScript types
- Domain-specific types in `types/{domain}.ts`
- Shared types in `types/index.ts`

## Data Flow

```
User Action → Component → Service → (Mock Data / API) → Service → Component → UI Update
```

### Paged tables
Long lists are paged by the server: the page sends `page` and `limit` and the API answers `{ data, total, page, pageSize, totalPages }` (`Paged<T>` in `src/lib/pagination.ts`). The `api` client keeps that envelope intact. Use `usePaging(resetKey)` (`src/hooks/usePaging.ts`) for page state; it goes back to page 1 whenever the filter key changes. Render `TablePagination` (`src/components/ui/table-pagination.tsx`) under the table, and debounce search boxes with `useDebounced`. Paged so far: HR attendance (all tabs), Onboarding, Documents, the Appraisals review queue and All Reviews, HR Employees, and the timekeeper's My Entries.

## Excel Integration

### QA Attendance Records
- **Import**: Supports importing QA records from Excel
- **Export**: Exports reports matching the QA Attendance Record template
- **Format**: Maintains exact template structure for consistency

### Export Features
- Monthly QA reports with summary and detailed records
- Column formatting matching Excel template
- Automatic filename generation

## Authentication & Authorization

### Roles
- **QA**: Quality Assurance staff
- **Lecturer**: Teaching staff
- **Student**: Students
- **Staff**: Administrative staff
- **Management**: Management/executive staff
- **HR**: Human resources
- **Timekeeper**: Records staff check-in and check-out at the attendance desk
- **Admin**: System administrators

The account type (`User.role`) is only a base label. What someone can open comes from **permissions**, built by the API from that base type, extra custom roles, and organisation-chart posts (see the backend README).

### Route and menu protection
- Routes use `requiredPermissions` / `requiredPermissionSets` on `ProtectedRoute` (no `allowedRoles`). Graduation uses `GraduationProtectedRoute`.
- `homePathForUser`, `routeAllowed` and `navAllowed` (`nav-permissions.ts`) decide landing page, routes and menu items from permissions only.
- The sidebar (`AppShell`) is built with `buildNavFromPermissions`: ICT (`admin.console`) and university oversight (`analytics.mgmt_overview`) get organised folders; everyone else gets the same permission-filtered general menu (including Attendance Desk, HR, Graduation, Clinicals when allowed). Extra modules from posts appear under **Additional access**.
- In screens use `usePermissions().can(...)`. Do not gate menus or pages on account-type names.

### Passwords and account security
- When the API answers `403 PASSWORD_CHANGE_REQUIRED`, `src/lib/api.ts` fires `PASSWORD_CHANGE_REQUIRED_EVENT` (`src/lib/auth-events.ts`) and `ProtectedRoute` shows `ForcedPasswordChange` until a new password is set. `applySession` stores the fresh token returned by `/auth/change-password`.
- Password rules for forms come from `src/lib/password-policy.ts`, matching the API.
- Generated temporary passwords (new users, resets, student import, HR new employee) are shown once in `TemporaryCredentialsDialog`, with copy or CSV download.
- Login shows the server's single `INVALID_CREDENTIALS` message for an unknown account, a wrong password and a locked account (it mentions the lockout), so the form cannot reveal who has an account. Deactivated accounts still get their own message, since that needs the right password. "Forgot password?" tells the user to contact HR or ICT until email reset exists.

### Sessions
- `src/lib/session.ts` owns tokens. The access token (15 minutes) is in `localStorage` (`kcu-token`); the refresh token is an httpOnly cookie that scripts cannot read.
- `api.ts` refreshes a token that expires within 30 seconds before sending, and on a `401` calls `POST /auth/refresh` once and retries. If the refresh is refused the session is cleared and the browser goes to `/login`; if the server cannot be reached the session is kept.
- Concurrent refreshes share one request, and a tab that finds a newer token from another tab uses it. After a refresh, `SESSION_REFRESHED_EVENT` updates the user in `AuthContext`.
- Downloads, uploads and blobs that cannot use the JSON client call `authFetch(url, init)` (same refresh and retry). Do not read `kcu-token` directly.
- A sign-in lasts up to 30 days if used at least weekly; after 7 idle days, or 30 days in total, the user signs in again.

### Access administration
- People are created in **HR › Employees** and placed on **Organisation Structure**. Account type is Staff, Lecturer or Timekeeper only; QA and office menus come from the post (for example Quality Assurance). Full flow and first-time HR setup: `docs/user-management-flow.md`.
- `/admin-lecturers`: academic staff. `/admin-administration`: non-teaching staff (Administrative, Support, Clinical), with login email/password update.
- `/admin-administration` (*Administration*): non-teaching people directory plus unlock, reset, and access review. `/admin-users` redirects here.
- `/admin-roles`: **Roles** (position + custom), **Organisation** (head/member role per unit), **Permissions** (create/edit permissions and groups; menu links shown). DB-owned after seed — no startup matrix reset and no Sync UI. New codes ship via Prisma migrations (`permission:migration:generate`).

## Adding New Features

### Step 1: Define Types
Create `src/types/{domain}.ts` with domain-specific types

### Step 2: Create Service
Create `src/services/{domain}.service.ts` with business logic

### Step 3: Create Components
Create `src/features/{domain}/components/` for domain-specific components

### Step 4: Create Screens
Create `src/screens/{domain}/` for page-level components

### Step 5: Add Routes
Update `src/App.tsx` with new routes

## Development Guidelines

1. **Always use TypeScript types** - No `any` types
2. **Follow domain organization** - Keep related code together
3. **Use service layer** - Don't access data directly in components
4. **Maintain Excel compatibility** - When exporting, match existing templates
5. **Write reusable components** - Use `components/ui/` for base components
6. **Document complex logic** - Add comments for business rules

## Future Enhancements

- [ ] API integration layer
- [ ] Database schema design
- [ ] Real-time updates
- [ ] Advanced reporting
- [ ] Mobile responsive improvements
- [ ] Student management Excel integration
- [ ] Multi-tenant support
- [ ] Audit logging

## Technology Stack

- **Frontend**: React 19 + TypeScript
- **Routing**: React Router v7
- **Styling**: Tailwind CSS
- **UI Components**: shadcn/ui (Radix UI)
- **Charts**: Recharts
- **Excel**: xlsx library
- **Build Tool**: Vite
- **Package Manager**: npm
