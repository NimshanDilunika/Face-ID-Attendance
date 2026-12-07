import { useState } from 'react';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './context/useAuth';
import Navbar from './components/Navbar';
import Login from './components/Login';
import AttendancePunch from './components/AttendancePunch';
import MyAttendanceHistory from './components/MyAttendanceHistory';
import DeptHeadApprovals from './components/DeptHeadApprovals';
import EmployeeRegistration from './components/EmployeeRegistration';
import AdminSettings from './components/AdminSettings';

function MainApp() {
  const { isAuthenticated, user } = useAuth();
  const [activeTab, setActiveTab] = useState('punch');

  if (!isAuthenticated) {
    return <Login />;
  }

  const role = user?.role;
  const allowedTabs = new Set(['punch', 'history']);
  if (role === 'DEPT_HEAD' || role === 'ADMIN') allowedTabs.add('approvals');
  if (role === 'HR_MANAGER' || role === 'ADMIN') allowedTabs.add('register');
  if (role === 'ADMIN') allowedTabs.add('admin');
  const currentTab = allowedTabs.has(activeTab) ? activeTab : 'punch';

  return (
    <div className="min-h-screen bg-slate-100">
      <Navbar activeTab={currentTab} setActiveTab={setActiveTab} />
      <main className="p-4 sm:p-6">
        {currentTab === 'punch' && <AttendancePunch onNavigate={setActiveTab} />}
        {currentTab === 'history' && <MyAttendanceHistory />}
        {currentTab === 'approvals' && <DeptHeadApprovals />}
        {currentTab === 'register' && <EmployeeRegistration />}
        {currentTab === 'admin' && <AdminSettings />}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainApp />
    </AuthProvider>
  );
}
