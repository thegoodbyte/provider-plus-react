import { StaffFocus, staffFocusModes } from '../workModes/staffFocus';
import { Activity as FiActivity, AlertTriangle as FiAlertTriangle, BarChart as FiBarChart, Bell as FiBell, Book as FiBook, BookOpen as FiBookOpen, Bookmark as FiBookmark, Briefcase as FiBriefcase, Calendar as FiCalendar, Camera as FiCamera, CheckSquare as FiCheckSquare, ChevronDown as FiChevronDown, ChevronLeft as FiChevronLeft, Clipboard as FiClipboard, Clock as FiClock, Cpu as FiCpu, CreditCard as FiCreditCard, Database as FiDatabase, DollarSign as FiDollarSign, Edit3 as FiEdit3, FileText as FiFileText, Folder as FiFolder, Globe as FiGlobe, Grid as FiGrid, Heart as FiHeart, Home as FiHome, Inbox as FiInbox, Layers as FiLayers, Link as FiLink, LogOut as FiLogOut, Mail as FiMail, Monitor as FiMonitor, MoreHorizontal as FiMoreHorizontal, Search as FiSearch, Settings as FiSettings, Share2 as FiShare2, Shield as FiShield, ShoppingBag as FiShoppingBag, User as FiUser, Users as FiUsers, X as FiX, Zap as FiZap } from 'lucide-react';
import { NAVIGATION, SETTINGS_LABEL, canShowNavigation, useNavigationPreferences } from '../navigation/navigation';
import React, { useCallback, useMemo, useState, useEffect, useRef } from 'react';
import { Tooltip } from 'antd';
import { api } from '../services/api';

interface AppleSidebarProps {
  activeItem: string;
  onItemClick: (item: string) => void;
  isOpen: boolean;
  onClose: () => void;
  onLogout: () => void;
  userRole?: string;
  user?: {
    email?: string;
    firstName?: string;
    lastName?: string;
    role?: string;
    originalRole?: string;
    impersonatedBy?: string;
    impersonationType?: string;
    navPreference?: 'full' | 'simple';
  } | null;
  appMode?: 'normal' | 'retreat' | 'shopping';
  selectedRetreatLabel?: string;
  focusedWorkMode?: boolean;
  staffFocus?: StaffFocus;
}

type MenuItem = {
  id: string;
  label: string;
  Icon: any;
};

type MenuSection = {
  id: string;
  label: string;
  Icon: any;
  items: MenuItem[];
};

