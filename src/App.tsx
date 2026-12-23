import { lazy, Suspense } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './lib/auth';
import { AppShell } from './components/AppShell';
import { SignInPage } from './pages/SignIn';
import { JoinInvitePage } from './pages/JoinInvite';
import { Design } from './pages/Pages';
import { Home } from './pages/Home';
import { TripsPage } from './pages/Trips';
import { TripFormPage } from './pages/TripForm';
import { TripManagePage } from './pages/TripManage';
import { ExpenseFormPage } from './pages/ExpenseForm';
import { MoneyFormPage } from './pages/MoneyForm';
import { HistoryPage } from './pages/History';
import { SettlePage } from './pages/Settle';
import { ProfilePage } from './pages/Profile';

const ReportsPage = lazy(() => import('./pages/Reports').then((m) => ({ default: m.ReportsPage })));

function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <SignInPage />;
  return <>{children}</>;
}

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="join/:token" element={<AuthGate><JoinInvitePage /></AuthGate>} />
        <Route element={<AuthGate><AppShell /></AuthGate>}>
          <Route index element={<Home />} />
          <Route path="history" element={<HistoryPage />} />
          <Route path="settle" element={<SettlePage />} />
          <Route path="reports" element={<Suspense fallback={null}><ReportsPage /></Suspense>} />
          <Route path="trips" element={<TripsPage />} />
          <Route path="trips/new" element={<TripFormPage />} />
          <Route path="trips/:id/edit" element={<TripFormPage />} />
          <Route path="trip" element={<TripManagePage />} />
          <Route path="add" element={<ExpenseFormPage />} />
          <Route path="expense/:id/edit" element={<ExpenseFormPage />} />
          <Route path="received" element={<MoneyFormPage kind="contribution" />} />
          <Route path="payout" element={<MoneyFormPage kind="payout" />} />
          <Route path="payout/:id/edit" element={<MoneyFormPage kind="payout" />} />
          <Route path="received/:id/edit" element={<MoneyFormPage kind="contribution" />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="design" element={<Design />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
