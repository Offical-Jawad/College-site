import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ToastProvider } from './components/Toast'
import StitchEffectsController from './components/StitchEffects'
import Layout from './components/Layout'

import './pages/ggcc-enhancements.css'

const Landing = lazy(() => import('./pages/Landing'))
const Login = lazy(() => import('./pages/Login'))
const Register = lazy(() => import('./pages/Register'))
const OnlineAdmission = lazy(() => import('./pages/OnlineAdmission'))
const Privacy = lazy(() => import('./pages/Privacy'))
const Support = lazy(() => import('./pages/Support'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Students = lazy(() => import('./pages/Students'))
const Admissions = lazy(() => import('./pages/Admissions'))
const UsersPage = lazy(() => import('./pages/UsersPage'))
const Classes = lazy(() => import('./pages/Classes'))
const Attendance = lazy(() => import('./pages/Attendance'))
const AttendanceRecords = lazy(() => import('./pages/AttendanceRecords'))
const Notices = lazy(() => import('./pages/Notices'))
const Timetable = lazy(() => import('./pages/Timetable'))
const Exams = lazy(() => import('./pages/Exams'))
const Results = lazy(() => import('./pages/Results'))
const Fees = lazy(() => import('./pages/Fees'))
const Assignments = lazy(() => import('./pages/Assignments'))
const Reports = lazy(() => import('./pages/Reports'))
const RolesPermissions = lazy(() => import('./pages/RolesPermissions'))
const SecurityAudit = lazy(() => import('./pages/SecurityAudit'))
const SystemSettings = lazy(() => import('./pages/SystemSettings'))
const Profile = lazy(() => import('./pages/Profile'))

function RouteFallback() {
  return (
    <div className="min-h-[45vh] flex items-center justify-center">
      <div className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-white border border-slate-200 shadow-sm text-sm font-semibold text-[#061B35]">
        <span className="h-4 w-4 rounded-full border-2 border-[#061B35] border-t-transparent animate-spin" />
        Loading module...
      </div>
    </div>
  )
}

function Protected({ children }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  return children
}

function RequireAccess({ roles, moduleKey, children }) {
  const { user, can } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (roles && !roles.includes(user.role)) return <Navigate to="/app" replace />
  if (moduleKey && !can(moduleKey, 'view')) return <Navigate to="/app" replace />
  return children
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <StitchEffectsController />
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/admissions" element={<OnlineAdmission />} />
            <Route path="/signup" element={<Register />} />
            <Route path="/student-register" element={<Register />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/support" element={<Support />} />
            <Route path="/app" element={<Protected><Layout /></Protected>}>
              <Route index element={<Dashboard />} />
              <Route path="students" element={<RequireAccess roles={['admin', 'teacher', 'staff']} moduleKey="students"><Students /></RequireAccess>} />
              <Route path="admissions" element={<RequireAccess roles={['admin', 'staff']} moduleKey="admissions"><Admissions /></RequireAccess>} />
              <Route path="users" element={<RequireAccess roles={['admin', 'staff']} moduleKey="teachers"><UsersPage /></RequireAccess>} />
              <Route path="classes" element={<RequireAccess roles={['admin', 'teacher', 'staff']} moduleKey="classes"><Classes /></RequireAccess>} />
              <Route path="attendance" element={<RequireAccess moduleKey="attendance"><Attendance /></RequireAccess>} />
              <Route path="attendance-records" element={<RequireAccess moduleKey="attendance"><AttendanceRecords /></RequireAccess>} />
              <Route path="notices" element={<RequireAccess moduleKey="notices"><Notices /></RequireAccess>} />
              <Route path="timetable" element={<RequireAccess moduleKey="timetable"><Timetable /></RequireAccess>} />
              <Route path="exams" element={<RequireAccess moduleKey="exams"><Exams /></RequireAccess>} />
              <Route path="results" element={<RequireAccess moduleKey="results"><Results /></RequireAccess>} />
              <Route path="fees" element={<RequireAccess roles={['admin', 'staff', 'student']} moduleKey="fees"><Fees /></RequireAccess>} />
              <Route path="assignments" element={<RequireAccess moduleKey="assignments"><Assignments /></RequireAccess>} />
              <Route path="reports" element={<RequireAccess roles={['admin', 'teacher', 'staff']} moduleKey="reports"><Reports /></RequireAccess>} />
              <Route path="roles" element={<RequireAccess roles={['admin']} moduleKey="users_roles"><RolesPermissions /></RequireAccess>} />
              <Route path="security" element={<RequireAccess roles={['admin']} moduleKey="users_roles"><SecurityAudit /></RequireAccess>} />
              <Route path="settings" element={<SystemSettings />} />
              <Route path="profile" element={<Profile />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </ToastProvider>
    </AuthProvider>
  )
}
