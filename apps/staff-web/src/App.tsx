import Knowledge from './pages/Knowledge';
import { Navigate, Route, Routes } from 'react-router';
import { RequireRole, RequireStaff } from './auth';
import Layout from './components/Layout';
import Login from './pages/Login';
import Menu from './pages/Menu';
import Reports from './pages/Reports';
import Placeholder from './pages/Placeholder';
import Queue from './pages/Queue';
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
        <Route
          path="/kitchen"
          element={
            <RequireRole roles={['KITCHEN', 'RECEPTION', 'MANAGER']}>
              <Queue department="KITCHEN" />
            </RequireRole>
          }
        />
        <Route
          path="/menu"
          element={
            <RequireRole roles={['MANAGER', 'RECEPTION']}>
              <Menu />
            </RequireRole>
          }
        />
        <Route
          path="/housekeeping"
          element={
            <RequireRole roles={['HOUSEKEEPING', 'RECEPTION', 'MANAGER']}>
              <Queue department="HOUSEKEEPING" />
            </RequireRole>
          }
        />
        <Route path="/knowledge" element={<RequireRole roles={['MANAGER']}><Knowledge /></RequireRole>} />
        <Route
          path="/analytics"
          element={
            <RequireRole roles={['MANAGER']}>
              <Reports />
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
