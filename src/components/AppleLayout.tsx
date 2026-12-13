import StaffFocusHome from '../workModes/StaffFocusHome';
import { useStaffFocus, staffFocusModes } from '../workModes/staffFocus';
import BookingSettingsHome from './BookingSettingsHome';
import { useWorkMode } from '../workModes/WorkModeContext';
import WorkModePage from '../workModes/WorkModePage';
import { BookOpen, Calendar, ChevronDown, CreditCard, Grid, Menu as MenuIcon, ShoppingBag, Users, X } from 'lucide-react';
import EnvironmentBanner, { EnvironmentBadge } from './EnvironmentBanner';
import React, { Suspense, lazy, useState, useEffect, useRef } from 'react';
import { Routes, Route, useLocation, useNavigate, useParams } from 'react-router-dom';
import { NAVIGATION } from '../navigation/navigation';
import { formatCalendarDate } from '../utils/dateFormat';
import AppleSidebar from './AppleSidebar';
import StorageOverrideBanner from './StorageOverrideBanner';
import AiHealthBanner from './AiHealthBanner';
import RetreatDetailView, { RETREAT_DETAIL_TABS, RetreatDetailTab } from './RetreatDetailView';
// import ClientsGrid from './ClientsGrid'; // Now using UnifiedClientManager
import ProtectedRoute from './ProtectedRoute';
import { useAuth } from '../context/AuthContext';
import { bookingsApi, retreatsApi } from '../services/api';
import { Retreat } from '../types';
import GlobalSearch from './GlobalSearch';
import { APP_MODE_STORAGE_KEY, readStoredAppMode, StoredAppMode } from '../utils/appModeStorage';

import { useDialogFocus } from '../hooks/useDialogFocus';
import RouteContentBoundary from './RouteContentBoundary';

const WebsiteCRM = lazy(() => import('./WebsiteCRM'));
const AnnouncementsPage = lazy(() => import('./AnnouncementsPage'));
const MedicalGrid = lazy(() => import('./MedicalGrid'));
const MedicalTrackingNew = lazy(() => import('./MedicalTrackingNew'));
const MedicalArtifactsPage = lazy(() => import('./MedicalArtifactsPage'));
const MedicalArtifactCreatePage = lazy(() => import('./MedicalArtifactCreatePage'));
const MedicalArtifactDetailPage = lazy(() => import('./MedicalArtifactDetailPage'));
const MedicalArtifactFileViewPage = lazy(() => import('./MedicalArtifactFileViewPage'));
const MedicalTrackingCreatePage = lazy(() => import('./MedicalTrackingCreatePage'));
const MedicalTrackingDetail = lazy(() => import('./MedicalTrackingDetail'));
const MedicalTrackingEditPage = lazy(() => import('./MedicalTrackingEditPage'));
const MedicalTrackingFileViewPage = lazy(() => import('./MedicalTrackingFileViewPage'));
const MedicalReviewRequestsGrid = lazy(() => import('./MedicalReviewWorkspaceRoute'));
const MedicalReviewWorkspaceRoute = lazy(() => import('./MedicalReviewWorkspaceRoute'));
const MedicalReviewRequestEditorPage = lazy(() => import('./MedicalReviewRequestEditorPage'));
const MedicalReviewRequestsPage = lazy(() => import('./MedicalReviewRequestsPage'));
const MedicalReviewAccessPage = lazy(() => import('./MedicalReviewAccessPage'));
const MedicalReviewGroupPage = lazy(() => import('./MedicalReviewGroupPage'));
const MedicalReviewPublicPage = lazy(() => import('./MedicalReviewPublicPage'));
const MedicalAdvisorDashboard = lazy(() => import('./MedicalAdvisorDashboard'));
const MedicalReviewDetail = lazy(() => import('./MedicalReviewDetail'));
const MedicalRetreats = lazy(() => import('./MedicalRetreats'));
const MedicalProfile = lazy(() => import('./MedicalProfile'));
const MedicalClientView = lazy(() => import('./MedicalClientView'));
const MedicalAdvisorReview = lazy(() => import('./MedicalAdvisorReview'));
const CommunicationsPage = lazy(() => import('./CommunicationsPage'));
const AnalyticsPage = lazy(() => import('./AnalyticsPage'));
const UserManagement = lazy(() => import('./UserManagement'));
const AuditLogsPage = lazy(() => import('./AuditLogsPage'));
const DataBackupPage = lazy(() => import('./DataBackupPage'));
const PermissionsMatrix = lazy(() => import('./PermissionsMatrix'));
const CurrencySettings = lazy(() => import('./CurrencySettings'));
const ExpenseTypesSettings = lazy(() => import('./ExpenseTypesSettings'));
const PaymentRequestTypesSettings = lazy(() => import('./PaymentRequestTypesSettings'));

const ExternalResourcesPage = lazy(() => import('./ExternalResourcesPage'));
const IntegrationProviderSettings = lazy(() => import('./IntegrationProviderSettings'));
const CommunicationsSettingsPage = lazy(() => import('./CommunicationsSettingsPage'));
const IntegrationLibrary = lazy(() => import('./IntegrationLibrary'));
const ServicePaymentRequestPage = lazy(() => import('./ServicePaymentRequestPage'));
const ServiceBillingSettingsPage = lazy(() => import('./ServiceBillingSettingsPage'));
const UnifiedClientManager = lazy(() => import('./UnifiedClientManager'));
const HousesGrid = lazy(() => import('./HousesGrid'));
const BoosterOffersPage = lazy(() => import('./BoosterOffersPage'));
const RetreatsGrid = lazy(() => import('./RetreatsGrid'));
const RetreatStaffingPage = lazy(() => import('./RetreatStaffingPage'));
const RetreatEditorPage = lazy(() => import('./RetreatEditorPage'));
const RetreatPricingPage = lazy(() => import('./RetreatPricingPage'));
const RetreatStaffAssignmentsPage = lazy(() => import('./RetreatStaffAssignmentsPage'));
const ScreeningClientsGrid = lazy(() => import('./ScreeningClientsGrid'));
const ClientDetailsPage = lazy(() => import('./ClientDetailsPage'));
const ClientEditPage = lazy(() => import('./ClientEditPage'));
const AddClient = lazy(() => import('../pages/AddClient'));
const ClientScreening = lazy(() => import('../pages/ClientScreening'));
const BookingsGrid = lazy(() => import('./BookingsGrid'));
const CeremoniesPage = lazy(() => import('./CeremoniesPage'));
const FileUploadsPage = lazy(() => import('./FileUploadsPage'));
const WorkflowDashboard = lazy(() => import('./WorkflowDashboard'));
const RetreatFlowPage = lazy(() => import('./RetreatFlowPage'));
const RetreatFlowLibraryPage = lazy(() => import('./RetreatFlowLibraryPage'));
const IntegrationRetreatsPage = lazy(() => import('./IntegrationRetreatsPage'));
const IntegrationEmailContent = lazy(() => import('./IntegrationEmailContent'));
const IntegrationRetreatDetailPage = lazy(() => import('./IntegrationRetreatDetailPage'));
const BookingFlowPage = lazy(() => import('./BookingFlowPage'));
const NeedsAttentionPage = lazy(() => import('./NeedsAttentionPage'));
const BookingDocumentsPage = lazy(() => import('./BookingDocumentsPage'));
const BookingDocumentTypesPage = lazy(() => import('./BookingDocumentTypesPage'));
const FlowTaskInboxPage = lazy(() => import('./FlowTaskInboxPage'));
const RemindersPage = lazy(() => import('./RemindersPage'));
const PaymentsPage = lazy(() => import('./PaymentsPage'));
const PaymentScratchpadPage = lazy(() => import('./PaymentScratchpadPage'));
const PaymentEditorPage = lazy(() => import('./PaymentEditorPage'));
const JointPaymentEditorPage = lazy(() => import('./JointPaymentEditorPage'));
const PaymentReceiptsPage = lazy(() => import('./PaymentReceiptsPage'));
const RequestBookingReviewPage = lazy(() => import('./RequestBookingReviewPage'));
const PaymentRequestsGrid = lazy(() => import('./PaymentRequestsGrid'));
const PaymentRequestEditorPage = lazy(() => import('./PaymentRequestEditorPage'));
const RevolutPaymentLinksPage = lazy(() => import('./RevolutPaymentLinksPage'));
const ExpensesPage = lazy(() => import('./ExpensesPage'));
const ExpenseDetailPage = lazy(() => import('./ExpenseDetailPage'));
const ExpenseEditorPage = lazy(() => import('./ExpenseEditorPage'));
const ContactBookPage = lazy(() => import('./ContactBookPage'));
const ReferralsPage = lazy(() => import('./ReferralsPage'));
const AssistantPage = lazy(() => import('./AssistantPage'));
const HelperCurrentRetreatPage = lazy(() => import('./HelperCurrentRetreatPage'));
const RetreatFocusModePage = lazy(() => import('./RetreatFocusModePage'));
const RequirementsGrid = lazy(() => import('./RequirementsGrid'));
const LanguagesSettings = lazy(() => import('./LanguagesSettings'));
const ModuleLauncherPage = lazy(() => import('./ModuleLauncherPage'));
const ReserveListsPage = lazy(() => import('./ReserveListsPage'));
const Unauthorized = lazy(() => import('./Unauthorized'));
const ClientMedicationsGrid = lazy(() => import('./ClientMedicationsGrid'));
const ClientMedicationForm = lazy(() => import('./ClientMedicationForm'));
const ClientFoodFormsPage = lazy(() => import('./ClientFoodFormsPage'));
const ClientFormsPage = lazy(() => import('./ClientFormsPage'));
const BookingStepDeadlinesPage = lazy(() => import('./BookingStepDeadlinesPage'));
const ScheduledRemindersPage = lazy(() => import('./ScheduledRemindersPage'));
const MedicalPreparationWorkspace = lazy(() => import('./MedicalPreparationWorkspace'));
const MedicationStopPlanPage = lazy(() => import('./MedicationStopPlanPage'));
const SubmissionNotificationsPage = lazy(() => import('./SubmissionNotificationsPage'));
const RetreatClientsPrintPage = lazy(() => import('./RetreatClientsPrintPage'));
const Tasks = lazy(() => import('../pages/Tasks/Tasks').then(m => ({ default: m.Tasks })));
const ForgotPassword = lazy(() => import('./Login/ForgotPassword').then(m => ({ default: m.ForgotPassword })));
const ResetPassword = lazy(() => import('./Login/ResetPassword').then(m => ({ default: m.ResetPassword })));
const ChangeOwnPassword = lazy(() => import('./Login/ChangeOwnPassword').then(m => ({ default: m.ChangeOwnPassword })));
const BookingEditorPage = lazy(() => import('./BookingEditorPage'));
const BookingDetailView = lazy(() => import('./BookingDetailView'));

