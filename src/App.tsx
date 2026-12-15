import { Routes, Route, Navigate } from 'react-router'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import { Toaster } from 'sonner'
import Login from './screens/Login'
import Dashboard from './screens/Dashboard'
import Presence from './screens/Presence'
import StudentHistory from './screens/StudentHistory'
import ManagementStaffPerformance from './screens/ManagementStaffPerformance'
import ManagementStudentPerformance from './screens/ManagementStudentPerformance'
import ManagementLecturerPerformance from './screens/ManagementLecturerPerformance'
import ManagementStudentDetails from './screens/ManagementStudentDetails'
import ManagementDepartments from './screens/ManagementDepartments'
import ManagementOverview from './screens/ManagementOverview'
import ManagementRiskRegister from './screens/ManagementRiskRegister'
import ManagementEnrolmentHealth from './screens/ManagementEnrolmentHealth'
import StudentClasses from './screens/StudentClasses'
import StudentRegistration from './screens/StudentRegistration'
import LecturerPerformance from './screens/LecturerPerformance'
import LecturerCourseAttendance from './screens/LecturerCourseAttendance'
import AdminSchools from './screens/AdminSchools'
import AdminClasses from './screens/AdminClasses'
import AdminSettings from './screens/AdminSettings'
import AdminAuditLog from './screens/AdminAuditLog'
import AdminVenues from './screens/AdminVenues'
import AdminUsers from './screens/AdminUsers'
import AdminCustomRoles from './screens/AdminCustomRoles'
import AdminTimetables from './screens/AdminTimetables'
import AdminCourses from './screens/AdminCourses'
import AdminLecturers from './screens/AdminLecturers'
import AdminAdministrationStaff from './screens/AdminAdministrationStaff'
import AdminStudents from './screens/AdminStudents'
import AdminCalendar from './screens/AdminCalendar'
import AdminStrategicGoals from './screens/AdminStrategicGoals'
import Timetable from './screens/Timetable'
import Reports from './screens/Reports'
import StudentRecords from './screens/StudentRecords'
import LectureRecords from './screens/LectureRecords'
import Cancellations from './screens/Cancellations'
import CurriculumManagement from './screens/CurriculumManagement'
import TimetableBuilder from './screens/TimetableBuilder'
import ClinicalLegacyRedirect from './screens/clinical/ClinicalLegacyRedirect'
import ClinicalSitesPage from './screens/clinical/pages/ClinicalSitesPage'
import ClinicalSiteTeamPage from './screens/clinical/pages/ClinicalSiteTeamPage'
import ClinicalInstructorsPage from './screens/clinical/pages/ClinicalInstructorsPage'
import ClinicalRotationsListPage from './screens/clinical/pages/ClinicalRotationsListPage'
import ClinicalCohortsPage from './screens/clinical/pages/ClinicalCohortsPage'
import ClinicalSessionsPage from './screens/clinical/pages/ClinicalSessionsPage'
import ClinicalAttendancePage from './screens/clinical/pages/ClinicalAttendancePage'
import ClinicalReportsPage from './screens/clinical/pages/ClinicalReportsPage'
import ClinicalProgramPoliciesPage from './screens/clinical/pages/ClinicalProgramPoliciesPage'
import HrDashboardPage from './screens/hr/pages/HrDashboardPage'
import HrEmployeesPage from './screens/hr/pages/HrEmployeesPage'
import HrContractsPage from './screens/hr/pages/HrContractsPage'
import MyProfilePage from './screens/profile/MyProfilePage'
import HrExitsPage from './screens/hr/pages/HrExitsPage'
import ExitTasksPage from './screens/hr/pages/ExitTasksPage'
import HrOrganisationPage from './screens/hr/pages/HrOrganisationPage'
import HrAttendancePage from './screens/hr/pages/HrAttendancePage'
import AttendanceDeskPage from './screens/attendance-desk/AttendanceDeskPage'
import DeskEntriesPage from './screens/attendance-desk/DeskEntriesPage'
import HrOnboardingPage from './screens/hr/pages/HrOnboardingPage'
import HrDocumentsPage from './screens/hr/pages/HrDocumentsPage'
import HrAppraisalsPage from './screens/hr/pages/HrAppraisalsPage'
import HrReportsPage from './screens/hr/pages/HrReportsPage'
import TeachingWorkloadPage from './screens/hr/pages/TeachingWorkloadPage'
import HrLeavePage from './screens/hr/pages/HrLeavePage'
import HrLeaveSettingsPage from './screens/hr/pages/HrLeaveSettingsPage'
import MyLeavePage from './screens/leave/MyLeavePage'
import LeaveApprovalsPage from './screens/leave/LeaveApprovalsPage'
import StaffAppraisal from './screens/StaffAppraisal'
import VcAppraisalsPage from './screens/VcAppraisalsPage'
import GraduationRegistration from './screens/GraduationRegistration'
import StudentInfoCorrection from './screens/StudentInfoCorrection'
import AdminStudentInfoForms from './screens/AdminStudentInfoForms'
import GraduationDashboardPage from './screens/graduation/pages/GraduationDashboardPage'
import GraduationEventPage from './screens/graduation/pages/GraduationEventPage'
import GraduationCommitteesPage, { GraduationCommitteeSlugRedirect } from './screens/graduation/pages/GraduationCommitteesPage'
import GraduationRegistrationsPage from './screens/graduation/pages/GraduationRegistrationsPage'
import GraduationProtectedRoute from './components/graduation/GraduationProtectedRoute'
import { homePathForUser } from './lib/clinical-access'
import { hasAnyPermission, routeAllowed, routeGuardProps } from './lib/nav-permissions'

