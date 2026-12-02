import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { StudentChatPage } from './pages/StudentChatPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { useAdminAuth } from './hooks/useAdminAuth';

export function App() {
  const { user, isChecking, isAuthenticated, login, logout } = useAdminAuth();

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<StudentChatPage />} />
        <Route
          path="/admin/login"
          element={
            isAuthenticated ? <Navigate to="/admin" replace /> : <AdminLoginPage onLogin={login} />
          }
        />
        <Route
          path="/admin"
          element={
            isChecking ? (
              <div className="flex h-screen items-center justify-center bg-[#060913] text-slate-400">
                <Loader2 className="h-6 w-6 animate-spin text-blue-400" />
              </div>
            ) : isAuthenticated && user ? (
              <AdminDashboardPage user={user} onLogout={logout} />
            ) : (
              <Navigate to="/admin/login" replace />
            )
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