const BookingDetailRoute: React.FC = () => {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  return <Suspense fallback={<div className="p-6 text-slate-600">Loading booking…</div>}><BookingDetailView bookingId={bookingId || ''} onBack={() => navigate(-1)} /></Suspense>;
};

const BookingEditorRoute: React.FC<React.ComponentProps<typeof BookingEditorPage>> = (props) => (
  <Suspense fallback={<div className="p-6 text-slate-600">Loading booking editor…</div>}><BookingEditorPage {...props} /></Suspense>
);

const getRetreatTabFromRoute = (tab?: string): RetreatDetailTab => (
  (RETREAT_DETAIL_TABS as readonly string[]).includes(tab as RetreatDetailTab) ? tab as RetreatDetailTab : 'clients'
);

const RetreatDetailRoute: React.FC = () => {
  const { retreatId, tab } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const routePrefix = location.pathname.split('/').filter(Boolean)[0] || 'admin';
  const activeTab = getRetreatTabFromRoute(tab);

  return (
    <RetreatDetailView
      retreatId={retreatId || ''}
      initialTab={activeTab}
      onBack={() => navigate(`/${routePrefix}/retreats`)}
      onTabChange={(nextTab) => {
        const basePath = `/${routePrefix}/retreats/${retreatId}`;
        navigate(nextTab === 'clients' ? basePath : `${basePath}/${nextTab}`);
      }}
    />
  );
};

const HeaderIcon: React.FC<{ icon: any; className?: string }> = ({ icon: IconComponent, className }) => (
  <IconComponent className={className} />
);