const FULL_MENU_SECTIONS: MenuSection[] = [
  { id: 'home', label: 'Home', Icon: FiGrid, items: [{ id: 'launcher', label: NAVIGATION['launcher'].label, Icon: FiGrid }] },
  {
    id: 'clients',
    label: 'Clients',
    Icon: FiUsers,
    items: [
      { id: 'clients', label: 'Clients', Icon: FiUsers },
      { id: 'screening', label: 'Screenings', Icon: FiClipboard },
    ],
  },
  {
    id: 'retreats',
    label: 'Retreat Operations',
    Icon: FiCalendar,
    items: [
      { id: 'retreats', label: 'Retreats', Icon: FiCalendar },
      { id: 'retreat-staffing', label: NAVIGATION['retreat-staffing'].label, Icon: FiUsers },
      { id: 'ceremonies', label: 'Ceremonies', Icon: FiClock },
      { id: 'bookings', label: 'Bookings', Icon: FiBookOpen },
      { id: 'integration', label: 'Integration Calls', Icon: FiHeart },
      { id: 'houses', label: NAVIGATION['houses'].label, Icon: FiHome },
      { id: 'booster-offers', label: 'Booster Offers', Icon: FiZap },
      { id: 'retreat-flow', label: NAVIGATION['retreat-flow'].label, Icon: FiCalendar },
      { id: 'retreat-flow-library', label: NAVIGATION['retreat-flow-library'].label, Icon: FiLayers },
      { id: 'booking-flow', label: NAVIGATION['booking-flow'].label, Icon: FiCheckSquare },
      { id: 'booking-step-deadlines', label: 'Step Deadlines', Icon: FiCalendar },
      { id: 'scheduled-reminders', label: 'Scheduled Reminders', Icon: FiBell },
      { id: 'website-crm', label: NAVIGATION['website-crm'].label, Icon: FiGlobe },
      { id: 'announcements', label: NAVIGATION['announcements'].label, Icon: FiMail },
      { id: 'reserve-lists', label: 'Reserve Lists', Icon: FiBookmark },
      { id: 'booking-documents', label: 'Document Library', Icon: FiFileText },
      { id: 'booking-document-types', label: NAVIGATION['booking-document-types'].label, Icon: FiSettings },
    ],
  },
  {
    id: 'workflow',
    label: 'Booking Readiness',
    Icon: FiLayers,
    items: [
      { id: 'workflow', label: NAVIGATION['workflow'].label, Icon: FiLayers },
    ],
  },
  {
    id: 'medical',
    label: 'Medical',
    Icon: FiActivity,
    items: [
      { id: 'medical-dashboard', label: NAVIGATION['medical-dashboard'].label, Icon: FiMonitor },
      { id: 'medical-artifacts', label: NAVIGATION['medical-artifacts'].label, Icon: FiFileText },
      { id: 'medical-tracking', label: NAVIGATION['medical-tracking'].label, Icon: FiHeart },
      {id:'medical-preparation',label:NAVIGATION['medical-preparation'].label,Icon:FiHeart},
      { id: 'medical-review-requests', label: NAVIGATION['medical-review-requests'].label, Icon: FiInbox },
    ],
  },
  {
    id: 'forms',
    label: 'Client Forms',
    Icon: FiFileText,
    items: [
      { id: 'client-forms', label: NAVIGATION['client-forms'].label, Icon: FiFileText },
    ],
  },
  {
    id: 'payments',
    label: 'Payments',
    Icon: FiCreditCard,
    items: [
      { id: 'payments', label: NAVIGATION['payments'].label, Icon: FiCreditCard },
      { id: 'payment-scratchpad', label: 'Scratchpad', Icon: FiEdit3 },
      { id: 'payment-receipts', label: 'Receipts', Icon: FiFileText },
      { id: 'payment-requests', label: NAVIGATION['payment-requests'].label, Icon: FiFileText },
      { id: 'revolut-payment-links', label: 'Revolut Links', Icon: FiLink },
      { id: 'expenses', label: 'Expenses', Icon: FiDollarSign },
    ],
  },
  {
    id: 'operations',
    label: 'Operations',
    Icon: FiBriefcase,
    items: [
      { id: 'needs-attention', label: 'Needs Attention', Icon: FiAlertTriangle },
      { id: 'ir-notifications', label: 'Notifications', Icon: FiBell },
      { id: 'assistant', label: 'Assistant', Icon: FiCpu },
      { id: 'tasks', label: NAVIGATION['tasks'].label, Icon: FiCheckSquare },
      { id: 'reminders', label: 'Reminders', Icon: FiBell },
      { id: 'contact-book', label: 'Contact Book', Icon: FiBook },
      { id: 'referrals', label: 'Referrals', Icon: FiShare2 },
      { id: 'communications', label: NAVIGATION['communications'].label, Icon: FiMail },
    ],
  },
  {
    id: 'misc',
    label: 'Files & Reports',
    Icon: FiMoreHorizontal,
    items: [
      { id: 'file-uploads', label: 'File Uploads', Icon: FiFolder },
      { id: 'analytics', label: NAVIGATION['analytics'].label, Icon: FiBarChart },
    ],
  },
  {
    id: 'admin',
    label: 'Activity',
    Icon: FiShield,
    items: [
      { id: 'permissions', label: NAVIGATION['permissions'].label, Icon: FiShield },
      { id: 'users', label: NAVIGATION['users'].label, Icon: FiUser },
      { id: 'audit-logs', label: NAVIGATION['audit-logs'].label, Icon: FiActivity },
      { id: 'backups', label: NAVIGATION['backups'].label, Icon: FiDatabase },
      { id: 'languages', label: NAVIGATION['languages'].label, Icon: FiGlobe },
    ],
  },
];

const getNavigationRole = (userRole?: string) => {
  return userRole;
};

// "Simple view" (PPVC-1036, extended by PPVC-1070 to include Medical) is a per-user, backend-persisted
// preference (User.navPreference) that narrows the sidebar to these sections only. It is UI density
// only -- it must never gate route access (see ProtectedRoute/App.tsx), and it is intentionally
// independent of the StaffFocus work-mode system below (focusedWorkMode / staffFocus), which is a
// separate, opt-in, localStorage-backed feature.
export const SIMPLE_NAV_SECTION_IDS = ['home', 'clients', 'bookings-group', 'payments', 'retreats', 'medical'];

const getTextColor = (isActive: boolean = false): string => {
  return isActive ? 'var(--re-colors-ink)' : 'var(--re-colors-muted)';
};

