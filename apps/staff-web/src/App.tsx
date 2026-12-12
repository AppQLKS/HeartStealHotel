import { Navigate, Route, Routes } from 'react-router';
import { RequireRole, RequireStaff } from './auth';
import Layout from './components/Layout';
import Login from './pages/Login';
import Menu from './pages/Menu';
import Placeholder from './pages/Placeholder';
import Rooms from './pages/Rooms';
import StaffAccounts from './pages/StaffAccounts';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        element={
          <RequireStaff>
            <Layout />
          </RequireStaff>
        }
      >
        <Route index element={<Navigate to="/rooms" replace />} />
        {/* Các màn hình dưới đây được chuyển ở các phần sau */}
        <Route path="/rooms" element={<Rooms />} />
        <Route path="/kitchen" element={<Placeholder titleKey="nav.kitchen" part="feature/room-service" />} />
        <Route
          path="/menu"
          element={
            <RequireRole roles={['MANAGER', 'RECEPTION']}>
              <Menu />
            </RequireRole>
          }
        />
        <Route path="/housekeeping" element={<Placeholder titleKey="nav.housekeeping" part="feature/housekeeping-dispatch" />} />
        <Route path="/knowledge" element={<Placeholder titleKey="nav.knowledge" part="feature/ai-chatbot" />} />
        <Route
          path="/analytics"
          element={
            <RequireRole roles={['MANAGER']}>
              <Placeholder titleKey="nav.analytics" part="feature/reports" />
            </RequireRole>
          }
        />
        <Route
          path="/staff"
          element={
            <RequireRole roles={['MANAGER']}>
              <StaffAccounts />
            </RequireRole>
          }
        />
        <Route path="*" element={<Placeholder titleKey="page.notFound" />} />
      </Route>
    </Routes>
  );
}
