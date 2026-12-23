import { lazy, Suspense } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { Design } from './pages/Pages';
import { Home } from './pages/Home';
import { TripsPage } from './pages/Trips';
import { TripFormPage } from './pages/TripForm';
import { TripManagePage } from './pages/TripManage';
import { ExpenseFormPage } from './pages/ExpenseForm';
import { MoneyFormPage } from './pages/MoneyForm';
import { HistoryPage } from './pages/History';
import { SettlePage } from './pages/Settle';

// Charts and PDF code load only when Reports is opened.
const ReportsPage = lazy(() => import('./pages/Reports').then((m) => ({ default: m.ReportsPage })));

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<AppShell />}>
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
          <Route path="design" element={<Design />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