const navigationAccent = { border:'var(--re-colors-line)', background:'var(--re-colors-primarySoft)', activeBackground:'var(--re-colors-primarySoft)', color:'var(--re-colors-primary)' };
const BOOKING_STEP_NAV_ACCENTS: Record<string, typeof navigationAccent> = {
  'retreat-flow':navigationAccent, 'retreat-flow-library':navigationAccent,
  'booking-flow':navigationAccent, 'booking-step-deadlines':navigationAccent,
};

const AppleSidebar: React.FC<AppleSidebarProps> = ({
  activeItem,
  onItemClick,
  isOpen,
  onClose,
  onLogout,
  userRole,
  user,
  appMode = 'normal',
  selectedRetreatLabel,
  focusedWorkMode = false,
  staffFocus = 'all'
}) => {
  const [isCollapsed, setIsCollapsed] = useState(() => {
    const saved = localStorage.getItem('sidebarCollapsed');
    return saved === 'true';
  });
  const preferences = useNavigationPreferences();
  const [mobile, setMobile] = useState(() => window.innerWidth < 768);
  useEffect(() => {
    const resize = () => setMobile(window.innerWidth < 768);
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  const [notificationCount, setNotificationCount] = useState(0);
  const [menuSearch, setMenuSearch] = useState('');
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() => {
    const saved = localStorage.getItem('sidebarOpenSections');
    if (!saved) return {};
    try {
      return JSON.parse(saved);
    } catch {
      return {};
    }
  });

  useEffect(() => {
    localStorage.setItem('sidebarCollapsed', isCollapsed.toString());
    window.dispatchEvent(new Event('sidebarCollapsedChange'));
  }, [isCollapsed]);

  useEffect(() => {
    localStorage.setItem('sidebarOpenSections', JSON.stringify(openSections));
  }, [openSections]);

  const navigationRole = getNavigationRole(userRole);
  const navPreference = user?.navPreference;

  const getMenuSectionsForRole = useCallback((): MenuSection[] => {
    switch (navigationRole) {
      case 'admin':
        return FULL_MENU_SECTIONS.filter((section) => section.items.length > 0);
      case 'medical_staff':
        return [
          { id: 'home', label: 'Home', Icon: FiGrid, items: [{ id: 'launcher', label: NAVIGATION['launcher'].label, Icon: FiGrid }] },
          {
            id: 'medical',
            label: 'Medical',
            Icon: FiActivity,
            items: [
              { id: 'medical-dashboard', label: NAVIGATION['medical-dashboard'].label, Icon: FiHome },
              { id: 'medical-artifacts', label: NAVIGATION['medical-artifacts'].label, Icon: FiFileText },
              { id: 'medical-tracking', label: NAVIGATION['medical-tracking'].label, Icon: FiHeart },
      {id:'medical-preparation',label:NAVIGATION['medical-preparation'].label,Icon:FiHeart},
              { id: 'review-requests', label: NAVIGATION['review-requests'].label, Icon: FiInbox },
              { id: 'medical', label: 'Medical Profiles', Icon: FiActivity },
              { id: 'integration-content', label: NAVIGATION['integration-content'].label, Icon: FiFileText },
            ],
          },
          {
            id: 'forms',
            label: 'Client Forms',
            Icon: FiFileText,
            items: [
              { id: 'client-forms', label: NAVIGATION['client-forms'].label, Icon: FiFileText },
            ],
          },
          {
            id: 'retreats',
            label: 'Retreat Operations',
            Icon: FiCalendar,
            items: [
              { id: 'workflow', label: NAVIGATION['workflow'].label, Icon: FiLayers },
              { id: 'medical-retreats', label: NAVIGATION['medical-retreats'].label, Icon: FiCalendar },
              { id: 'retreats', label: 'Retreats', Icon: FiCalendar },
              { id: 'retreat-staffing', label: NAVIGATION['retreat-staffing'].label, Icon: FiUsers },
              { id: 'ceremonies', label: 'Ceremonies', Icon: FiClock },
              { id: 'bookings', label: 'Bookings', Icon: FiBookOpen },
              { id: 'retreat-flow', label: NAVIGATION['retreat-flow'].label, Icon: FiCalendar },
              { id: 'retreat-flow-library', label: NAVIGATION['retreat-flow-library'].label, Icon: FiLayers },
              { id: 'booking-flow', label: NAVIGATION['booking-flow'].label, Icon: FiCheckSquare },
              { id: 'booking-step-deadlines', label: 'Step Deadlines', Icon: FiCalendar },
              { id: 'scheduled-reminders', label: 'Scheduled Reminders', Icon: FiBell },
              { id: 'booking-documents', label: 'Document Library', Icon: FiFileText },
              { id: 'booking-document-types', label: NAVIGATION['booking-document-types'].label, Icon: FiSettings },
            ],
          },
          {
            id: 'clients',
            label: 'Clients',
            Icon: FiUsers,
            items: [
              { id: 'clients', label: 'Clients', Icon: FiUsers },
              { id: 'screening', label: 'Screenings', Icon: FiClipboard },
            ],
          },
          { id: 'operations', label: 'Operations', Icon: FiBriefcase, items: [
            { id: 'assistant', label: 'Assistant', Icon: FiCpu },
            { id: 'communications', label: NAVIGATION['communications'].label, Icon: FiMail },
            { id: 'reminders', label: 'Reminders', Icon: FiBell },
          ] },
          { id: 'misc', label: 'Files & Reports', Icon: FiMoreHorizontal, items: [
            { id: 'file-uploads', label: 'File Uploads', Icon: FiFolder },
          ] },
        ];
      case 'medical_advisor':
        return [
          { id: 'medical', label: 'Medical', Icon: FiActivity, items: [
            { id: 'medical-dashboard', label: NAVIGATION['medical-dashboard'].label, Icon: FiMonitor },
            { id: 'review-requests', label: NAVIGATION['review-requests'].label, Icon: FiInbox },
            { id: 'integration-content', label: NAVIGATION['integration-content'].label, Icon: FiFileText },
          ] },
        ];
      case 'facilitator':
        return [
          { id: 'home', label: 'Home', Icon: FiGrid, items: [{ id: 'launcher', label: NAVIGATION['launcher'].label, Icon: FiGrid }] },
          { id: 'retreats', label: 'Retreat Operations', Icon: FiCalendar, items: [
            { id: 'integration', label: 'Integration Calls', Icon: FiHeart },
            { id: 'retreats', label: 'Retreats', Icon: FiCalendar },
            { id: 'retreat-staffing', label: NAVIGATION['retreat-staffing'].label, Icon: FiUsers },
            { id: 'ceremonies', label: 'Ceremonies', Icon: FiClock },
            { id: 'bookings', label: 'Bookings', Icon: FiBookOpen },
            { id: 'houses', label: NAVIGATION['houses'].label, Icon: FiHome },
            { id: 'booster-offers', label: 'Booster Offers', Icon: FiZap },
          ] },
          { id: 'clients', label: 'Clients', Icon: FiUsers, items: [
            { id: 'clients', label: 'Clients', Icon: FiUsers },
            { id: 'screening', label: 'Screenings', Icon: FiClipboard },
          ] },
          { id: 'operations', label: 'Operations', Icon: FiBriefcase, items: [
            { id: 'reminders', label: 'Reminders', Icon: FiBell },
            { id: 'communications', label: NAVIGATION['communications'].label, Icon: FiMail },
          ] },
        ];
      case 'helper':
        return [
          {
            id: 'helper',
            label: 'Current Retreat',
            Icon: FiActivity,
            items: [
              { id: 'current-retreat', label: 'EKG & BP Entry', Icon: FiActivity },
            ],
          },
        ];
      case 'user':
        return [
          { id: 'home', label: 'Home', Icon: FiGrid, items: [{ id: 'launcher', label: NAVIGATION['launcher'].label, Icon: FiGrid }] },
          { id: 'clients', label: 'Clients', Icon: FiUsers, items: [{ id: 'clients', label: 'Clients', Icon: FiUsers }] },
          { id: 'communications', label: NAVIGATION['communications'].label, Icon: FiBell, items: [{ id: 'reminders', label: 'Reminders', Icon: FiBell }] },
        ];
      default:
        return [
          { id: 'home', label: 'Home', Icon: FiGrid, items: [{ id: 'launcher', label: NAVIGATION['launcher'].label, Icon: FiGrid }] },
          { id: 'clients', label: 'Clients', Icon: FiUsers, items: [{ id: 'clients', label: 'Clients', Icon: FiUsers }] },
        ];
    }
  }, [navigationRole]);

  const menuSections = useMemo(() => {
    if (focusedWorkMode && navigationRole === 'admin') return [{ id: 'medical-work-mode', label: 'Medical work mode', Icon: FiLayers, items: [
      { id: 'work-modes', label: 'Work sessions', Icon: FiCheckSquare },
      ...['medical-artifacts', 'medical-review-requests'].filter(id => canShowNavigation(id, navigationRole, preferences)).map(id => ({ id, label: NAVIGATION[id]?.label || id, Icon: FiFileText }))
    ] }];
    if (navigationRole === 'admin' && staffFocus !== 'all') return [{ id:'staff-focus',label:staffFocusModes[staffFocus].label,Icon:FiLayers,items:[{id:'focus',label:'Choose work mode',Icon:FiGrid},...staffFocusModes[staffFocus].items.filter(id=>canShowNavigation(id,navigationRole,preferences)).map(id=>({id,label:NAVIGATION[id]?.label || ({'work-modes':'Medical work sessions','payment-scratchpad':'Scratchpad','payment-receipts':'Receipts','bookings':'Bookings','retreats':'Retreats','booking-step-deadlines':'Step deadlines','scheduled-reminders':'Scheduled reminders','booking-documents':'Document library','needs-attention':'Needs attention'} as Record<string,string>)[id] || id,Icon:FiCheckSquare}))] }];
    let roleSections = getMenuSectionsForRole();
    if (canShowNavigation('tasks', navigationRole, preferences) && !roleSections.some(section => section.items.some(item => item.id === 'tasks'))) {
      const item = { id: 'tasks', label: NAVIGATION.tasks.label, Icon: FiCheckSquare };
      roleSections = roleSections.some(section => section.id === 'operations')
        ? roleSections.map(section => section.id === 'operations' ? {...section, items: [...section.items, item]} : section)
        : [...roleSections, {id: 'operations', label: 'Operations', Icon: FiBriefcase, items: [item]}];
    }
    if (appMode === 'shopping') {
      return [{
        id: 'shopping',
        label: 'Shopping',
        Icon: FiShoppingBag,
        items: [{ id: 'expenses', label: 'Receipts & expenses', Icon: FiCamera }],
      }];
    }
    if (appMode === 'retreat') {
      return [{
        id: 'retreat-mode',
        label: selectedRetreatLabel || 'This retreat',
        Icon: FiCalendar,
        items: [{ id: 'selected-retreat', label: 'Retreat dashboard', Icon: FiGrid }],
      }];
    }
    const setup: MenuItem[] = [];
    if (canShowNavigation('communications-settings', navigationRole, preferences)) setup.push({ id: 'communications-settings', label: NAVIGATION['communications-settings'].label, Icon: FiMail });
    const readiness: MenuItem[] = [];
    const daily = roleSections.map(section => ({ ...section, items: section.items
      .filter(item => canShowNavigation(item.id, navigationRole, preferences))
      .map(item => ({ ...item, label: NAVIGATION[item.id]?.label || item.label }))
      .filter(item => {
        if (['workflow', 'booking-flow'].includes(item.id)) { readiness.push(item); return false; }
        if (NAVIGATION[item.id]?.setup) { setup.push(item); return false; }
        return true;
      })
    })).filter(section => section.items.length);
    if (navigationRole === 'admin') daily.unshift({ id: 'work-mode-launcher', label: 'Focused work', Icon: FiLayers, items: [{ id: 'focus', label: 'Choose work mode', Icon: FiCheckSquare }] });
    if (readiness.length) daily.splice(Math.min(3, daily.length), 0, { id: 'workflow', label: 'Booking Readiness', Icon: FiLayers, items: readiness.sort((a, b) => Number(b.id === 'workflow') - Number(a.id === 'workflow')) });
    if (navigationRole === 'admin') {
      const bookingIds=['bookings','workflow','booking-flow','booking-step-deadlines','scheduled-reminders','booking-documents'];
      const bookingItems:MenuItem[]=[];
      for(const section of daily) section.items=section.items.filter(item=>{if(bookingIds.includes(item.id)){bookingItems.push(item);return false;}return true;});
      for(let i=setup.length-1;i>=0;i--)if(['retreat-flow','retreat-flow-library','booking-document-types','requirements','announcements'].includes(setup[i].id))setup.splice(i,1);
      bookingItems.sort((a,b)=>bookingIds.indexOf(a.id)-bookingIds.indexOf(b.id));
      bookingItems.push({id:'booking-settings',label:'Booking settings',Icon:FiSettings});
      daily.splice(2,0,{id:'bookings-group',label:'Bookings',Icon:FiBookOpen,items:bookingItems});
    }
    const dailySections = daily.filter(section => section.items.length);
    // Simple view (PPVC-1036): show only the core sections, never Settings & Setup, and never
    // restrict which routes are reachable -- this only changes what the sidebar renders.
    if (navPreference === 'simple') {
      // Operations is hidden in Simple view. Keep the permitted partner directory
      // alongside payments so admins can still reach referral commissions.
      const referrals = dailySections.find(section => section.id === 'operations')
        ?.items.find(item => item.id === 'referrals');
      return dailySections
        .filter(section => SIMPLE_NAV_SECTION_IDS.includes(section.id))
        .map(section => section.id === 'payments' && referrals
          ? { ...section, items: [...section.items, referrals] }
          : section);
    }
    return [...dailySections, ...(setup.length ? [{ id: 'setup', label: SETTINGS_LABEL, Icon: FiSettings, items: setup }] : [])];
  }, [focusedWorkMode, staffFocus, appMode, getMenuSectionsForRole, selectedRetreatLabel, navigationRole, preferences, navPreference]);

  const normalizedMenuSearch = menuSearch.trim().toLocaleLowerCase();
  const visibleMenuSections = useMemo(() => {
    if (!normalizedMenuSearch) return menuSections;

    return menuSections
      .map((section) => ({
        ...section,
        items: section.items.filter((item) =>
          `${item.label} ${item.id.replace(/-/g, ' ')} ${NAVIGATION[item.id]?.aliases || ''}`
            .toLocaleLowerCase()
            .includes(normalizedMenuSearch)
        ),
      }))
      .filter((section) => section.items.length > 0);
  }, [menuSections, normalizedMenuSearch]);

  const isExpanded = !isCollapsed || (isOpen && mobile);
  const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
  const displayEmail = user?.email || '';
  const displayRole =
    navigationRole === 'admin' ? 'Administrator' :
    navigationRole === 'medical_staff' ? 'Medical Staff' :
    navigationRole === 'medical_advisor' ? 'Medical Advisor' :
    navigationRole === 'facilitator' ? 'Facilitator' :
    navigationRole === 'helper' ? 'Helper' :
    navigationRole === 'user' ? 'User' : 'User';

  useEffect(() => {
    let mounted = true;
    const loadNotificationCount = async () => {
      try {
        const response = await api.get('/submission-notifications/unread-count');
        if (mounted) setNotificationCount(Number(response.data?.count || 0));
      } catch {
        // Keep navigation usable if the count endpoint is temporarily unavailable.
      }
    };
    loadNotificationCount();
    const timer = window.setInterval(loadNotificationCount, 60000);
    window.addEventListener('notifications-updated', loadNotificationCount);
    return () => {
      mounted = false;
      window.clearInterval(timer);
      window.removeEventListener('notifications-updated', loadNotificationCount);
    };
  }, [activeItem]);

  useEffect(() => {
    const activeSection = menuSections.find((section) => section.items.some((item) => item.id === activeItem));
    if (activeSection) {
      setOpenSections((prev) => ({ ...prev, [activeSection.id]: true }));
    }
  }, [activeItem, menuSections]);

  const sidebarRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!isOpen || !mobile) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    sidebarRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const trapFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const controls = Array.from(sidebarRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input, a[href], select, [tabindex="0"]') || []).filter(element => element.getClientRects().length > 0);
      const first = controls[0]; const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', trapFocus);
    return () => { document.removeEventListener('keydown', trapFocus); previousFocus?.focus(); };
  }, [isOpen, mobile]);

  const handleToggleCollapse = () => {
    setIsCollapsed(!isCollapsed);
  };

  const toggleSection = (sectionId: string) => {
    setOpenSections((prev) => ({ ...prev, [sectionId]: !prev[sectionId] }));
  };

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="md:hidden fixed inset-0 bg-black/30 backdrop-blur-sm z-40"
          onClick={onClose}
        />
      )}

      {/* Sidebar */}
      <aside
        ref={sidebarRef}
        id="workspace-navigation"
        inert={mobile && !isOpen}
        className={`workspace-sidebar
          fixed top-0 left-0 h-full z-40
          bg-white/80 backdrop-blur-xl
          border-r border-apple-gray-200
          transform transition-all duration-300 ease-in-out
          ${isOpen ? 'translate-x-0' : '-translate-x-full'}
          md:translate-x-0
          ${isExpanded ? 'w-64' : 'w-20'}
        `}
      >
        <nav aria-label="Main navigation" className="h-full flex flex-col">
          {/* Header */}
          <div className={`px-4 py-5 border-b border-apple-gray-100 ${!isExpanded && 'px-2 py-4'}`}>
            <div className="flex items-center justify-between">
              {/* Mobile close button */}
              <button
                aria-label="Close menu"
                className="md:hidden p-2 -ml-2 text-apple-gray-500 hover:text-apple-gray-700"
                onClick={onClose}
              >
                {React.createElement(FiX as any, { className: "w-5 h-5" })}
              </button>
            </div>

            <div className={`flex items-center gap-3 ${!isExpanded && 'justify-center'}`}>
              <div className="w-10 h-10 rounded-apple overflow-hidden bg-white flex items-center justify-center flex-shrink-0 border border-apple-gray-100">
                <img
                  src={`${process.env.PUBLIC_URL}/images/icon/retreategnine.png`}
                  alt="Provider Plus"
                  className="w-full h-full object-contain p-1"
                />
              </div>
              {isExpanded && (
                <span className="workspace-brand text-lg font-semibold text-apple-gray-900 whitespace-nowrap">
                  Provider Plus
                </span>
              )}
            </div>
          </div>

          {/* Collapse Toggle Button (Desktop only) */}
          <div className={`hidden md:block px-3 pt-4 pb-2 ${!isExpanded && 'px-2'}`}>
            <button
              onClick={handleToggleCollapse}
              className="w-full flex items-center justify-center p-2 rounded-apple hover:bg-apple-gray-100 transition-colors"
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {React.createElement(FiChevronLeft as any, {
                className: `w-5 h-5 text-apple-gray-500 transition-transform duration-300 ${!isExpanded && 'rotate-180'}`
              })}
              {isExpanded && (
                <span className="ml-2 text-sm text-apple-gray-600">
                  Collapse
                </span>
              )}
            </button>
          </div>

          {/* Navigation Items */}
          <div className="flex-1 overflow-y-auto py-2">
            {isExpanded && (
              <div className="px-3 pb-2">
                <label htmlFor="sidebar-menu-search" className="sr-only">
                  Search menu
                </label>
                <div className="relative">
                  {React.createElement(FiSearch as any, {
                    className: "pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-apple-gray-400",
                  })}
                  <input
                    id="sidebar-menu-search"
                    type="search"
                    value={menuSearch}
                    onChange={(event) => setMenuSearch(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') setMenuSearch('');
                    }}
                    placeholder="Filter menu..."
                    className="w-full rounded-apple border border-apple-gray-200 bg-white/80 py-2 pl-9 pr-8 text-sm text-apple-gray-900 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                  />
                  {menuSearch && (
                    <button
                      type="button"
                      onClick={() => setMenuSearch('')}
                      aria-label="Clear menu search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-apple-gray-400 hover:bg-apple-gray-100 hover:text-apple-gray-700"
                    >
                      {React.createElement(FiX as any, { className: "h-4 w-4" })}
                    </button>
                  )}
                </div>
              </div>
            )}
            <ul className={`px-3 space-y-1 ${!isExpanded && 'px-2'}`}>
              {visibleMenuSections.map((section) => {
                const directSection = section.items.length === 1 && section.label === section.items[0].label;
                const sectionIsActive = section.items.some((item) => item.id === activeItem);
                const sectionIsOpen = Boolean(normalizedMenuSearch) || openSections[section.id] || sectionIsActive;
                const SectionIcon = section.Icon;
                const sectionTextColor = getTextColor(sectionIsActive);
                const sectionButton = (
                  <button
                    aria-current={directSection && sectionIsActive ? 'page' : undefined}
                    aria-expanded={!directSection ? isExpanded && sectionIsOpen : undefined}
                    onClick={() => isExpanded && !directSection ? toggleSection(section.id) : onItemClick(section.items[0]?.id || section.id)}
                    style={{
                      backgroundColor: 'transparent',
                      color: sectionTextColor,
                      borderColor: sectionIsActive ? 'rgba(17, 24, 39, 0.24)' : 'transparent',
                      borderWidth: '1px',
                    }}
                    className={`
                      workspace-nav-section w-full flex items-center gap-3 px-3 py-2 rounded-apple
                      transition-all duration-200 text-left
                      border hover:bg-transparent hover:border-apple-gray-300 hover:shadow-sm
                      ${!isExpanded && 'justify-center px-2'}
                    `}
                  >
                    {React.createElement(SectionIcon as any, { className: "w-5 h-5 flex-shrink-0" })}
                    {isExpanded && (
                      <>
                        <span className={`text-sm font-semibold whitespace-nowrap ${sectionIsActive ? 'font-bold' : ''}`}>
                          {section.label}
                        </span>
                        {!directSection && React.createElement(FiChevronDown as any, {
                          className: `ml-auto w-4 h-4 transition-transform ${sectionIsOpen ? 'rotate-180' : ''}`
                        })}
                      </>
                    )}
                  </button>
                );

                if (!isExpanded) {
                  return (
                    <li key={section.id}>
                      <Tooltip
                        title={section.label}
                        placement="right"
                        arrow
                        mouseEnterDelay={0.2}
                      >
                        {sectionButton}
                      </Tooltip>
                    </li>
                  );
                }

                return (
                  <li key={section.id}>
                    {sectionButton}
                    {sectionIsOpen && !directSection && (
                      <ul className="mt-1 ml-3 space-y-1 border-l border-apple-gray-200 pl-2">
                        {section.items.map((item) => {
                          const isActive = activeItem === item.id;
                          const IconComponent = item.Icon;
                          const accent = BOOKING_STEP_NAV_ACCENTS[item.id];
                          return (
                            <li key={item.id}>
                              <button
                                aria-current={isActive ? 'page' : undefined}
                                title={NAVIGATION[item.id]?.description}
                                onClick={() => {
                                  setMenuSearch('');
                                  onItemClick(item.id);
                                }}
                                style={{
                                  backgroundColor: accent ? (isActive ? accent.activeBackground : accent.background) : 'transparent',
                                  borderColor: accent ? accent.border : isActive ? 'rgba(17, 24, 39, 0.24)' : 'transparent',
                                  borderWidth: '1px',
                                  boxShadow: accent ? `inset 3px 0 0 ${accent.border}` : undefined,
                                }}
                                className={`
                                  workspace-nav-item w-full flex items-center gap-2 rounded-apple px-3 py-1.5 text-left
                                  transition-all duration-200
                                  border hover:bg-transparent hover:border-apple-gray-300 hover:shadow-sm
                                  ${isActive ? 'text-gray-950 shadow-none' : 'text-apple-gray-700 hover:text-apple-gray-950'}
                                `}
                              >
                                {React.createElement(IconComponent as any, {
                                  className: "w-4 h-4 flex-shrink-0",
                                  style: accent ? { color: accent.color } : undefined,
                                })}
                                <span className={`text-sm whitespace-normal text-left ${isActive ? 'font-semibold' : 'font-medium'}`}>
                                  {item.label}
                                </span>
                                {item.id === 'ir-notifications' && notificationCount > 0 && (
                                  <span className="ml-auto min-w-5 rounded-full bg-red-600 px-1.5 py-0.5 text-center text-xs font-bold text-white">
                                    {notificationCount}
                                  </span>
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
            {isExpanded && normalizedMenuSearch && visibleMenuSections.length === 0 && (
              <p className="px-5 py-6 text-center text-sm text-apple-gray-500">
                No menu items found
              </p>
            )}
          </div>

          {/* User Section */}
          <div className={`border-t border-apple-gray-100 p-4 ${!isExpanded && 'p-2'}`}>
            {/* User info */}
            <div className={`px-3 py-2 mb-2 ${!isExpanded && 'px-1 py-1'}`}>
              <div className={`flex items-center gap-3 ${!isExpanded && 'justify-center'}`}>
                <div className="w-8 h-8 bg-apple-gray-200 rounded-full flex items-center justify-center flex-shrink-0">
                  <span className="text-apple-gray-600 text-xs font-medium">
                    {userRole?.[0]?.toUpperCase() || 'U'}
                  </span>
                </div>
                {isExpanded && (
                  <div className="flex-1 min-w-0">
                    {displayName && (
                      <p className="text-sm font-medium text-apple-gray-800 truncate">
                        {displayName}
                      </p>
                    )}
                    {displayEmail && (
                      <p className="text-xs text-apple-gray-600 truncate">
                        {displayEmail}
                      </p>
                    )}
                    <p className="text-xs text-apple-gray-500 truncate">
                      {displayRole}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Logout button */}
            {!isExpanded ? (
              <Tooltip title="Sign Out" placement="right" arrow>
                <button
                  onClick={onLogout}
                  className="
                    w-full flex items-center justify-center p-2 rounded-apple
                    text-apple-gray-600 hover:bg-apple-gray-100
                    transition-all duration-200
                  "
                >
                  {React.createElement(FiLogOut as any, { className: "w-5 h-5" })}
                </button>
              </Tooltip>
            ) : (
              <button
                onClick={onLogout}
                className="
                  w-full flex items-center gap-3 px-3 py-2 rounded-apple
                  text-apple-gray-600 hover:bg-apple-gray-100
                  transition-all duration-200
                "
              >
                {React.createElement(FiLogOut as any, { className: "w-5 h-5 flex-shrink-0" })}
                <span className="text-sm font-medium whitespace-nowrap">Sign Out</span>
              </button>
            )}
          </div>
        </nav>
      </aside>
    </>
  );
};

export default AppleSidebar;