const AppleLayout: React.FC = () => {
  const accountRef = useRef<HTMLDetailsElement>(null);
  const modeSelectRef = useRef<HTMLDetailsElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [appMode, setAppMode] = useState<StoredAppMode>(readStoredAppMode);
  const [retreatOptions, setRetreatOptions] = useState<Retreat[]>([]);
  const [retreatsLoading, setRetreatsLoading] = useState(false);
  const [allowedBookingIds, setAllowedBookingIds] = useState<Set<string>>(new Set());
  const [allowedClientIds, setAllowedClientIds] = useState<Set<string>>(new Set());
  const [retreatAccessLoaded, setRetreatAccessLoaded] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    const saved = localStorage.getItem('sidebarCollapsed');
    return saved === 'true';
  });
  const [showSettings, setShowSettings] = useState(false);
  const { logout, user, startMedicalStaffPreview, stopImpersonation } = useAuth();
  useEffect(() => { setAppMode(readStoredAppMode()); }, [user?._id, user?.id]);
  const workMode = useWorkMode();
  const staffFocus = useStaffFocus(user);
  const focusedWorkMode = user?.role === 'admin' && workMode.active;
  useEffect(() => { if (focusedWorkMode || staffFocus.mode !== 'all') setAppMode({ mode: 'normal' }); }, [focusedWorkMode, staffFocus.mode]);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => { mainRef.current?.scrollTo({ top: 0, left: 0, behavior: 'instant' }); }, [location.pathname]);

  const isMedicalAdvisor = user?.role === 'medical_advisor';
  const isMedicalReviewScreen = location.pathname.includes('/medical/review-requests') || location.pathname.includes('/medical-review-requests') || location.pathname.includes('/medical/review-groups') || location.pathname.includes('/medical-review-group-access');
  const isMedicalQuickAccessSession = user?.accessType === 'medical_review_magic_link' && Boolean(user?.medicalReviewRequestId);
  const showQuickMenu = !isMedicalAdvisor;

  const getActiveItemFromPath = () => {
    const path = location.pathname;

    // Handle prefixed routes (admin/, medical/, staff/, user/)
    const pathSegments = path.split('/').filter(Boolean);
    const route = pathSegments.length > 1 ? pathSegments[1] : pathSegments[0];

    // Map routes to sidebar items
    if (route === 'retreat') {
      const retreatSubRoute = pathSegments[3] || pathSegments[2];
      if (retreatSubRoute === 'ceremonies') return 'ceremonies';
      if (retreatSubRoute === 'bookings') return 'bookings';
      if (retreatSubRoute === 'houses') return 'houses';
      return 'retreats';
    }
    if (route === 'clients' || route === 'potential-clients') return 'clients';
    if (route === 'launcher') return 'launcher';
    if (route === 'current-retreat') return 'current-retreat';
    if (route === 'retreat-focus') return 'current-retreat';
    if (route === 'medical-dashboard') return 'medical-dashboard';
    if (route === 'medical-review') return 'medical-dashboard';
    if (route === 'medical-retreats') return 'medical-retreats';
    if (route === 'focus') return 'focus';
    if (location.pathname.endsWith('/bookings/settings')) return 'booking-settings';
    if (route === 'work-modes') return 'work-modes';
    if (route === 'medical-artifacts') return 'medical-artifacts';
    if (route === 'medical-tracking') return 'medical-tracking';
    if (route === 'medical-preparation') return 'medical-preparation';
    if (route === 'medical-review-requests') return 'medical-review-requests';
    if (route === 'review-requests') return 'review-requests';
    if (route === 'medical') return 'medical';
    if (route === 'client') return 'medical';
    if (route === 'workflow') return 'workflow';
    if (route === 'retreat-flow') return 'retreat-flow';
    if (route === 'website-crm') return 'website-crm';
    if (route === 'announcements') return 'announcements';
    if (route === 'retreat-flow-library') return 'retreat-flow-library';
    if (route === 'booking-flow') return 'booking-flow';
    if (route === 'booking-step-deadlines') return 'booking-step-deadlines';
    if (route === 'booking-documents') return 'booking-documents';
    if (route === 'booking-document-types') return 'booking-document-types';
    if (route === 'reserve-lists') return 'reserve-lists';
    if (route === 'flow-tasks') return 'flow-tasks';
    if (route === 'ir-notifications') return 'ir-notifications';
    if (route === 'retreat-staffing') return 'retreat-staffing';
    if (route === 'retreats') return 'retreats';
    if (route === 'ceremonies') return 'ceremonies';
    if (route === 'houses') return 'houses';
    if (route === 'bookings') return 'bookings';
    if (route === 'reminders') return 'reminders';
    if (route === 'contact-book') return 'contact-book';
    if (route === 'referrals') return 'referrals';
    if (route === 'payments' && pathSegments.includes('scratchpad')) return 'payment-scratchpad';
    if (route === 'payments' && pathSegments.includes('receipts')) return 'payment-receipts';
    if (route === 'payments') return 'payments';
    if (route === 'payment-requests') return 'payment-requests';
    if (route === 'communications') return 'communications';
    if (route === 'communications-settings') return 'communications-settings';
    if (route === 'client-forms') return 'client-forms';
    if (route === 'assistant') return 'assistant';
    if (route === 'requirements') return 'requirements';
    if (route === 'languages') return 'languages';
    if (route === 'analytics') return 'analytics';
    if (route === 'permissions') return 'permissions';
    if (route === 'users') return 'users';
    if (route === 'audit-logs') return 'audit-logs';
    if (route === 'tasks') return 'tasks';
    if (route === 'integration') return 'integration';

    return getDefaultRoute();
  };

  const getDefaultRoute = () => {
    switch (user?.role) {
      case 'admin':
        return 'focus';
      case 'medical_staff':
        return 'launcher';
      case 'medical_advisor':
        return 'medical-dashboard';
      case 'facilitator':
        return 'launcher';
      case 'helper':
        return 'current-retreat';
      default:
        return 'launcher';
    }
  };

  const getRoutePrefix = () => {
    switch (user?.role) {
      case 'admin':
        return 'admin';
      case 'medical_staff':
        return 'medical';
      case 'medical_advisor':
        return 'medical';
      case 'facilitator':
        return 'staff';
      case 'helper':
        return 'helper';
      case 'user':
        return 'user';
      default:
        return 'user';
    }
  };

  const activeItem = getActiveItemFromPath();
  const routePrefix = getRoutePrefix();
  const defaultRoute = getDefaultRoute();
  const isImpersonating = Boolean(user?.impersonatedBy || user?.originalRole);
  const isUserImpersonation = user?.impersonationType === 'user_impersonation';
  const impersonatedLabel = user?.impersonatedUserName || [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.email || 'user';
  const originalLabel = user?.impersonatedByEmail || user?.originalRole || 'admin';
  const userEmail = user?.email || '';
  const canChangeOwnPassword = Boolean(user) && !isImpersonating && !isMedicalQuickAccessSession;

  useEffect(() => {
    localStorage.setItem(APP_MODE_STORAGE_KEY, JSON.stringify(appMode));
  }, [appMode]);

  useEffect(() => {
    if (!quickMenuOpen || retreatOptions.length > 0 || retreatsLoading) return;
    setRetreatsLoading(true);
    retreatsApi.getAll()
      .then((response) => {
        const sorted = [...response.data].sort((a, b) => (
          new Date(b.startDate || 0).getTime() - new Date(a.startDate || 0).getTime()
        ));
        setRetreatOptions(sorted);
      })
      .catch(() => setRetreatOptions([]))
      .finally(() => setRetreatsLoading(false));
  }, [quickMenuOpen, retreatOptions.length, retreatsLoading]);

  useEffect(() => {
    if (appMode.mode !== 'retreat' || !appMode.retreatId) {
      setAllowedBookingIds(new Set());
      setAllowedClientIds(new Set());
      setRetreatAccessLoaded(false);
      return;
    }
    setRetreatAccessLoaded(false);
    bookingsApi.getByRetreatWithDetails(appMode.retreatId)
      .then((response) => {
        const bookings = response.data || [];
        setAllowedBookingIds(new Set(bookings.map((booking: any) => String(booking._id))));
        setAllowedClientIds(new Set(bookings.map((booking: any) => {
          const client = booking.clientId;
          return String(typeof client === 'string' ? client : client?._id || '');
        }).filter(Boolean)));
      })
      .catch(() => {
        setAllowedBookingIds(new Set());
        setAllowedClientIds(new Set());
      })
      .finally(() => setRetreatAccessLoaded(true));
  }, [appMode.mode, appMode.retreatId]);

  useEffect(() => {
    if (isMedicalQuickAccessSession) {
      const allowedPath = `/medical/review-requests/${user.medicalReviewRequestId}/edit`;
      if (location.pathname !== allowedPath) {
        navigate(allowedPath, { replace: true });
      }
      return;
    }

    if (location.pathname === '/') {
      navigate(`/${routePrefix}/${defaultRoute}`, { replace: true });
    }
  }, [defaultRoute, isMedicalQuickAccessSession, location.pathname, navigate, routePrefix, user?.medicalReviewRequestId]);

  useEffect(() => {
    if (isMedicalQuickAccessSession || focusedWorkMode || staffFocus.mode !== 'all' || location.pathname.startsWith('/admin/work-modes') || appMode.mode === 'normal') return;
    const prefix = `/${routePrefix}`;
    const path = location.pathname;

    if (appMode.mode === 'shopping') {
      if (path !== `${prefix}/expenses` && !path.startsWith(`${prefix}/expenses/`)) navigate(`${prefix}/expenses`, { replace: true });
      return;
    }

    if (!appMode.retreatId) {
      setAppMode({ mode: 'normal' });
      return;
    }
    if (!retreatAccessLoaded) return;

    const retreatRoot = `${prefix}/retreats/${appMode.retreatId}`;
    const bookingMatch = path.match(new RegExp(`^${prefix}/bookings/([^/]+)`));
    const clientMatch = path.match(new RegExp(`^${prefix}/(?:clients|medical)/([^/]+)`));
    const isSelectedRetreat = path === retreatRoot || path.startsWith(`${retreatRoot}/`);
    const isAllowedBooking = Boolean(bookingMatch && allowedBookingIds.has(bookingMatch[1]));
    const isAllowedClient = Boolean(clientMatch && allowedClientIds.has(clientMatch[1]));

    if (!isSelectedRetreat && !isAllowedBooking && !isAllowedClient) {
      navigate(retreatRoot, { replace: true });
    }
  }, [
    allowedBookingIds,
    allowedClientIds,
    appMode,
    focusedWorkMode,
    staffFocus.mode,
    isMedicalQuickAccessSession,
    location.pathname,
    navigate,
    retreatAccessLoaded,
    routePrefix,
  ]);

  const handleItemClick = (item: string) => {
    const prefix = getRoutePrefix();
    if (item === 'selected-retreat' && appMode.retreatId) {
      navigate(`/${prefix}/retreats/${appMode.retreatId}`);
      setSidebarOpen(false);
      return;
    }
    const retreatSectionRoutes: Record<string, string> = {
      ceremonies: 'retreat/ceremonies',
      'booking-settings': 'bookings/settings',
      bookings: 'retreat/bookings',
      houses: 'retreat/houses',
      'booster-offers': 'retreat/booster-offers',
      'payment-receipts': 'payments/receipts',
      'payment-scratchpad': 'payments/scratchpad',
    };
    navigate(`/${prefix}/${retreatSectionRoutes[item] || item}`);
    setSidebarOpen(false);
  };

  const quickMenuItems = [
    { label: 'Clients', route: 'clients', icon: Users },
    { label: 'Retreats', route: 'retreats', icon: Calendar },
    { label: 'Bookings', route: 'bookings', icon: BookOpen },
    { label: 'Payments', route: 'payments', icon: CreditCard },
  ];

  const handleQuickMenuClick = (route: string) => {
    navigate(`/${getRoutePrefix()}/${route}`);
    setQuickMenuOpen(false);
  };

  const activateNormalMode = () => {
    setAppMode({ mode: 'normal' });
    setQuickMenuOpen(false);
    navigate(`/${getRoutePrefix()}/${getDefaultRoute()}`);
  };

  const activateShoppingMode = () => {
    setAppMode({ mode: 'shopping' });
    setQuickMenuOpen(false);
    setSidebarOpen(false);
    navigate(`/${getRoutePrefix()}/expenses`);
  };

  const activateRetreatMode = (retreat: Retreat) => {
    const retreatLabel = String(retreat.code || retreat.retreatCode || retreat.name || 'Retreat');
    setAppMode({ mode: 'retreat', retreatId: retreat._id, retreatLabel });
    setQuickMenuOpen(false);
    setSidebarOpen(false);
    navigate(`/${getRoutePrefix()}/retreats/${retreat._id}`);
  };

  useEffect(() => {
    if (!showQuickMenu && quickMenuOpen) {
      setQuickMenuOpen(false);
    }
  }, [showQuickMenu, quickMenuOpen]);

  const renderQuickMenu = () => {
    if (!showQuickMenu) return null;

    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => setQuickMenuOpen((open) => !open)}
          className="inline-flex min-h-11 items-center gap-2 rounded-apple border border-apple-gray-200 bg-white px-3 py-2 text-sm font-semibold text-apple-gray-700 shadow-apple-sm transition-colors hover:bg-apple-gray-50"
          aria-expanded={quickMenuOpen}
          aria-controls="quick-menu"
          aria-label={appMode.mode === 'normal' ? 'Quick Menu' : appMode.mode === 'shopping' ? 'Shopping Mode' : appMode.retreatLabel || 'Retreat Mode'}
        >
          <HeaderIcon icon={Grid} className="workspace-quick-icon h-4 w-4" />
          <span className="workspace-quick-label">{appMode.mode === 'normal' ? 'Quick Menu' : appMode.mode === 'shopping' ? 'Shopping Mode' : appMode.retreatLabel || 'Retreat Mode'}</span>
          <HeaderIcon
            icon={ChevronDown}
            className={`h-4 w-4 transition-transform ${quickMenuOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {quickMenuOpen && (
          <div
            id="quick-menu"
            className="fixed inset-3 z-50 overflow-y-auto rounded-apple-lg border border-apple-gray-200 bg-white p-4 shadow-apple-lg md:absolute md:inset-auto md:right-0 md:top-full md:mt-2 md:w-[520px]"
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <div className="text-lg font-bold text-apple-gray-900">Choose app mode</div>
                <div className="text-sm text-apple-gray-600">Large, simple controls for this device.</div>
              </div>
              <button type="button" onClick={() => setQuickMenuOpen(false)} className="flex h-11 w-11 items-center justify-center rounded-full bg-apple-gray-100" aria-label="Close quick menu">
                <HeaderIcon icon={X} className="h-6 w-6" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <button type="button" onClick={activateNormalMode} className={`min-h-28 rounded-2xl border-2 p-4 text-left ${appMode.mode === 'normal' ? 'border-blue-600 bg-blue-50' : 'border-apple-gray-200'}`}>
                <HeaderIcon icon={Grid} className="mb-3 h-8 w-8 text-blue-700" />
                <div className="font-bold">Normal</div>
                <div className="text-xs text-apple-gray-600">Full app</div>
              </button>
              <button type="button" onClick={activateShoppingMode} className={`min-h-28 rounded-2xl border-2 p-4 text-left ${appMode.mode === 'shopping' ? 'border-emerald-600 bg-emerald-50' : 'border-apple-gray-200'}`}>
                <HeaderIcon icon={ShoppingBag} className="mb-3 h-8 w-8 text-emerald-700" />
                <div className="font-bold">Shopping</div>
                <div className="text-xs text-apple-gray-600">Receipts & expenses</div>
              </button>
              <div className={`min-h-28 rounded-2xl border-2 p-4 ${appMode.mode === 'retreat' ? 'border-violet-600 bg-violet-50' : 'border-apple-gray-200'}`}>
                <HeaderIcon icon={Calendar} className="mb-3 h-8 w-8 text-violet-700" />
                <div className="font-bold">Retreat</div>
                <div className="text-xs text-apple-gray-600">One retreat only</div>
              </div>
            </div>

            <div className="mt-5">
              <label htmlFor="mode-retreat-picker" className="mb-2 block text-sm font-bold text-apple-gray-800">Start Retreat Mode</label>
              <select
                id="mode-retreat-picker"
                value={appMode.mode === 'retreat' ? appMode.retreatId || '' : ''}
                onChange={(event) => {
                  const retreat = retreatOptions.find((item) => item._id === event.target.value);
                  if (retreat) activateRetreatMode(retreat);
                }}
                disabled={retreatsLoading}
                className="min-h-14 w-full rounded-xl border-2 border-apple-gray-300 bg-white px-4 text-base font-semibold"
              >
                <option value="">{retreatsLoading ? 'Loading retreats…' : 'Select a retreat…'}</option>
                {retreatOptions.map((retreat) => (
                  <option key={retreat._id} value={retreat._id}>
                    {String(retreat.code || retreat.retreatCode || retreat.name)}{retreat.startDate ? ` — ${formatCalendarDate(retreat.startDate)}` : ''}
                  </option>
                ))}
              </select>
            </div>

            {appMode.mode === 'normal' && (
              <div className="mt-5 border-t border-apple-gray-200 pt-4">
                <div className="mb-2 text-xs font-bold uppercase tracking-wide text-apple-gray-500">Quick links</div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {quickMenuItems.map((item) => (
                    <button key={item.route} type="button" onClick={() => handleQuickMenuClick(item.route)} className="flex min-h-20 flex-col items-center justify-center rounded-xl border border-apple-gray-200 bg-white p-2 font-semibold text-apple-gray-700">
                      <HeaderIcon icon={item.icon} className="mb-1 h-7 w-7" />
                      <span className="text-xs">{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  useEffect(() => {
    const closeAccount = (event: MouseEvent) => {
      if (!accountRef.current?.contains(event.target as Node)) accountRef.current?.removeAttribute('open');
      if (!modeSelectRef.current?.contains(event.target as Node)) modeSelectRef.current?.removeAttribute('open');
    };
    document.addEventListener('click', closeAccount);
    return () => document.removeEventListener('click', closeAccount);
  }, []);

  useDialogFocus(showSettings, settingsRef, () => setShowSettings(false));

  // Close overlays on escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSidebarOpen(false);
        setQuickMenuOpen(false);
        setShowSettings(false);
        accountRef.current?.removeAttribute('open');
        modeSelectRef.current?.removeAttribute('open');
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [sidebarOpen]);

  // Listen for storage changes to sync sidebar state
  useEffect(() => {
    const handleStorageChange = () => {
      const saved = localStorage.getItem('sidebarCollapsed');
      setSidebarCollapsed(saved === 'true');
    };

    window.addEventListener('storage', handleStorageChange);
    // Also listen for custom event for same-tab updates
    window.addEventListener('sidebarCollapsedChange', handleStorageChange);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('sidebarCollapsedChange', handleStorageChange);
    };
  }, []);

  if (isMedicalQuickAccessSession) {
    return (
      <div className="min-h-screen bg-apple-gray-50">
        <header className="sticky top-0 z-30 border-b border-apple-gray-200 bg-white/90 backdrop-blur-apple">
          <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-blue-700">Medical quick access</div>
              <h1 className="text-lg font-semibold text-apple-gray-900">Provider Plus medical review</h1>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="max-w-64 truncate text-apple-gray-600" title={userEmail}>
                {userEmail}
              </span>
              <button
                type="button"
                onClick={logout}
                className="rounded-apple border border-apple-gray-200 bg-white px-3 py-1.5 font-medium text-apple-gray-700 hover:bg-apple-gray-50"
              >
                Login here to access your full profile
              </button>
            </div>
          </div>
        </header>

        <main className="re-shell min-h-[calc(100vh-73px)] px-3 py-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl rounded-apple-lg bg-white shadow-apple-sm">
            <Routes>
              <Route path="/medical/review-requests/:id/edit" element={<MedicalReviewRequestsPage />} />
              <Route path="/medical/review-requests/:id" element={<MedicalReviewRequestsPage />} />
              <Route path="/medical-review-requests/:id/edit" element={<MedicalReviewRequestsPage />} />
              <Route path="/medical-review-requests/:id" element={<MedicalReviewRequestsPage />} />
              <Route path="*" element={<MedicalReviewRequestsPage />} />
            </Routes>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="admin-workspace">
      <a className="workspace-skip" href="#workspace-content">Skip to main content</a>
      {/* Sidebar */}
      <AppleSidebar
        activeItem={appMode.mode === 'retreat' ? 'selected-retreat' : activeItem}
        onItemClick={handleItemClick}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onLogout={logout}
        userRole={user?.role}
        user={user}
        appMode={appMode.mode}
        focusedWorkMode={focusedWorkMode}
        staffFocus={staffFocus.mode}
        selectedRetreatLabel={appMode.retreatLabel}
      />

      {/* Main Content */}
      <div className={`workspace-frame ${sidebarCollapsed ? 'md:ml-20' : 'md:ml-64'}`}>
        <header className="workspace-header">
          <div className="workspace-header-leading">
            <EnvironmentBadge />
            <button type="button" className="workspace-icon-button md:hidden" onClick={() => setSidebarOpen(!sidebarOpen)} aria-label="Toggle menu" aria-expanded={sidebarOpen} aria-controls="workspace-navigation">
              <HeaderIcon icon={MenuIcon} className="h-5 w-5" />
            </button>
            <span className="workspace-context">Workspace <span>/</span> <strong>{NAVIGATION[activeItem]?.label || activeItem.replace(/-/g, ' ')}</strong></span>
            {user?.role === 'admin' && !focusedWorkMode && (
              <details ref={modeSelectRef} className="workspace-mode-select" key={location.pathname}>
                <summary aria-label="Work mode" title="Work mode">
                  <HeaderIcon icon={Grid} className="h-4 w-4" />
                  <span className="workspace-mode-select-label">Mode</span>
                  <strong>{staffFocusModes[staffFocus.mode].label}</strong>
                  <HeaderIcon icon={ChevronDown} className="h-3 w-3" />
                </summary>
                <div className="workspace-mode-menu" onClick={(event) => { if ((event.target as HTMLElement).closest('button')) modeSelectRef.current?.removeAttribute('open'); }}>
                  {staffFocus.mode !== 'all' && <button type="button" onClick={() => navigate(staffFocusModes[staffFocus.mode].route)}>Return to focus</button>}
                  <button type="button" onClick={() => navigate('/admin/focus')}>Choose work mode</button>
                  <button type="button" onClick={() => { staffFocus.setMode('all'); navigate('/admin/launcher'); }}>All tools</button>
                </div>
              </details>
            )}
          </div>
          {!focusedWorkMode && <div className="workspace-search"><GlobalSearch routePrefix={routePrefix} onNavigate={navigate} /></div>}
          <div className="workspace-header-tools">
            {!focusedWorkMode && staffFocus.mode === 'all' && renderQuickMenu()}
            <details ref={accountRef} className="workspace-account" key={location.pathname}>
              <summary aria-label="Account and tools" title="Account and tools"><span>{(user?.firstName || userEmail || 'A')[0].toUpperCase()}</span><HeaderIcon icon={ChevronDown} className="h-3 w-3" /></summary>
              <div className="workspace-account-menu" onClick={(event) => { if ((event.target as HTMLElement).closest('button')) accountRef.current?.removeAttribute('open'); }}>
                <div className="workspace-account-info"><strong>{[user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Your account'}</strong><small>{userEmail}</small></div>
                {user?.role === 'admin' && <button type="button" onClick={() => { setAppMode({ mode: 'normal' }); navigate('/admin/work-modes'); }}>Work modes</button>}
                <button type="button" onClick={() => setShowSettings(true)}>Currency converter</button>
                {user?.role === 'admin' && !isImpersonating && !focusedWorkMode && <button type="button" onClick={() => navigate('/admin/external-resources')}>External resources and integrations</button>}
                {user?.role === 'admin' && !isImpersonating && !focusedWorkMode && <button type="button" onClick={async () => { await startMedicalStaffPreview(); navigate('/medical/launcher'); }}>Medical View</button>}
                {isImpersonating && <button type="button" onClick={() => { stopImpersonation(); navigate('/admin/launcher'); }}>{isUserImpersonation ? 'Return to Admin' : 'Exit Medical View'}</button>}
                {canChangeOwnPassword && <button type="button" onClick={() => navigate('/users/change-password')}>Change Password</button>}
                <button type="button" onClick={logout}>Sign Out</button>
              </div>
            </details>
          </div>
        </header>
        <EnvironmentBanner hideProductionBadge />
        {!focusedWorkMode && appMode.mode !== 'normal' && <div className="workspace-mode"><span>{appMode.mode === 'shopping' ? 'Shopping Mode · Receipts & expenses only' : `Retreat Mode · ${appMode.retreatLabel || 'Selected retreat'}`}</span><button type="button" onClick={() => setQuickMenuOpen(true)}>Switch mode</button></div>}

        {isImpersonating && (
          <div className="flex flex-col gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
            <span>
              {isUserImpersonation
                ? `Impersonating ${impersonatedLabel}. Original admin: ${originalLabel}. This session is audited.`
                : 'Previewing the medical staff view as an admin. This session is audited and intended for read-only verification.'}
            </span>
            <button
              type="button"
              onClick={() => {
                stopImpersonation();
                navigate('/admin/launcher');
              }}
              className="w-fit rounded-apple border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              {isUserImpersonation ? 'Return to Admin' : 'Exit Medical View'}
            </button>
          </div>
        )}

        {focusedWorkMode && <div className="wm-mode-banner" aria-label="Active work mode"><strong>Medical work mode</strong><a href={workMode.data?.workspace?.sessionId ? `/admin/work-modes/sessions/${workMode.data.workspace.sessionId}` : '/admin/work-modes'}>Return to work session</a><button onClick={() => navigate('/admin/focus')}>Switch mode or session</button><button onClick={() => void workMode.exit().catch(() => {})}>Exit work mode</button>{workMode.error && <span role="alert">{workMode.error}</span>}</div>}
        <StorageOverrideBanner />
        <AiHealthBanner />

        {/* Page Content */}
        <main ref={mainRef} id="workspace-content" tabIndex={-1} className="re-shell workspace-content">
          <div className="workspace-content-inner">
            <div className="workspace-page">
              <RouteContentBoundary>
              <Routes>
                {/* Unauthorized route */}
                <Route path="/unauthorized" element={<Unauthorized />} />
                <Route path="/medical/review-link/:token" element={<MedicalReviewPublicPage />} />
                <Route path="/medical-review-access/:token/:label" element={<MedicalReviewAccessPage />} />
                <Route path="/medical-review-access/:token" element={<MedicalReviewAccessPage />} />
                <Route path="/users/forgot-password" element={<ForgotPassword />} />
                <Route path="/users/forgot-pasword" element={<ForgotPassword />} />
                <Route path="/users/change-password/:token" element={<ResetPassword />} />
                <Route path="/users/change-password" element={<ProtectedRoute><ChangeOwnPassword /></ProtectedRoute>} />

                {/* Admin routes */}
                <Route path="/admin/*" element={
                  <ProtectedRoute requiredRole={['admin']}>
                    <Routes>
                      <Route index element={<StaffFocusHome />} />
                      <Route path="launcher" element={<ModuleLauncherPage />} />
                      <Route path="focus" element={<StaffFocusHome />} />
                      <Route path="bookings/settings" element={<BookingSettingsHome />} />
                      <Route path="work-modes" element={<WorkModePage />} />
                      <Route path="work-modes/sessions/:sessionId" element={<WorkModePage />} />
                      <Route path="clients" element={<UnifiedClientManager />} />
                      <Route path="clients/add" element={<AddClient />} />
                      <Route path="clients/:clientId" element={<ClientDetailsPage />} />
                      <Route path="clients/:clientId/edit" element={<ClientEditPage />} />
                      <Route path="clients/:clientId/screening" element={<ClientScreening />} />
                      <Route path="screening" element={<ScreeningClientsGrid />} />
                      <Route path="potential-clients" element={<UnifiedClientManager />} />
                      <Route path="retreats" element={<RetreatsGrid />} />
                      <Route path="retreat-staffing" element={<RetreatStaffingPage />} />
                      <Route path="retreats/:retreatId/edit" element={<RetreatEditorPage />} />
                      <Route path="retreats/:retreatId/pricing" element={<RetreatPricingPage />} />
                      <Route path="retreats/:retreatId/helpers" element={<RetreatStaffAssignmentsPage />} />
                      <Route path="retreats/:retreatId/clients-print" element={<RetreatClientsPrintPage />} />
                      <Route path="retreats/:retreatId" element={<RetreatDetailRoute />} />
                      <Route path="retreats/:retreatId/:tab" element={<RetreatDetailRoute />} />
                      <Route path="retreat/:retreatId" element={<RetreatDetailRoute />} />
                      <Route path="retreat/:retreatId/:tab" element={<RetreatDetailRoute />} />
                      <Route path="retreat/ceremonies" element={<CeremoniesPage />} />
                      <Route path="retreat/bookings" element={<BookingsGrid />} />
                      <Route path="retreat/houses" element={<HousesGrid />} />
                      <Route path="retreat/booster-offers" element={<BoosterOffersPage />} />
                      <Route path="retreat-focus" element={<RetreatFocusModePage />} />
                      <Route path="ceremonies" element={<CeremoniesPage />} />
                      <Route path="houses" element={<HousesGrid />} />
                      <Route path="bookings" element={<BookingsGrid />} />
                      <Route path="bookings/new" element={<BookingEditorRoute mode="create" />} />
                      <Route path="bookings/:bookingId" element={<BookingDetailRoute />} />
                      <Route path="bookings/:bookingId/edit" element={<BookingEditorRoute mode="edit" />} />
                      <Route path="medical-tracking" element={<MedicalTrackingNew />} />
                      <Route path="medical-artifacts" element={<MedicalArtifactsPage />} />
                      <Route path="medical-artifacts/new" element={<MedicalArtifactCreatePage />} />
                      <Route path="medical-artifacts/:id" element={<MedicalArtifactDetailPage />} />
                      <Route path="medical-artifacts/:id/edit" element={<MedicalArtifactDetailPage />} />
                      <Route path="medical-artifacts/:id/files/:fileIndex" element={<MedicalArtifactFileViewPage />} />
                      <Route path="file-uploads" element={<FileUploadsPage />} />
                      <Route path="medical-tracking/new" element={<MedicalTrackingCreatePage />} />
                      <Route path="medical-tracking/:id" element={<MedicalTrackingDetail />} />
                      <Route path="medical-tracking/:id/edit" element={<MedicalTrackingEditPage />} />
                      <Route path="medical-tracking/:id/view/:type" element={<MedicalTrackingFileViewPage />} />
                      <Route path="medical-review-requests" element={<MedicalReviewRequestsGrid />} />
                      <Route path="medical-review-requests/new" element={<MedicalReviewRequestEditorPage />} />
                      <Route path="medical-review-requests/:id" element={<MedicalReviewWorkspaceRoute detail />} />
                      <Route path="medical-review-requests/:id/edit" element={<MedicalReviewRequestEditorPage />} />
                      <Route path="medical-review-requests/*" element={<MedicalReviewRequestsPage />} />
                      <Route path="workflow" element={<WorkflowDashboard />} />
                      <Route path="workflow/bookings/:bookingId" element={<WorkflowDashboard />} />
                      <Route path="retreat-flow" element={<RetreatFlowPage />} />
                      <Route path="retreat-flow/:retreatId" element={<RetreatFlowPage />} />
                      <Route path="retreat-flow-library" element={<RetreatFlowLibraryPage />} />
                      <Route path="website-crm" element={<ProtectedRoute requiredRole={['admin']}><WebsiteCRM /></ProtectedRoute>} />
                      <Route path="announcements" element={<ProtectedRoute requiredRole={['admin']}><AnnouncementsPage /></ProtectedRoute>} />
                      <Route path="integration" element={<IntegrationRetreatsPage />} />
                      <Route path="integration/:retreatId" element={<IntegrationRetreatDetailPage />} />
                      <Route path="scheduled-reminders" element={<ScheduledRemindersPage />} />
                      <Route path="booking-step-deadlines" element={<BookingStepDeadlinesPage />} />
                      <Route path="medical-preparation" element={<ProtectedRoute requiredRole={['admin','medical_staff']}><MedicalPreparationWorkspace/></ProtectedRoute>}/>
                      <Route path="bookings/:bookingId/medication-stop-plan" element={<MedicationStopPlanPage />} />
                      <Route path="booking-flow" element={<BookingFlowPage />} />
                      <Route path="booking-flow/:bookingId" element={<BookingFlowPage />} />
                      <Route path="needs-attention" element={<NeedsAttentionPage />} />
                      <Route path="ir-notifications" element={<SubmissionNotificationsPage />} />
                      <Route path="booking-documents" element={<BookingDocumentsPage />} />
                      <Route path="booking-document-types" element={<BookingDocumentTypesPage />} />
                      <Route path="reserve-lists" element={<ReserveListsPage />} />
                      <Route path="flow-tasks" element={<FlowTaskInboxPage />} />
                      <Route path="medical-dashboard" element={<MedicalAdvisorDashboard />} />
                      <Route path="medical-review/:bookingId" element={<MedicalReviewDetail />} />
                      <Route path="medical-retreats" element={<MedicalRetreats />} />
                      <Route path="medical/:clientId" element={<MedicalProfile />} />
                      <Route path="client/:clientId" element={<MedicalClientView />} />
                      <Route path="medical" element={<MedicalGrid />} />
                      <Route path="reminders" element={<RemindersPage />} />
                      <Route path="payments" element={<PaymentsPage />} />
                      <Route path="payments/scratchpad/*" element={<PaymentScratchpadPage />} />
                      <Route path="payments/new" element={<PaymentEditorPage />} />
                      <Route path="payments/joint/new" element={<JointPaymentEditorPage />} />
                      <Route path="payments/receipts" element={<PaymentReceiptsPage />} />
                      <Route path="payments/:id" element={<PaymentEditorPage />} />
                      <Route path="payments/:id/edit" element={<PaymentEditorPage />} />
                      <Route path="expenses" element={<ExpensesPage />} />
                      <Route path="expenses/categories" element={<ExpenseTypesSettings />} />
                      <Route path="expenses/new" element={<ExpenseEditorPage />} />
                      <Route path="expenses/:id" element={<ExpenseDetailPage />} />
                      <Route path="expenses/:id/edit" element={<ExpenseEditorPage />} />
                      <Route path="payment-requests/booking-review" element={<RequestBookingReviewPage />} />
                        <Route path="payment-requests" element={<PaymentRequestsGrid />} />
                      <Route path="payment-requests/types" element={<PaymentRequestTypesSettings />} />
                      <Route path="payment-requests/services/new" element={<ProtectedRoute requiredRole={['admin']}><ServicePaymentRequestPage /></ProtectedRoute>} />
                      <Route path="payment-requests/services/settings" element={<ProtectedRoute requiredRole={['admin']}><ServiceBillingSettingsPage /></ProtectedRoute>} />
                      <Route path="payment-requests/services/:id" element={<ProtectedRoute requiredRole={['admin']}><ServicePaymentRequestPage /></ProtectedRoute>} />
                      <Route path="payment-requests/new" element={<PaymentRequestEditorPage />} />
                      <Route path="payment-requests/:id" element={<PaymentRequestEditorPage />} />
                      <Route path="revolut-payment-links" element={<ProtectedRoute requiredRole={['admin']}><RevolutPaymentLinksPage /></ProtectedRoute>} />
                      <Route path="payment-requests/:id/edit" element={<PaymentRequestEditorPage />} />
                      <Route path="communications" element={<CommunicationsPage />} />
                      <Route path="communications-settings" element={<ProtectedRoute requiredRole={['admin', 'medical_staff', 'facilitator', 'user']}><CommunicationsSettingsPage /></ProtectedRoute>} />
                      <Route path="assistant" element={<AssistantPage />} />
                      <Route path="contact-book" element={<ContactBookPage />} />
                      <Route path="referrals/*" element={<ReferralsPage />} />
                      <Route path="requirements" element={<RequirementsGrid />} />
                      <Route path="languages" element={<LanguagesSettings />} />
                      <Route path="permissions" element={<PermissionsMatrix />} />
                      <Route path="client-medications" element={<ClientMedicationsGrid />} />
                      <Route path="client-medications/create" element={<ClientMedicationForm mode="create" />} />
                      <Route path="client-medications/edit/:id" element={<ClientMedicationForm mode="edit" />} />
                      <Route path="client-medications/view/:id" element={<ClientMedicationForm mode="view" />} />
                      <Route path="client-food-forms" element={<ClientFoodFormsPage />} />
                      <Route path="client-forms" element={<ClientFormsPage />} />
                      <Route path="analytics" element={<AnalyticsPage />} />
                      <Route path="users" element={<UserManagement />} />
                      <Route path="external-resources" element={<ProtectedRoute requiredRole={['admin']}><ExternalResourcesPage /></ProtectedRoute>} />
                      <Route path="audit-logs" element={<ProtectedRoute requiredRole={['admin']}><AuditLogsPage /></ProtectedRoute>} />
                      <Route path="backups" element={<DataBackupPage />} />
                      <Route path="tasks" element={<Tasks />} />
                    </Routes>
                  </ProtectedRoute>
                } />

                {['/user/tasks', '/staff/tasks', '/medical/tasks'].map(path => <Route key={path} path={path} element={<ProtectedRoute requiredRole={['admin','user','facilitator','helper','medical_staff','medical_advisor']}><Tasks /></ProtectedRoute>} />)}

                {/* Medical staff routes */}
                <Route path="/medical/*" element={
                  <ProtectedRoute requiredRole={['medical_staff', 'medical_advisor', 'admin']}>
                    {isMedicalAdvisor ? (
                      <Routes>
                        <Route index element={<MedicalAdvisorDashboard />} />
                      <Route path="integration-content" element={<><IntegrationEmailContent reviewOnly /><IntegrationLibrary reviewOnly /></>} />
                        <Route path="launcher" element={<MedicalAdvisorDashboard />} />
                        <Route path="dashboard" element={<MedicalAdvisorDashboard />} />
                        <Route path="medical-dashboard" element={<MedicalAdvisorDashboard />} />
                        <Route path="review-requests" element={<MedicalReviewRequestsGrid />} />
                        <Route path="review-requests/new" element={<Unauthorized />} />
                        <Route path="review-requests/:id" element={<MedicalReviewWorkspaceRoute detail />} />
                        <Route path="review-requests/:id/edit" element={<MedicalReviewRequestsPage />} />
                        <Route path="review-groups/:id" element={<MedicalReviewGroupPage />} />
                        <Route path="medical-review-requests" element={<MedicalReviewRequestsGrid />} />
                        <Route path="medical-review-requests/new" element={<Unauthorized />} />
                        <Route path="medical-review-requests/:id" element={<MedicalReviewWorkspaceRoute detail />} />
                        <Route path="medical-review-requests/:id/edit" element={<MedicalReviewRequestsPage />} />
                        <Route path="*" element={<Unauthorized />} />
                      </Routes>
                    ) : (
                      <Routes>
                        <Route index element={<MedicalReviewRequestsGrid />} />
                      <Route path="integration-content" element={<><IntegrationEmailContent reviewOnly /><IntegrationLibrary reviewOnly /></>} />
                        <Route path="launcher" element={<ModuleLauncherPage />} />
                        <Route path="dashboard" element={<MedicalAdvisorDashboard />} />
                        <Route path="medical-dashboard" element={<MedicalAdvisorDashboard />} />
                        <Route path="tracking" element={<MedicalTrackingNew />} />
                        <Route path="medical-tracking" element={<MedicalTrackingNew />} />
                        <Route path="medical-artifacts" element={<MedicalArtifactsPage />} />
                        <Route path="medical-artifacts/new" element={<MedicalArtifactCreatePage />} />
                        <Route path="medical-artifacts/:id" element={<MedicalArtifactDetailPage />} />
                        <Route path="medical-artifacts/:id/edit" element={<MedicalArtifactDetailPage />} />
                        <Route path="medical-artifacts/:id/files/:fileIndex" element={<MedicalArtifactFileViewPage />} />
                        <Route path="file-uploads" element={<FileUploadsPage />} />
                        <Route path="medical-tracking/new" element={<MedicalTrackingCreatePage />} />
                        <Route path="tracking/:id" element={<MedicalTrackingDetail />} />
                        <Route path="medical-tracking/:id" element={<MedicalTrackingDetail />} />
                        <Route path="medical-tracking/:id/edit" element={<MedicalTrackingEditPage />} />
                        <Route path="medical-tracking/:id/view/:type" element={<MedicalTrackingFileViewPage />} />
                        <Route path="review-requests" element={<MedicalReviewRequestsGrid />} />
                        <Route path="review-requests/new" element={<MedicalReviewRequestEditorPage />} />
                        <Route path="review-requests/:id" element={<MedicalReviewWorkspaceRoute detail />} />
                        <Route path="review-requests/:id/edit" element={<MedicalReviewRequestsPage />} />
                        <Route path="review-groups/:id" element={<MedicalReviewGroupPage />} />
                        <Route path="medical-review-requests" element={<MedicalReviewRequestsGrid />} />
                        <Route path="medical-review-requests/new" element={<MedicalReviewRequestEditorPage />} />
                        <Route path="medical-review-requests/:id" element={<MedicalReviewWorkspaceRoute detail />} />
                        <Route path="medical-review-requests/:id/edit" element={<MedicalReviewRequestsPage />} />
                        <Route path="workflow" element={<WorkflowDashboard />} />
                        <Route path="workflow/bookings/:bookingId" element={<WorkflowDashboard />} />
                        <Route path="retreat-flow" element={<RetreatFlowPage />} />
                        <Route path="retreat-flow/:retreatId" element={<RetreatFlowPage />} />
                        <Route path="retreat-flow-library" element={<RetreatFlowLibraryPage />} />
                      <Route path="website-crm" element={<ProtectedRoute requiredRole={['admin']}><WebsiteCRM /></ProtectedRoute>} />
                      <Route path="announcements" element={<ProtectedRoute requiredRole={['admin']}><AnnouncementsPage /></ProtectedRoute>} />
                        <Route path="scheduled-reminders" element={<ScheduledRemindersPage />} />
                        <Route path="booking-step-deadlines" element={<BookingStepDeadlinesPage />} />
                        <Route path="medical-preparation" element={<ProtectedRoute requiredRole={['admin','medical_staff']}><MedicalPreparationWorkspace/></ProtectedRoute>}/>
                      <Route path="bookings/:bookingId/medication-stop-plan" element={<MedicationStopPlanPage />} />
                        <Route path="booking-flow" element={<BookingFlowPage />} />
                        <Route path="booking-flow/:bookingId" element={<BookingFlowPage />} />
                        <Route path="needs-attention" element={<NeedsAttentionPage />} />
                        <Route path="ir-notifications" element={<SubmissionNotificationsPage />} />
                        <Route path="booking-documents" element={<BookingDocumentsPage />} />
                        <Route path="booking-document-types" element={<BookingDocumentTypesPage />} />
                        <Route path="reserve-lists" element={<ReserveListsPage />} />
                        <Route path="flow-tasks" element={<FlowTaskInboxPage />} />
                        <Route path="review/:id" element={<MedicalAdvisorReview />} />
                        <Route path="medical-review/:id" element={<MedicalAdvisorReview />} />
                        <Route path="medical-review/:bookingId" element={<MedicalReviewDetail />} />
                        <Route path="medical-retreats" element={<MedicalRetreats />} />
                        <Route path="clients" element={<UnifiedClientManager />} />
                        <Route path="clients/add" element={<AddClient />} />
                        <Route path="potential-clients" element={<UnifiedClientManager />} />
                        <Route path="client/:clientId" element={<MedicalProfile />} />
                        <Route path="bookings" element={<BookingsGrid />} />
                        <Route path="bookings/new" element={<BookingEditorPage mode="create" />} />
                        <Route path="bookings/:bookingId" element={<BookingDetailRoute />} />
                        <Route path="bookings/:bookingId/edit" element={<BookingEditorPage mode="edit" />} />
                        <Route path="retreats" element={<RetreatsGrid />} />
                        <Route path="retreat-staffing" element={<RetreatStaffingPage />} />
                        <Route path="retreats/:retreatId/edit" element={<RetreatEditorPage />} />
                        <Route path="retreats/:retreatId/helpers" element={<RetreatStaffAssignmentsPage />} />
                        <Route path="retreats/:retreatId/pricing" element={<RetreatPricingPage />} />
                        <Route path="retreats/:retreatId/clients-print" element={<RetreatClientsPrintPage />} />
                        <Route path="retreats/:retreatId" element={<RetreatDetailRoute />} />
                        <Route path="retreats/:retreatId/:tab" element={<RetreatDetailRoute />} />
                        <Route path="retreat/:retreatId" element={<RetreatDetailRoute />} />
                        <Route path="retreat/:retreatId/:tab" element={<RetreatDetailRoute />} />
                        <Route path="retreat/ceremonies" element={<CeremoniesPage />} />
                        <Route path="retreat/bookings" element={<BookingsGrid />} />
                        <Route path="retreat-focus" element={<RetreatFocusModePage />} />
                        <Route path="ceremonies" element={<CeremoniesPage />} />
                        <Route path="reminders" element={<RemindersPage />} />
                        <Route path="contact-book" element={<ContactBookPage />} />
                        <Route path="communications" element={<CommunicationsPage />} />
                      <Route path="communications-settings" element={<ProtectedRoute requiredRole={['admin', 'medical_staff', 'facilitator', 'user']}><CommunicationsSettingsPage /></ProtectedRoute>} />
                        <Route path="assistant" element={<AssistantPage />} />
                      </Routes>
                    )}
                  </ProtectedRoute>
                } />

                {/* Helper routes */}
                <Route path="/helper/*" element={
                  <ProtectedRoute requiredRole={['helper', 'admin']}>
                    <Routes>
                      <Route index element={<HelperCurrentRetreatPage />} />
                      <Route path="current-retreat" element={<HelperCurrentRetreatPage />} />
                      <Route path="retreat-focus" element={<RetreatFocusModePage />} />
                    </Routes>
                  </ProtectedRoute>
                } />

                {/* Staff/Facilitator routes */}
                <Route path="/staff/*" element={
                  <ProtectedRoute requiredRole={['facilitator', 'medical_staff', 'admin']}>
                    <Routes>
                      <Route index element={<ModuleLauncherPage />} />
                      <Route path="launcher" element={<ModuleLauncherPage />} />
                      <Route path="bookings" element={<BookingsGrid />} />
                      <Route path="retreats" element={<RetreatsGrid />} />
                      <Route path="retreat-staffing" element={<RetreatStaffingPage />} />
                      <Route path="retreats/:retreatId/helpers" element={<RetreatStaffAssignmentsPage />} />
                      <Route path="retreats/:retreatId/edit" element={<RetreatEditorPage />} />
                      <Route path="retreats/:retreatId/pricing" element={<RetreatPricingPage />} />
                      <Route path="retreats/:retreatId/clients-print" element={<RetreatClientsPrintPage />} />
                      <Route path="retreats/:retreatId" element={<RetreatDetailRoute />} />
                      <Route path="retreats/:retreatId/:tab" element={<RetreatDetailRoute />} />
                      <Route path="retreat/:retreatId" element={<RetreatDetailRoute />} />
                      <Route path="retreat/:retreatId/:tab" element={<RetreatDetailRoute />} />
                      <Route path="retreat/ceremonies" element={<CeremoniesPage />} />
                      <Route path="retreat/bookings" element={<BookingsGrid />} />
                      <Route path="retreat/houses" element={<HousesGrid />} />
                      <Route path="retreat/booster-offers" element={<BoosterOffersPage />} />
                      <Route path="retreat-focus" element={<RetreatFocusModePage />} />
                      <Route path="ceremonies" element={<CeremoniesPage />} />
                      <Route path="houses" element={<HousesGrid />} />
                      <Route path="clients" element={<UnifiedClientManager />} />
                      <Route path="clients/add" element={<AddClient />} />
                      <Route path="potential-clients" element={<UnifiedClientManager />} />
                      <Route path="integration" element={<IntegrationRetreatsPage />} />
                      <Route path="integration/:retreatId" element={<IntegrationRetreatDetailPage />} />
                      <Route path="reminders" element={<RemindersPage />} />
                      <Route path="contact-book" element={<ContactBookPage />} />
                      <Route path="communications" element={<CommunicationsPage />} />
                      <Route path="communications-settings" element={<ProtectedRoute requiredRole={['admin', 'medical_staff', 'facilitator', 'user']}><CommunicationsSettingsPage /></ProtectedRoute>} />
                    </Routes>
                  </ProtectedRoute>
                } />

                {/* User routes */}
                <Route path="/user/*" element={
                  <ProtectedRoute requiredRole={['user', 'facilitator', 'medical_staff', 'admin']}>
                    <Routes>
                      <Route index element={<ModuleLauncherPage />} />
                      <Route path="launcher" element={<ModuleLauncherPage />} />
                      <Route path="clients" element={<UnifiedClientManager />} />
                      <Route path="clients/add" element={<AddClient />} />
                      <Route path="retreat-focus" element={<RetreatFocusModePage />} />
                      <Route path="reminders" element={<RemindersPage />} />
                      <Route path="contact-book" element={<ContactBookPage />} />
                      <Route path="communications" element={<CommunicationsPage />} />
                      <Route path="communications-settings" element={<ProtectedRoute requiredRole={['admin', 'medical_staff', 'facilitator', 'user']}><CommunicationsSettingsPage /></ProtectedRoute>} />
                    </Routes>
                  </ProtectedRoute>
                } />

                {/* Legacy routes for backwards compatibility - redirect to appropriate prefixed routes */}
                <Route path="/medical-dashboard" element={<ProtectedRoute requiredRole={['medical_staff', 'medical_advisor', 'admin']}><MedicalAdvisorDashboard /></ProtectedRoute>} />
                <Route path="/launcher" element={<ProtectedRoute>{isMedicalAdvisor ? <MedicalAdvisorDashboard /> : <ModuleLauncherPage />}</ProtectedRoute>} />
                <Route path="/medical-review/:bookingId" element={<ProtectedRoute requiredRole={['medical_staff', 'admin']}><MedicalReviewDetail /></ProtectedRoute>} />
                <Route path="/medical-retreats" element={<ProtectedRoute requiredRole={['medical_staff', 'admin']}><MedicalRetreats /></ProtectedRoute>} />
                <Route path="/medical-tracking" element={<ProtectedRoute><MedicalTrackingNew /></ProtectedRoute>} />
                <Route path="/medical-tracking/new" element={<ProtectedRoute><MedicalTrackingCreatePage /></ProtectedRoute>} />
                <Route path="/medical-tracking/:id" element={<ProtectedRoute><MedicalTrackingDetail /></ProtectedRoute>} />
                <Route path="/medical-tracking/:id/edit" element={<ProtectedRoute><MedicalTrackingEditPage /></ProtectedRoute>} />
                <Route path="/medical-tracking/:id/view/:type" element={<ProtectedRoute><MedicalTrackingFileViewPage /></ProtectedRoute>} />
                <Route path="/medical-artifacts/:id" element={<ProtectedRoute requiredRole={['medical_staff', 'admin']}><MedicalArtifactDetailPage /></ProtectedRoute>} />
                <Route path="/medical-artifacts/:id/edit" element={<ProtectedRoute requiredRole={['medical_staff', 'admin']}><MedicalArtifactDetailPage /></ProtectedRoute>} />
                <Route path="/medical-artifacts/:id/files/:fileIndex" element={<ProtectedRoute requiredRole={['medical_staff', 'admin']}><MedicalArtifactFileViewPage /></ProtectedRoute>} />
                <Route path="/file-uploads" element={<ProtectedRoute requiredRole={['medical_staff', 'admin']}><FileUploadsPage /></ProtectedRoute>} />
                <Route path="/medical-review-requests" element={<ProtectedRoute requiredRole={['medical_staff', 'medical_advisor', 'admin']}><MedicalReviewRequestsGrid /></ProtectedRoute>} />
                <Route path="/medical-review-requests/new" element={<ProtectedRoute requiredRole={['medical_staff', 'admin']}><MedicalReviewRequestEditorPage /></ProtectedRoute>} />
                <Route path="/medical-review-requests/:id" element={<ProtectedRoute requiredRole={['medical_staff', 'medical_advisor', 'admin']}><MedicalReviewWorkspaceRoute detail /></ProtectedRoute>} />
                <Route path="/medical-review-requests/:id/edit" element={<ProtectedRoute requiredRole={['medical_staff', 'medical_advisor', 'admin']}><MedicalReviewRequestsPage /></ProtectedRoute>} />
                <Route path="/medical-review-requests/*" element={<ProtectedRoute requiredRole={['medical_staff', 'medical_advisor', 'admin']}><MedicalReviewRequestsGrid /></ProtectedRoute>} />
                <Route path="/medical/client/:clientId" element={<ProtectedRoute requiredRole={['medical_staff', 'admin']}><MedicalClientView /></ProtectedRoute>} />
                <Route path="/admin/medical-review-requests" element={<ProtectedRoute><MedicalReviewRequestsGrid /></ProtectedRoute>} />
                <Route path="/admin/medical-review-requests/new" element={<ProtectedRoute><MedicalReviewRequestEditorPage /></ProtectedRoute>} />
                <Route path="/admin/medical-review-requests/:id" element={<ProtectedRoute><MedicalReviewWorkspaceRoute detail /></ProtectedRoute>} />
                <Route path="/admin/medical-review-requests/:id/edit" element={<ProtectedRoute><MedicalReviewRequestEditorPage /></ProtectedRoute>} />
                <Route path="/admin/medical-review-groups/:id" element={<ProtectedRoute requiredRole={['admin', 'medical_staff']}><MedicalReviewGroupPage /></ProtectedRoute>} />
                <Route path="/medical/review-requests" element={<ProtectedRoute><MedicalReviewRequestsPage /></ProtectedRoute>} />
                <Route path="/medical/review-requests/new" element={<ProtectedRoute requiredRole={['medical_staff', 'admin']}><MedicalReviewRequestEditorPage /></ProtectedRoute>} />
                <Route path="/medical/review-requests/:id" element={<ProtectedRoute><MedicalReviewRequestsPage /></ProtectedRoute>} />
                <Route path="/medical/review-requests/:id/edit" element={<ProtectedRoute><MedicalReviewRequestsPage /></ProtectedRoute>} />
                <Route path="/medical/review-groups/:id" element={<ProtectedRoute requiredRole={['medical_staff', 'medical_advisor', 'admin']}><MedicalReviewGroupPage /></ProtectedRoute>} />
                <Route path="/communications" element={<ProtectedRoute><CommunicationsPage /></ProtectedRoute>} />
                <Route path="/communications-settings" element={<ProtectedRoute requiredRole={['admin', 'medical_staff', 'facilitator', 'user']}><CommunicationsSettingsPage /></ProtectedRoute>} />
                <Route path="/admin/communications" element={<ProtectedRoute><CommunicationsPage /></ProtectedRoute>} />
                <Route path="/medical/communications" element={<ProtectedRoute><CommunicationsPage /></ProtectedRoute>} />
                <Route path="/assistant" element={<ProtectedRoute requiredRole={['admin', 'medical_staff']}><AssistantPage /></ProtectedRoute>} />
                <Route path="/admin/assistant" element={<ProtectedRoute requiredRole={['admin']}><AssistantPage /></ProtectedRoute>} />
                <Route path="/medical/assistant" element={<ProtectedRoute requiredRole={['medical_staff', 'admin']}><AssistantPage /></ProtectedRoute>} />
                <Route path="/contact-book" element={<ProtectedRoute><ContactBookPage /></ProtectedRoute>} />
                <Route path="/referrals/*" element={<ProtectedRoute requiredRole={['admin']}><ReferralsPage /></ProtectedRoute>} />
                <Route path="/admin/referrals/*" element={<ProtectedRoute requiredRole={['admin']}><ReferralsPage /></ProtectedRoute>} />
                <Route path="/admin/contact-book" element={<ProtectedRoute><ContactBookPage /></ProtectedRoute>} />
                <Route path="/medical/contact-book" element={<ProtectedRoute><ContactBookPage /></ProtectedRoute>} />
                <Route path="/staff/contact-book" element={<ProtectedRoute><ContactBookPage /></ProtectedRoute>} />
                <Route path="/user/contact-book" element={<ProtectedRoute><ContactBookPage /></ProtectedRoute>} />
                <Route path="/admin/launcher" element={<ProtectedRoute><ModuleLauncherPage /></ProtectedRoute>} />
                <Route path="/medical/launcher" element={<ProtectedRoute><ModuleLauncherPage /></ProtectedRoute>} />
                <Route path="/staff/launcher" element={<ProtectedRoute><ModuleLauncherPage /></ProtectedRoute>} />
                <Route path="/user/launcher" element={<ProtectedRoute><ModuleLauncherPage /></ProtectedRoute>} />
                <Route path="/workflow" element={<ProtectedRoute requiredRole={['medical_staff', 'admin']}><WorkflowDashboard /></ProtectedRoute>} />
                <Route path="/workflow/bookings/:bookingId" element={<ProtectedRoute requiredRole={['medical_staff', 'admin']}><WorkflowDashboard /></ProtectedRoute>} />
                <Route path="/retreat-flow" element={<ProtectedRoute requiredRole={['medical_staff', 'admin']}><RetreatFlowPage /></ProtectedRoute>} />
                <Route path="/retreat-flow/:retreatId" element={<ProtectedRoute requiredRole={['medical_staff', 'admin']}><RetreatFlowPage /></ProtectedRoute>} />
                <Route path="/retreat-flow-library" element={<ProtectedRoute requiredRole={['medical_staff', 'admin']}><RetreatFlowLibraryPage /></ProtectedRoute>} />
                <Route path="/booking-flow" element={<ProtectedRoute requiredRole={['medical_staff', 'admin']}><BookingFlowPage /></ProtectedRoute>} />
                <Route path="/booking-flow/:bookingId" element={<ProtectedRoute requiredRole={['medical_staff', 'admin']}><BookingFlowPage /></ProtectedRoute>} />
                <Route path="/booking-step-deadlines" element={<ProtectedRoute requiredRole={['medical_staff', 'admin']}><BookingStepDeadlinesPage /></ProtectedRoute>} />
                <Route path="/scheduled-reminders" element={<ProtectedRoute requiredRole={['medical_staff', 'admin']}><ScheduledRemindersPage /></ProtectedRoute>} />
                <Route path="/bookings/:bookingId/medication-stop-plan" element={<ProtectedRoute requiredRole={['medical_staff', 'admin']}><MedicationStopPlanPage /></ProtectedRoute>} />
                <Route path="/booking-documents" element={<ProtectedRoute requiredRole={['medical_staff', 'admin']}><BookingDocumentsPage /></ProtectedRoute>} />
                <Route path="/booking-document-types" element={<ProtectedRoute requiredRole={['medical_staff', 'admin']}><BookingDocumentTypesPage /></ProtectedRoute>} />
                <Route path="/reserve-lists" element={<ProtectedRoute><ReserveListsPage /></ProtectedRoute>} />
                <Route path="/admin/reserve-lists" element={<ProtectedRoute><ReserveListsPage /></ProtectedRoute>} />
                <Route path="/medical/reserve-lists" element={<ProtectedRoute><ReserveListsPage /></ProtectedRoute>} />
                <Route path="/staff/reserve-lists" element={<ProtectedRoute><ReserveListsPage /></ProtectedRoute>} />
                <Route path="/user/reserve-lists" element={<ProtectedRoute><ReserveListsPage /></ProtectedRoute>} />
                <Route path="/flow-tasks" element={<ProtectedRoute requiredRole={['medical_staff', 'admin']}><FlowTaskInboxPage /></ProtectedRoute>} />
                <Route path="/clients" element={<ProtectedRoute><UnifiedClientManager /></ProtectedRoute>} />
                <Route path="/clients/add" element={<ProtectedRoute><AddClient /></ProtectedRoute>} />
                <Route path="/clients/:clientId" element={<ProtectedRoute><ClientDetailsPage /></ProtectedRoute>} />
                <Route path="/screening" element={<ProtectedRoute><ScreeningClientsGrid /></ProtectedRoute>} />
                <Route path="/potential-clients" element={<ProtectedRoute><UnifiedClientManager /></ProtectedRoute>} />
                <Route path="/retreats" element={<ProtectedRoute><RetreatsGrid /></ProtectedRoute>} />
                <Route path="/retreats/:retreatId/edit" element={<ProtectedRoute><RetreatEditorPage /></ProtectedRoute>} />
                <Route path="/retreats/:retreatId/pricing" element={<ProtectedRoute><RetreatPricingPage /></ProtectedRoute>} />
                <Route path="/retreats/:retreatId/helpers" element={<ProtectedRoute><RetreatStaffAssignmentsPage /></ProtectedRoute>} />
                <Route path="/houses" element={<ProtectedRoute><HousesGrid /></ProtectedRoute>} />
                <Route path="/booster-offers" element={<ProtectedRoute><BoosterOffersPage /></ProtectedRoute>} />
                <Route path="/bookings" element={<ProtectedRoute><BookingsGrid /></ProtectedRoute>} />
                <Route path="/bookings/new" element={<ProtectedRoute><BookingEditorPage mode="create" /></ProtectedRoute>} />
                <Route path="/bookings/:bookingId" element={<ProtectedRoute><BookingDetailRoute /></ProtectedRoute>} />
                <Route path="/bookings/:bookingId/edit" element={<ProtectedRoute><BookingEditorPage mode="edit" /></ProtectedRoute>} />
                <Route path="/reminders" element={<ProtectedRoute><RemindersPage /></ProtectedRoute>} />
                <Route path="/payments" element={<ProtectedRoute><PaymentsPage /></ProtectedRoute>} />
                <Route path="/payments/scratchpad/*" element={<ProtectedRoute><PaymentScratchpadPage /></ProtectedRoute>} />
                <Route path="/payments/:id" element={<ProtectedRoute><PaymentEditorPage /></ProtectedRoute>} />
                <Route path="/payments/:id/edit" element={<ProtectedRoute><PaymentEditorPage /></ProtectedRoute>} />
                <Route path="/payments/joint/new" element={<ProtectedRoute><JointPaymentEditorPage /></ProtectedRoute>} />
                <Route path="/payments/receipts" element={<ProtectedRoute><PaymentReceiptsPage /></ProtectedRoute>} />
                <Route path="/revolut-payment-links" element={<ProtectedRoute requiredRole={['admin']}><RevolutPaymentLinksPage /></ProtectedRoute>} />
                <Route path="/expenses" element={<ProtectedRoute><ExpensesPage /></ProtectedRoute>} />
                <Route path="/expenses/categories" element={<ProtectedRoute><ExpenseTypesSettings /></ProtectedRoute>} />
                <Route path="/expenses/new" element={<ProtectedRoute><ExpenseEditorPage /></ProtectedRoute>} />
                <Route path="/expenses/:id" element={<ProtectedRoute><ExpenseDetailPage /></ProtectedRoute>} />
                <Route path="/expenses/:id/edit" element={<ProtectedRoute><ExpenseEditorPage /></ProtectedRoute>} />
                <Route path="/requirements" element={<ProtectedRoute><RequirementsGrid /></ProtectedRoute>} />
                <Route path="/languages" element={<ProtectedRoute><LanguagesSettings /></ProtectedRoute>} />
              </Routes>
              </RouteContentBoundary>
            </div>
          </div>
        </main>

        {/* Footer */}
        <footer className="workspace-footer">
          <div className="h-full flex items-center justify-center px-4">
            <span className="text-xs text-apple-gray-500">
              Provider Plus · Retreat operations
            </span>
          </div>
        </footer>
      </div>

      {/* Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/30 backdrop-blur-sm"
            onClick={() => setShowSettings(false)}
          />
          <div ref={settingsRef} role="dialog" aria-modal="true" aria-label="Currency settings" className="relative bg-white rounded-apple-xl shadow-apple-xl max-w-lg w-full max-h-[90dvh] overflow-y-auto">
            <RouteContentBoundary><CurrencySettings onClose={() => setShowSettings(false)} /></RouteContentBoundary>
          </div>
        </div>
      )}
    </div>
  );
};

export default AppleLayout;
