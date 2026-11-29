import PaymentsWorkspace from './finance/PaymentsWorkspace';
import { useStaffFocus } from './workModes/staffFocus';
import { isFinanceWorkspace } from './finance/financeScope';
import { WorkModeProvider } from './workModes/WorkModeContext';
import React, { lazy, useEffect } from 'react';
import { BrowserRouter as Router, Route, Routes, useLocation } from 'react-router-dom';
import AppleLayout from './components/AppleLayout';
import { Login } from './components/Login/Login';
import { ForgotPassword } from './components/Login/ForgotPassword';
import { ResetPassword } from './components/Login/ResetPassword';
import ContractRedirectPage from './components/ContractRedirectPage';
import { AuthProvider, useAuth } from './context/AuthContext';
import { preloaderService } from './services/preloader';
import ApiErrorHandler from './components/ApiErrorHandler';
import DebugOverlay from './components/DebugOverlay';
import { installNativeDialogReplacement } from './utils/nativeDialogReplacement';
import './App.css';
import './styles/apple.css';
import './styles/animations.css';
import './styles/workspace.css';

import RouteContentBoundary from './components/RouteContentBoundary';
import { ErrorBoundary } from './components/ErrorBoundary';

const MedicalReviewAccessPage = lazy(() => import('./components/MedicalReviewAccessPage'));
const MedicalReviewPublicPage = lazy(() => import('./components/MedicalReviewPublicPage'));
const MedicalReviewQuickAccessPage = lazy(() => import('./components/MedicalReviewQuickAccessPage'));

installNativeDialogReplacement();

function AppContent() {
  const { isAuthenticated, user, loading } = useAuth();
  const financeFocus = useStaffFocus(user);
  const location = useLocation();
  const isPublicMedicalReviewRoute = location.pathname.startsWith('/medical-review-access/')
    || location.pathname.startsWith('/medical/review-link/')
    || location.pathname.startsWith('/medical-reviews/mrr-')
    || /^\/medical-reviews\/[a-z][a-z-]*\/mrr-\d+\/[^/]+\/?$/.test(location.pathname)
    || location.pathname.startsWith('/clients/contracts/jotform/link/');
  const isPublicPasswordRoute = location.pathname === '/users/forgot-password'
    || location.pathname === '/users/forgot-pasword'
    || location.pathname.startsWith('/users/change-password/');

  // Preload essential data when user is authenticated (non-blocking)
  useEffect(() => {
    if (isAuthenticated) {
      // Packet/MRR link sessions are deliberately scoped and cannot call the
      // normal application preload endpoints. Skipping preload prevents a
      // harmless 403 from a global request being shown as an access-denied
      // popup while the packet itself is loading.
      if (isFinanceWorkspace()) return;
      if (String(user?.accessType || '').startsWith('medical_review_')) return;
      // In development, disable preloading for faster page loads
      if (process.env.NODE_ENV === 'development') {
        console.log('🚀 Preloading disabled in development for faster loading');
        return;
      }
      // Start preloading in background without blocking UI
      preloaderService.preloadEssentialData().catch(console.error);
    }
  }, [isAuthenticated, user?.accessType]);

  if (loading) {
    return <div className="loading">Loading...</div>;
  }

  // Medical access links must exchange their token outside the authenticated layout.
  // Otherwise a previously selected admin app mode can redirect and unmount the exchange page.
  if (isPublicMedicalReviewRoute || (!isAuthenticated && isPublicPasswordRoute)) {
    return (
      <RouteContentBoundary>
      <Routes>
        <Route path="/medical-review-access/:token/:label" element={<MedicalReviewAccessPage />} />
        <Route path="/medical-review-access/:token" element={<MedicalReviewAccessPage />} />
        <Route path="/medical/review-link/:token" element={<MedicalReviewPublicPage />} />
<Route path="/medical-reviews/:reviewType/:reviewLabel/:token" element={<div className="quick-review-route"><MedicalReviewQuickAccessPage /></div>} />
        <Route path="/medical-reviews/:reviewLabel/:token" element={<div className="quick-review-route"><MedicalReviewQuickAccessPage /></div>} />
        <Route path="/clients/contracts/jotform/link/:bookingId" element={<ContractRedirectPage />} />
        <Route path="/users/forgot-password" element={<ForgotPassword />} />
        <Route path="/users/forgot-pasword" element={<ForgotPassword />} />
        <Route path="/users/change-password/:token" element={<ResetPassword />} />
      </Routes>
      </RouteContentBoundary>
    );
  }

  if (!isAuthenticated) {
    return <Login />;
  }

  if (user?.role === 'staff' || (user?.role === 'admin' && financeFocus.mode === 'payments')) return <PaymentsWorkspace/>;
  return (
    <>
      <AppleLayout />
      <DebugOverlay />
    </>
  );
}

function App() {
  return (
    <div className="App">
      <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ErrorBoundary title="Something went wrong" message="An unexpected error occurred. Reload the page to try again; if it keeps happening, contact support.">
          <AuthProvider>
            <WorkModeProvider><ApiErrorHandler>
              <AppContent />
            </ApiErrorHandler></WorkModeProvider>
          </AuthProvider>
        </ErrorBoundary>
      </Router>
    </div>
  );
}

export default App;
