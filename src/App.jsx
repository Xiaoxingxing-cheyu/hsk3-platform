/**
 * Application routes and role guard.
 *
 * Guard order matters:
 *   missing env -> setup screen
 *   booting     -> loading
 *   blocked     -> device limit screen (no course data is readable: RLS)
 *   anonymous   -> login
 *   wrong role  -> redirect to the correct home
 */
import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { env } from './config/env.js'
import { useAuth } from './features/auth/AuthProvider.jsx'
import { AppShell } from './components/dashboard/AppShell.jsx'
import { LoadingScreen } from './components/common/States.jsx'

import { LoginPage } from './pages/Login/LoginPage.jsx'
import { DeviceLimitPage } from './pages/Login/DeviceLimitPage.jsx'
import { LoginErrorPage } from './pages/Login/LoginErrorPage.jsx'
import { SetupRequiredPage } from './pages/Login/SetupRequiredPage.jsx'
import { NotFound } from './pages/NotFound.jsx'

import { StudentHome } from './pages/Student/StudentHome.jsx'
import { CoursesPage } from './pages/Student/CoursesPage.jsx'
import { CourseDetailPage } from './pages/Student/CourseDetailPage.jsx'
import { LessonPage } from './pages/Student/LessonPage.jsx'
import { PreviewPage } from './pages/Student/PreviewPage.jsx'
import { VideoPage } from './pages/Student/VideoPage.jsx'
import { ReviewPage } from './pages/Student/ReviewPage.jsx'
import { ExamPage } from './pages/Student/ExamPage.jsx'
import { GradesPage } from './pages/Student/GradesPage.jsx'
import { AttemptDetailPage } from './pages/Student/AttemptDetailPage.jsx'
import { ProfilePage } from './pages/Student/ProfilePage.jsx'

import { TeacherHome } from './pages/Teacher/TeacherHome.jsx'
import { StudentsPage } from './pages/Teacher/StudentsPage.jsx'
import { CreateStudentPage } from './pages/Teacher/CreateStudentPage.jsx'
import { TeacherCoursesPage } from './pages/Teacher/TeacherCoursesPage.jsx'
import { AssignmentsPage } from './pages/Teacher/AssignmentsPage.jsx'
import { ProgressPage } from './pages/Teacher/ProgressPage.jsx'
import { TeacherGradesPage } from './pages/Teacher/TeacherGradesPage.jsx'
import { DevicesPage } from './pages/Teacher/DevicesPage.jsx'

function RequireRole({ role }) {
  const auth = useAuth()

  if (!env.isConfigured) return <SetupRequiredPage />
  if (auth.status === 'config-missing') return <SetupRequiredPage />
  if (auth.status === 'boot') return <LoadingScreen ru="Загружаем профиль…" zh="正在加载用户资料…" />
  if (auth.status === 'blocked') return <DeviceLimitPage blocked={auth.blocked} />
  if (auth.status === 'error') return <LoginErrorPage message={auth.error} />
  if (auth.status !== 'ready') return <Navigate to="/login" replace />

  if (role && auth.role !== role) {
    return <Navigate to={auth.role === 'teacher' ? '/teacher' : '/student'} replace />
  }
  return <Outlet />
}

function HomeRedirect() {
  const auth = useAuth()
  if (!env.isConfigured || auth.status === 'config-missing') return <SetupRequiredPage />
  if (auth.status === 'blocked') return <DeviceLimitPage blocked={auth.blocked} />
  if (auth.status !== 'ready') return <Navigate to="/login" replace />
  return <Navigate to={auth.role === 'teacher' ? '/teacher' : '/student'} replace />
}

export default function App() {
  return (
    <Routes>
      {/* public */}
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/setup" element={<SetupRequiredPage />} />
      <Route path="/device-limit" element={<DeviceLimitPage blocked={null} />} />

      {/* student: full-screen learning modules (no nav shell) */}
      <Route element={<RequireRole role="student" />}>
        <Route path="/student/lessons/:lessonId/preview" element={<PreviewPage />} />
        <Route path="/student/lessons/:lessonId/review" element={<ReviewPage />} />
        <Route path="/student/lessons/:lessonId/exam" element={<ExamPage />} />
      </Route>

      {/* student: dashboard shell */}
      <Route element={<RequireRole role="student" />}>
        <Route path="/student" element={<AppShell />}>
          <Route index element={<StudentHome />} />
          <Route path="courses" element={<CoursesPage />} />
          <Route path="courses/:courseId" element={<CourseDetailPage />} />
          <Route path="lessons/:lessonId" element={<LessonPage />} />
          <Route path="lessons/:lessonId/video" element={<VideoPage />} />
          <Route path="grades" element={<GradesPage />} />
          <Route path="grades/:attemptId" element={<AttemptDetailPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>
      </Route>

      {/* teacher */}
      <Route element={<RequireRole role="teacher" />}>
        <Route path="/teacher" element={<AppShell />}>
          <Route index element={<TeacherHome />} />
          <Route path="students" element={<StudentsPage />} />
          <Route path="students/new" element={<CreateStudentPage />} />
          <Route path="courses" element={<TeacherCoursesPage />} />
          <Route path="assignments" element={<AssignmentsPage />} />
          <Route path="progress" element={<ProgressPage />} />
          <Route path="grades" element={<TeacherGradesPage />} />
          <Route path="devices" element={<DevicesPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