// Public route wrapper for login
function PublicRoute({ children }: { children: React.ReactNode }) {
	const { isAuthenticated, user } = useAuth()
	
	if (isAuthenticated) {
		return <Navigate to={homePathForUser(user?.permissions)} replace />
	}
	
	return <>{children}</>
}

function GraduationDashboardGate() {
	const { user } = useAuth()
	const permissions = user?.permissions ?? []
	if (!routeAllowed(permissions, '/dashboard') || hasAnyPermission(permissions, ['admin.console'])) {
		return <Navigate to={homePathForUser(permissions)} replace />
	}
	return <Dashboard />
}

function DefaultRedirect() {
	const { isAuthenticated, user } = useAuth()
	if (!isAuthenticated) {
		return <Navigate to="/login" replace />
	}
	return <Navigate to={homePathForUser(user?.permissions)} replace />
}

function AppRoutes() {
	return (
		<Routes>
			{/* Public Routes */}
			<Route 
				path="/login" 
				element={
					<PublicRoute>
						<Login />
					</PublicRoute>
				} 
			/>
			<Route path="/graduation-registration" element={<GraduationRegistration />} />
			<Route path="/student-info-correction" element={<StudentInfoCorrection />} />
			
			{/* Protected Routes - All users */}
			<Route 
				path="/dashboard" 
				element={
					<ProtectedRoute {...routeGuardProps('/dashboard')}>
						<GraduationDashboardGate />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/presence" 
				element={
					<ProtectedRoute {...routeGuardProps('/presence')}>
						<Presence />
					</ProtectedRoute>
				} 
			/>
			
			{/* Student Routes */}
			<Route 
				path="/student-classes" 
				element={
					<ProtectedRoute {...routeGuardProps('/student-classes')}>
						<StudentClasses />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/student-registration" 
				element={
					<ProtectedRoute {...routeGuardProps('/student-registration')}>
						<StudentRegistration />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/student-history" 
				element={
					<ProtectedRoute {...routeGuardProps('/student-history')}>
						<StudentHistory />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/student-records" 
				element={
					<ProtectedRoute {...routeGuardProps('/student-records')}>
						<StudentRecords />
					</ProtectedRoute>
				} 
			/>
			
			{/* Timetable Routes */}
			<Route 
				path="/timetable" 
				element={
					<ProtectedRoute {...routeGuardProps('/timetable')}>
						<Timetable />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/lecturer-performance" 
				element={
					<ProtectedRoute {...routeGuardProps('/lecturer-performance')}>
						<LecturerPerformance />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/lecturer-course-attendance" 
				element={
					<ProtectedRoute {...routeGuardProps('/lecturer-course-attendance')}>
						<LecturerCourseAttendance />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/cancellations" 
				element={
					<ProtectedRoute {...routeGuardProps('/cancellations')}>
						<Cancellations />
					</ProtectedRoute>
				} 
			/>
			
			{/* Management Routes */}
			<Route 
				path="/management-overview" 
				element={
					<ProtectedRoute {...routeGuardProps('/management-overview')}>
						<ManagementOverview />
					</ProtectedRoute>
				} 
			/>
			<Route
				path="/management-risk"
				element={
					<ProtectedRoute {...routeGuardProps('/management-risk')}>
						<ManagementRiskRegister />
					</ProtectedRoute>
				}
			/>
			<Route
				path="/management-enrolment"
				element={
					<ProtectedRoute {...routeGuardProps('/management-enrolment')}>
						<ManagementEnrolmentHealth />
					</ProtectedRoute>
				}
			/>
			<Route 
				path="/management-departments" 
				element={
					<ProtectedRoute {...routeGuardProps('/management-departments')}>
						<ManagementDepartments />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/management-staff-performance" 
				element={
					<ProtectedRoute {...routeGuardProps('/management-staff-performance')}>
						<ManagementStaffPerformance />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/management-student-performance" 
				element={
					<ProtectedRoute {...routeGuardProps('/management-student-performance')}>
						<ManagementStudentPerformance />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/management-lecturer-performance" 
				element={
					<ProtectedRoute {...routeGuardProps('/management-lecturer-performance')}>
						<ManagementLecturerPerformance />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/management-student-details" 
				element={
					<ProtectedRoute {...routeGuardProps('/management-student-details')}>
						<ManagementStudentDetails />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/curriculum-management" 
				element={
					<ProtectedRoute {...routeGuardProps('/curriculum-management')}>
						<CurriculumManagement />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/timetable-builder" 
				element={
					<ProtectedRoute {...routeGuardProps('/timetable-builder')}>
						<TimetableBuilder />
					</ProtectedRoute>
				} 
			/>
			<Route path="/clinical-rotations" element={<ProtectedRoute {...routeGuardProps('/clinical-rotations')}><ClinicalLegacyRedirect /></ProtectedRoute>} />
			<Route path="/clinical/sites" element={<ProtectedRoute {...routeGuardProps('/clinical/sites')}><ClinicalSitesPage /></ProtectedRoute>} />
			<Route path="/clinical/site-team" element={<ProtectedRoute {...routeGuardProps('/clinical/site-team')}><ClinicalSiteTeamPage /></ProtectedRoute>} />
			<Route path="/clinical/instructors" element={<ProtectedRoute {...routeGuardProps('/clinical/instructors')}><ClinicalInstructorsPage /></ProtectedRoute>} />
			<Route path="/clinical/cohorts" element={<ProtectedRoute {...routeGuardProps('/clinical/cohorts')}><ClinicalCohortsPage /></ProtectedRoute>} />
			<Route path="/clinical/rotations" element={<ProtectedRoute {...routeGuardProps('/clinical/rotations')}><ClinicalRotationsListPage /></ProtectedRoute>} />
			<Route path="/clinical/sessions" element={<ProtectedRoute {...routeGuardProps('/clinical/sessions')}><ClinicalSessionsPage /></ProtectedRoute>} />
			<Route path="/clinical/attendance" element={<ProtectedRoute {...routeGuardProps('/clinical/attendance')}><ClinicalAttendancePage /></ProtectedRoute>} />
			<Route path="/clinical/reports" element={<ProtectedRoute {...routeGuardProps('/clinical/reports')}><ClinicalReportsPage /></ProtectedRoute>} />
			<Route path="/clinical/policies" element={<ProtectedRoute {...routeGuardProps('/clinical/policies')}><ClinicalProgramPoliciesPage /></ProtectedRoute>} />

			<Route path="/hr/dashboard" element={<ProtectedRoute {...routeGuardProps('/hr/dashboard')}><HrDashboardPage /></ProtectedRoute>} />
			<Route path="/hr/employees" element={<ProtectedRoute {...routeGuardProps('/hr/employees')}><HrEmployeesPage /></ProtectedRoute>} />
			<Route path="/hr/contracts" element={<ProtectedRoute {...routeGuardProps('/hr/contracts')}><HrContractsPage /></ProtectedRoute>} />
			<Route path="/my-profile" element={<ProtectedRoute {...routeGuardProps('/my-profile')}><MyProfilePage /></ProtectedRoute>} />
			<Route path="/hr/exits" element={<ProtectedRoute {...routeGuardProps('/hr/exits')}><HrExitsPage /></ProtectedRoute>} />
			<Route path="/exit-tasks" element={<ProtectedRoute {...routeGuardProps('/exit-tasks')}><ExitTasksPage /></ProtectedRoute>} />
			<Route path="/hr/organisation" element={<ProtectedRoute {...routeGuardProps('/hr/organisation')}><HrOrganisationPage /></ProtectedRoute>} />
			<Route path="/hr/attendance" element={<ProtectedRoute {...routeGuardProps('/hr/attendance')}><HrAttendancePage /></ProtectedRoute>} />
			<Route path="/attendance-desk" element={<ProtectedRoute {...routeGuardProps('/attendance-desk')}><AttendanceDeskPage /></ProtectedRoute>} />
			<Route path="/attendance-entries" element={<ProtectedRoute {...routeGuardProps('/attendance-entries')}><DeskEntriesPage /></ProtectedRoute>} />
			<Route path="/hr/onboarding" element={<ProtectedRoute {...routeGuardProps('/hr/onboarding')}><HrOnboardingPage /></ProtectedRoute>} />
			<Route path="/hr/documents" element={<ProtectedRoute {...routeGuardProps('/hr/documents')}><HrDocumentsPage /></ProtectedRoute>} />
			<Route path="/hr/appraisals" element={<ProtectedRoute {...routeGuardProps('/hr/appraisals')}><HrAppraisalsPage /></ProtectedRoute>} />
			<Route path="/hr/reports" element={<ProtectedRoute {...routeGuardProps('/hr/reports')}><HrReportsPage /></ProtectedRoute>} />
			<Route path="/teaching-workload" element={<ProtectedRoute {...routeGuardProps('/teaching-workload')}><TeachingWorkloadPage /></ProtectedRoute>} />
			<Route path="/hr/leave" element={<ProtectedRoute {...routeGuardProps('/hr/leave')}><HrLeavePage /></ProtectedRoute>} />
			<Route path="/hr/leave-settings" element={<ProtectedRoute {...routeGuardProps('/hr/leave-settings')}><HrLeaveSettingsPage /></ProtectedRoute>} />
			<Route path="/my-leave" element={<ProtectedRoute {...routeGuardProps('/my-leave')}><MyLeavePage /></ProtectedRoute>} />
			<Route path="/leave-approvals" element={<ProtectedRoute {...routeGuardProps('/leave-approvals')}><LeaveApprovalsPage /></ProtectedRoute>} />
			<Route path="/staff-appraisal" element={<ProtectedRoute {...routeGuardProps('/staff-appraisal')}><StaffAppraisal /></ProtectedRoute>} />
			<Route path="/appraisals/vc" element={<ProtectedRoute {...routeGuardProps('/appraisals/vc')}><VcAppraisalsPage /></ProtectedRoute>} />
			
			{/* Admin Routes */}
			<Route 
				path="/admin-students" 
				element={
					<ProtectedRoute {...routeGuardProps('/admin-students')}>
						<AdminStudents />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/admin-student-info-forms" 
				element={
					<ProtectedRoute {...routeGuardProps('/admin-student-info-forms')}>
						<AdminStudentInfoForms />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/admin-lecturers" 
				element={
					<ProtectedRoute {...routeGuardProps('/admin-lecturers')}>
						<AdminLecturers />
					</ProtectedRoute>
				} 
			/>
			<Route
				path="/admin-administration"
				element={
					<ProtectedRoute {...routeGuardProps('/admin-administration')}>
						<AdminAdministrationStaff />
					</ProtectedRoute>
				}
			/>
			<Route 
				path="/admin-courses" 
				element={
					<ProtectedRoute {...routeGuardProps('/admin-courses')}>
						<AdminCourses />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/admin-classes" 
				element={
					<ProtectedRoute {...routeGuardProps('/admin-classes')}>
						<AdminClasses />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/admin-timetables" 
				element={
					<ProtectedRoute {...routeGuardProps('/admin-timetables')}>
						<AdminTimetables />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/admin-schools" 
				element={
					<ProtectedRoute {...routeGuardProps('/admin-schools')}>
						<AdminSchools />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/admin-venues" 
				element={
					<ProtectedRoute {...routeGuardProps('/admin-venues')}>
						<AdminVenues />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/admin-users" 
				element={
					<ProtectedRoute {...routeGuardProps('/admin-users')}>
						<AdminUsers />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/admin-roles" 
				element={
					<ProtectedRoute {...routeGuardProps('/admin-roles')}>
						<AdminCustomRoles />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/admin-settings" 
				element={
					<ProtectedRoute {...routeGuardProps('/admin-settings')}>
						<AdminSettings />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/admin-calendar" 
				element={
					<ProtectedRoute {...routeGuardProps('/admin-calendar')}>
						<AdminCalendar />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/admin-strategic-goals" 
				element={
					<ProtectedRoute {...routeGuardProps('/admin-strategic-goals')}>
						<AdminStrategicGoals />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/admin-audit-log" 
				element={
					<ProtectedRoute {...routeGuardProps('/admin-audit-log')}>
						<AdminAuditLog />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/admin-graduation-registrations" 
				element={<Navigate to="/graduation/registrations" replace />}
			/>

			<Route path="/graduation" element={<Navigate to="/graduation/dashboard" replace />} />
			<Route
				path="/graduation/dashboard"
				element={
					<GraduationProtectedRoute path="/graduation/dashboard">
						<GraduationDashboardPage />
					</GraduationProtectedRoute>
				}
			/>
			<Route
				path="/graduation/event"
				element={
					<GraduationProtectedRoute path="/graduation/event" requireManage>
						<GraduationEventPage />
					</GraduationProtectedRoute>
				}
			/>
			<Route
				path="/graduation/committees"
				element={
					<GraduationProtectedRoute path="/graduation/committees">
						<GraduationCommitteesPage />
					</GraduationProtectedRoute>
				}
			/>
			<Route
				path="/graduation/committees/:slug"
				element={
					<GraduationProtectedRoute path="/graduation/committees">
						<GraduationCommitteeSlugRedirect />
					</GraduationProtectedRoute>
				}
			/>
			<Route
				path="/graduation/registrations"
				element={
					<GraduationProtectedRoute path="/graduation/registrations" requireRegistrations>
						<GraduationRegistrationsPage />
					</GraduationProtectedRoute>
				}
			/>
			
			{/* QA Routes */}
			<Route 
				path="/lecture-records" 
				element={
					<ProtectedRoute {...routeGuardProps('/lecture-records')}>
						<LectureRecords />
					</ProtectedRoute>
				} 
			/>
			<Route 
				path="/reports" 
				element={
					<ProtectedRoute {...routeGuardProps('/reports')}>
						<Reports />
					</ProtectedRoute>
				} 
			/>
			
			{/* Root redirect */}
			<Route path="/" element={<Navigate to="/login" replace />} />
			
			{/* Catch all - redirect to dashboard if authenticated, otherwise login */}
			<Route path="*" element={<DefaultRedirect />} />
		</Routes>
	)
}

export default function App() {
	return (
		<AuthProvider>
			<AppRoutes />
			<Toaster position="top-right" richColors />
		</AuthProvider>
	)
}
