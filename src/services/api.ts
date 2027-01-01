import { isFinanceWorkspace } from '../finance/financeScope';
import { completeReferralReport, ReferralReportPage } from './referralReportPages';
import { createClient as createContractClient } from '../generated/contracts/sdk/client';
import { contactBookControllerFindAll, contactBookControllerFindOne, contactBookControllerCreate, contactBookControllerUpdate, contactBookControllerRemove } from '../generated/contracts/sdk/sdk.gen';
import { ExpenseReceiptItemization } from '../types';
import type { AllocationBoard } from '../components/RoomAllocationBoard';
import type { RetreatWorkflowSummary } from '../types/workflowSummary';
import axios, { AxiosRequestConfig } from 'axios';
import { Retreat, EventTypeConfig, House, Client, ContactBookEntry, RetreatClient, ClientMedical, Requirement, ClientRequirement, Reminder, ExpenseType, RetreatExpense, ExpenseSummary, Payment, PaymentSummary, PaymentRequest, ScreeningClient, Ceremony, CeremonyParticipant, MedicalItem, MedicalArtifact, MedicalArtifactCreateInput, MedicalReviewRequest, MedicalReviewGroup, FileUpload, BookingFlowActionLog, BookingFlowItem, BookingFlowTemplate, BookingDocument, BookingDocumentType, BookingDocumentContent, MailSettings, EmailTemplate, EmailTemplateSeedOption, EmailAsset, SentEmail, RetreatArtifactSubmissionsResponse, BloodPressureReading, BoosterOffer } from '../types';
import { authService } from './authService';
import { cacheService } from './cacheService';
import { API_BASE_URL } from '../config/api.config';
import type { Referral, ReferralReportRow, ReferralNotificationSettings } from '../types';


const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true, // Enable sending cookies and auth headers with CORS
  headers: {
    'Content-Type': 'application/json',
  },
});

// Generated methods share the existing Axios instance and its auth/error interceptors.
const contractClient = createContractClient({ axios: api, baseURL: API_BASE_URL, throwOnError: true });

// Add auth token to requests
api.interceptors.request.use(
  (config) => {
    // Screens own mutation errors so their form/toast stays mounted and there
    // is no competing application-wide error popup. Explicit policies win.
    if (!['get', 'head', 'options'].includes(String(config.method || 'get').toLowerCase()) && (config as ReadOptions).suppressGlobalError === undefined) {
      (config as ReadOptions).suppressGlobalError = true;
    }
    if ((config as any).publicQuickAccess) {
      delete config.headers.Authorization;
      delete config.headers['X-Work-Mode'];
      return config;
    }
    if (isFinanceWorkspace()) config.headers['X-Work-Mode'] = 'payments';
    const token = authService.getToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Handle 401 responses
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 403 && isFinanceWorkspace()) window.dispatchEvent(new Event('staff-access-change'));
    if (error.response?.status === 401) {
      if ((error.config as any)?.suppressAuthRedirect) {
        return Promise.reject(error);
      }
      // Token expired or invalid
      authService.logout();
      window.location.href = '/';
    }
    return Promise.reject(error);
  }
);

export const environmentApi = {
  status: () => api.get('/environment/status'),
  capture: () => api.get('/environment/capture'),
  capturedMessage: (id: string) => api.get(`/environment/capture/${id}`),
};
export type ReadOptions = AxiosRequestConfig & { suppressGlobalError?: boolean };

// Inline error owners use independent, fresh requests. Sharing a pending request
// with a global-error caller would also share its modal/error policy.
const readGet = <T,>(key: string, url: string, options?: ReadOptions) =>
  options?.suppressGlobalError ? api.get<T>(url, options) : cachedGet<T>(key, () => api.get<T>(url, options));

// Helper function to cache GET requests
const cachedGet = async <T>(key: string, fetcher: () => Promise<any>, ttl: number = 60000): Promise<any> => {
  if (isFinanceWorkspace()) return fetcher();
  const cached = cacheService.get<T>(key);
  if (cached) {
    return { data: cached };
  }
  const pending = cacheService.getPending<any>(key);
  if (pending) return pending;
  const request = fetcher().then((response) => {
    // A mutation can invalidate this request while it is still in flight.
    if (cacheService.getPending(key) === request) cacheService.set(key, response.data, ttl);
    return response;
  });
  return cacheService.setPending(key, request);
};

const invalidateBookingRequirements = () => {
  cacheService.clearPattern('booking-flow:booking-requirements:');
};

const invalidateBookingDocumentDependents = () => {
  cacheService.clearPattern('booking-documents:');
  cacheService.clearPattern('booking-flow:items:');
  cacheService.clearPattern('booking-flow:workflow-snapshot:');
  invalidateBookingRequirements();
};

export interface RetreatCloseoutStep {
  key: string; section: string; title: string; prompt: string; tool?: string;
  notes: string; owner: string; dueDate: string; suggestedDate?: string;
  completed: boolean; completedAt?: string; revision: number;
}
export const retreatCloseoutApi = {
  get: (id: string) => api.get<RetreatCloseoutStep[]>(`/retreats/${id}/closeout`),
  save: (id: string, step: RetreatCloseoutStep) => api.patch<RetreatCloseoutStep>(`/retreats/${id}/closeout/${step.key}`, {
    notes: step.notes, owner: step.owner, dueDate: step.dueDate, completed: step.completed, revision: step.revision,
  }),
};
export const retreatsApi = {
  getEventTypes: () => cachedGet<Record<string, EventTypeConfig>>('retreats:event-types', () => api.get<Record<string, EventTypeConfig>>('/retreats/event-types'), 60000),
  getWebsiteContentDefaults: () => api.get<{ includedItems: Record<string, string[]> }>('/retreats/website-content-defaults'),
  updateWebsiteContentDefaults: (includedItems: Record<string, string[]>) => api.patch('/retreats/website-content-defaults', { includedItems }),
  getAll: (options?: ReadOptions) => readGet<Retreat[]>('retreats:all', '/retreats', options),
  setDisabled: async (id: string, disabled: boolean) => {
    const response = await api.patch<Retreat>(`/retreats/${id}/disabled`, { disabled });
    cacheService.clearPattern('retreats:');
    return response;
  },
  getUpcomingRetreats: () => cachedGet<any>('retreats:upcoming', () => api.get<any>('/retreats?status=upcoming'), 30000),
  getOne: (id: string) => cachedGet<Retreat>(`retreats:${id}`, () => api.get<Retreat>(`/retreats/${id}`)),
  create: (data: Omit<Retreat, '_id'>) => {
    cacheService.clearPattern('retreats:');
    return api.post<Retreat>('/retreats', data);
  },
  update: (id: string, data: Partial<Retreat>) => {
    cacheService.clearPattern('retreats:');
    return api.patch<Retreat>(`/retreats/${id}`, data);
  },
  uploadHeroImage: (id: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    cacheService.clearPattern('retreats:');
    return api.post<{ retreat: Retreat; heroImageUrl: string }>(`/retreats/${id}/hero-image`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  getHeroImageUrl: (id: string) => api.get<{ heroImageUrl: string | null; source?: 'retreat' | 'house' }>(`/retreats/${id}/hero-image-url`),
  clearHeroImage: (id: string) => {
    cacheService.clearPattern('retreats:');
    return api.delete<{ retreat: Retreat; heroImageUrl: string | null; source?: 'retreat' | 'house' }>(`/retreats/${id}/hero-image`);
  },
  delete: (id: string) => {
    cacheService.clearPattern('retreats:');
    return api.delete(`/retreats/${id}`);
  },
};

export const launcherConfigApi = {
  // Per-user module layout, rarely edited -- 5 minute cache.
  get: () => cachedGet<{ assignments: Array<{ moduleId: string; ring: 'inner' | 'outer' | 'hidden' }> }>('launcher-config', () => api.get('/launcher-config'), 300000),
  save: (assignments: Array<{ moduleId: string; ring: 'inner' | 'outer' | 'hidden' }>) => {
    cacheService.clearPattern('launcher-config');
    return api.patch('/launcher-config', { assignments });
  },
};

export const roomAllocationApi = {
  get: (retreatId: string) => api.get<AllocationBoard>(`/retreats/${retreatId}/room-allocation`, { suppressGlobalError: true } as ReadOptions),
  change: (retreatId: string, data: { revision: number; action: 'configure' | 'assign' | 'refresh'; roomId?: string; availableBeds?: number; bed?: number; bookingId?: string | null }) => api.patch<AllocationBoard>(`/retreats/${retreatId}/room-allocation`, data, { suppressGlobalError: true } as ReadOptions),
};

export const housesApi = {
  getAll: () => cachedGet<House[]>('houses:all', () => api.get<House[]>('/houses'), 300000), // 5 minutes - houses don't change often
  getOne: (id: string) => cachedGet<House>(`houses:${id}`, () => api.get<House>(`/houses/${id}`), 300000),
  create: (data: Omit<House, '_id'>) => {
    cacheService.clearPattern('houses:');
    return api.post<House>('/houses', data);
  },
  update: (id: string, data: Partial<House>) => {
    cacheService.clearPattern('houses:');
    return api.patch<House>(`/houses/${id}`, data);
  },
  uploadHeroImage: (id: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    cacheService.clearPattern('houses:');
    cacheService.clearPattern('retreats:');
    return api.post<{ house: House; heroImageUrl: string }>(`/houses/${id}/hero-image`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  getHeroImageUrl: (id: string) => api.get<{ heroImageUrl: string | null }>(`/houses/${id}/hero-image-url`),
  clearHeroImage: (id: string) => {
    cacheService.clearPattern('houses:');
    cacheService.clearPattern('retreats:');
    return api.delete<{ house: House; heroImageUrl: string | null }>(`/houses/${id}/hero-image`);
  },
  delete: (id: string) => {
    cacheService.clearPattern('houses:');
    return api.delete(`/houses/${id}`);
  },
};

export const clientsApi = {
  contactCard: (id: string, format = 'compact') => api.get(`/clients/${id}/contact-card`, { params: { format }, suppressGlobalError: true } as any),
  getScreeningClients: () => api.get<Client[]>('/clients/screening-grid'),
  getAll: () => cachedGet<Client[]>('clients:all', () => api.get<Client[]>('/clients')),
  getBookingOptions: () => cachedGet<Client[]>('clients:booking-options', () => api.get<Client[]>('/clients/booking-options'), 30000),
  getOne: (id: string, options?: ReadOptions) => readGet<Client>(`clients:${id}`, `/clients/${id}`, options),
  create: (data: Omit<Client, '_id'>) => {
    cacheService.clearPattern('clients:');
    const { loginPin: _loginPin, ...safeData } = data as Partial<Client> & { loginPin?: string };
    return api.post<Client>('/clients', safeData);
  },
  quickAdd: (data: Partial<Client>, options?: ReadOptions) => {
    cacheService.clearPattern('clients:');
    const { loginPin: _loginPin, ...safeData } = data as Partial<Client> & { loginPin?: string };
    return api.post<Client>('/clients/quick-add', safeData, options);
  },
  update: (id: string, data: Partial<Client>, options?: ReadOptions) => {
    cacheService.clearPattern('clients:');
    return api.patch<Client>(`/clients/${id}`, data, options);
  },
  delete: (id: string) => {
    cacheService.clearPattern('clients:');
    return api.delete(`/clients/${id}`);
  },
  search: (searchTerm: string) => api.get<Client[]>(`/clients?search=${searchTerm}`),
  searchClients: (searchTerm: string) => api.get<Client[]>(`/clients/search?query=${searchTerm}`),
  getByEmail: (email: string) => api.get<Client>(`/clients/by-email/${email}`),
  getByRetreat: (retreatId: string) => cachedGet<Client[]>(`clients:retreat:${retreatId}`, () => api.get<Client[]>(`/clients/by-retreat/${retreatId}`)),
  regenerateDepositHash: (id: string) => api.post<{ hash: string }>(`/clients/${id}/regenerate-deposit-hash`, {}),
  getPotential: () => api.get<Client[]>('/clients/potential'),
  getActive: () => api.get<Client[]>('/clients/active'),
  getByPriority: (priority: string) => api.get<Client[]>(`/clients/by-priority/${priority}`),
  getBlacklisted: () => api.get<Client[]>('/clients/blacklisted'),
  getNextDisplayId: () => api.get<number>('/clients/next-display-id'),
  blacklist: (id: string, reason: string) => {
    cacheService.clearPattern('clients:');
    return api.put(`/clients/${id}/blacklist`, { reason });
  },
  updateWorkflowStatus: (id: string, status: string, reason?: string) => {
    cacheService.clearPattern('clients:');
    return api.put(`/clients/${id}/workflow-status`, { status, reason });
  },
  viewScreeningPdf: (id: string, mode: 'view' | 'print' = 'view') => api.get(`/clients/${id}/screening/pdf`, { params: { mode }, responseType: 'blob', suppressGlobalError: true } as any),
  regenerateScreeningPdf: (id: string, mode: 'view' | 'print' = 'view') => api.post(`/clients/${id}/screening/pdf/regenerate`, {}, { params: { mode }, responseType: 'blob', suppressGlobalError: true } as any),
  downloadScreeningPdf: (id: string) =>
    api.get(`/clients/${id}/screening/download-pdf`, {
      responseType: 'blob',
      suppressGlobalError: true,
    } as any),
  updateScreening: (id: string, screeningData: any) => {
    cacheService.clearPattern('clients:');
    return api.put(`/clients/${id}/screening`, screeningData);
  },
  uploadProfilePicture: (id: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    cacheService.clearPattern('clients:');
    return api.post<{ client: Client; fileUpload: FileUpload }>(`/clients/${id}/profile-picture`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },
  resetLoginPin: (id: string, notifyClient: boolean) =>
    api.post<{ client: Client; loginPin: string; emailSent: boolean }>(`/clients/${id}/login-pin/reset`, { notifyClient }),
  createIbogaReadySupportLink: (id: string) =>
    api.post<{ url: string; expiresAt: string; readOnly: true }>(`/auth/client-portal-handoff/clients/${id}`, {}),
  createPreCallIntakeLink: (id: string) =>
    api.post<{ url: string; expiresAt: string }>(`/clients/${id}/pre-call-intake-link`, {}),
  getProfilePictureBlob: (id: string) =>
    api.get(`/clients/${id}/profile-picture`, { responseType: 'blob', suppressGlobalError: true } as any),
};

export const contactBookApi = {
  getAll: (filters: { search?: string; role?: string; includeInactive?: boolean } = {}) => {
    const params = new URLSearchParams();
    if (filters.search) params.set('search', filters.search);
    if (filters.role) params.set('role', filters.role);
    if (filters.includeInactive) params.set('includeInactive', 'true');
    const suffix = params.toString() ? `?${params.toString()}` : '';
    return cachedGet<ContactBookEntry[]>(`contact-book:${suffix || 'all'}`, () => contactBookControllerFindAll({ client: contractClient, throwOnError: true, query: { search: filters.search, role: filters.role, includeInactive: filters.includeInactive ? 'true' : undefined } }), 30000);
  },
  getOne: (id: string) => cachedGet<ContactBookEntry>(`contact-book:${id}`, () => contactBookControllerFindOne({ client: contractClient, throwOnError: true, path: { id } })),
  create: (data: Omit<ContactBookEntry, '_id'>) => {
    cacheService.clearPattern('contact-book:');
    return contactBookControllerCreate({ client: contractClient, throwOnError: true, body: data });
  },
  update: (id: string, data: Partial<ContactBookEntry>) => {
    cacheService.clearPattern('contact-book:');
    return contactBookControllerUpdate({ client: contractClient, throwOnError: true, path: { id }, body: data });
  },
  delete: (id: string) => {
    cacheService.clearPattern('contact-book:');
    return contactBookControllerRemove({ client: contractClient, throwOnError: true, path: { id } });
  },
};

export const clientMedicalApi = {
  getAll: () => cachedGet<ClientMedical[]>('medical:all', () => api.get<ClientMedical[]>('/client-medical')),
  getOne: (id: string) => cachedGet<ClientMedical>(`medical:${id}`, () => api.get<ClientMedical>(`/client-medical/${id}`)),
  getByClient: (clientId: string) => cachedGet<ClientMedical[]>(`medical:client:${clientId}`, () => api.get<ClientMedical[]>(`/client-medical/client/${clientId}`)),
  getByRetreat: (retreatId: string) => api.get<ClientMedical[]>(`/client-medical/retreat/${retreatId}`),
  getByClientAndRetreat: (clientId: string, retreatId: string, options?: ReadOptions) => api.get<ClientMedical>(`/client-medical/client/${clientId}/retreat/${retreatId}`, options),
  create: (data: Omit<ClientMedical, '_id'>) => {
    cacheService.clearPattern('medical:');
    return api.post<ClientMedical>('/client-medical', data);
  },
  update: (id: string, data: Partial<ClientMedical>) => {
    cacheService.clearPattern('medical:');
    return api.patch<ClientMedical>(`/client-medical/${id}`, data);
  },
  delete: (id: string) => api.delete(`/client-medical/${id}`),
  uploadFile: (formData: FormData, type: 'liver-panel' | 'ekg') => api.post(`/client-medical/upload/${type}`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  clearEkgFile: (id: string) => api.delete(`/client-medical/${id}/ekg-file`),
  clearLiverFile: (id: string) => api.delete(`/client-medical/${id}/liver-file`),
  getFileBlob: (id: string, type: 'liver-panel' | 'ekg') =>
    api.get(`/client-medical/${id}/file/${type}`, { responseType: 'blob' }),
  reviewLiverPanel: (id: string, reviewData: { advisorNotes: string; status: string }) =>
    api.patch(`/client-medical/${id}/liver-panel/review`, reviewData),
  reviewEkg: (id: string, reviewData: { advisorNotes: string; status: string }) =>
    api.patch(`/client-medical/${id}/ekg/review`, reviewData),
  updateMedicalClearance: (id: string, clearanceData: {
    finalMedicalClearance: boolean;
    medicalClearanceNotes: string;
    medicalAdvisorName?: string;
    medicalAdvisorEmail?: string;
  }) => api.patch(`/client-medical/${id}/medical-clearance`, clearanceData),
};



export const remindersApi = {
  getAll: () => cachedGet<Reminder[]>('reminders:all', () => api.get<Reminder[]>('/reminders')),
  getPending: (options?: ReadOptions) => readGet<Reminder[]>('reminders:pending', '/reminders?status=pending', options),
  getByClient: (clientId: string) => cachedGet<Reminder[]>(`reminders:client:${clientId}`, () => api.get<Reminder[]>(`/reminders/client/${clientId}`)),
  getByRetreat: (retreatId: string, options?: ReadOptions) => api.get<Reminder[]>(`/reminders/retreat/${retreatId}`, options),
  create: (data: Omit<Reminder, '_id'>) => api.post<Reminder>('/reminders', data),
  update: (id: string, data: Partial<Reminder>) => api.patch<Reminder>(`/reminders/${id}`, data),
  complete: (id: string) => api.patch(`/reminders/${id}/complete`, {}),
  dismiss: (id: string) => api.patch(`/reminders/${id}/dismiss`, {}),
  delete: (id: string) => api.delete(`/reminders/${id}`),
};

const refreshCanonicalBookingConfirmation = async (bookingId: string) => {
  try {
    cacheService.clearPattern(`bookings:${bookingId}`);
    const bookingResponse = await api.get<RetreatClient>(`/bookings/${bookingId}`);
    const booking: any = bookingResponse.data;
    const rawLanguage = String(booking?.clientId?.language || booking?.clientId?.preferredLanguage || 'en').toLowerCase();
    const language: 'en' | 'cz' | 'pl' = rawLanguage === 'pl' ? 'pl' : ['cz', 'cs'].includes(rawLanguage) ? 'cz' : 'en';
    const { createBookingConfirmationPdf } = await import('../components/BookingConfirmationPDF');
    const { blob, fileName } = await createBookingConfirmationPdf({ booking, language });
    const formData = new FormData();
    formData.append('file', blob, fileName);
    await api.post(`/bookings/${bookingId}/confirmation-pdf?language=${language}&templateVersion=2026-09-03-compact-layout-v3`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    cacheService.clearPattern(`bookings:${bookingId}`);
  } catch (error) {
    // The booking has already been saved. Keep editing usable and let RE retry on
    // the next update or PDF preview instead of reporting a false save failure.
    console.error(`Unable to refresh canonical booking confirmation ${bookingId}:`, error);
  }
};

export const bookingsApi = {
  getAll: () => cachedGet<RetreatClient[]>('bookings:all', () => api.get<RetreatClient[]>('/bookings')),
  getAllFresh: () => api.get<RetreatClient[]>('/bookings', { params: { _fresh: Date.now() } }),
  getOne: (id: string) => cachedGet<RetreatClient>(`bookings:${id}`, () => api.get<RetreatClient>(`/bookings/${id}`)),
  getOneFresh: (id: string) => api.get<RetreatClient>(`/bookings/${id}`, { params: { _fresh: Date.now() } }),
  getActivity: (id: string) => api.get<import('../types').BookingActivityEvent[]>(`/bookings/${id}/activity`),
  getByHash: (hash: string) => cachedGet<RetreatClient>(`bookings:hash:${hash}`, () => api.get<RetreatClient>(`/bookings/by-hash/${hash}`)),
  getByRetreat: (retreatId: string) => cachedGet<RetreatClient[]>(`bookings:retreat:${retreatId}`, () => api.get<RetreatClient[]>(`/bookings/retreat/${retreatId}`)),
  // Booking ownership can be corrected outside this browser session. Do not cache
  // this relationship: medical record creation must always see the current link.
  getByClient: (clientId: string) => api.get<RetreatClient[]>(`/bookings/client/${clientId}`),
  getByRetreatWithDetails: (retreatId: string, options?: ReadOptions) => readGet<RetreatClient[]>(`bookings:retreat-details:${retreatId}`, `/bookings/retreat/${retreatId}/with-details`, options),
  getNextBookingNumber: () => api.get<number>('/bookings/next-booking-number'),
  isBookingNumberAvailable: (bookingNumber: number, excludeId?: string) => api.get<{ available: boolean }>(
    `/bookings/booking-number-available?bookingNumber=${encodeURIComponent(String(bookingNumber))}${excludeId ? `&excludeId=${encodeURIComponent(excludeId)}` : ''}`
  ),
  create: async (data: Omit<RetreatClient, '_id'>) => {
    cacheService.clearPattern('bookings:');
    cacheService.clearPattern('payments:');
    cacheService.clearPattern('payment-requests:');
    const response = await api.post<RetreatClient>('/bookings', data);
    void refreshCanonicalBookingConfirmation(String(response.data._id));
    return response;
  },
  update: async (id: string, data: Partial<RetreatClient>) => {
    cacheService.clearPattern('bookings:');
    cacheService.clearPattern('payments:');
    cacheService.clearPattern('payment-requests:');
    const response = await api.patch<RetreatClient>(`/bookings/${id}`, data);
    void refreshCanonicalBookingConfirmation(id);
    return response;
  },
  cancel: (id: string, data: { cancellationDate: string; cancellationReason: string; cancellationNotes?: string; cancellationDepositTreatment: 'none' | 'retained' | 'refund_pending' | 'partially_refunded' | 'credited'; cancellationRefundAmount?: number }) => {
    cacheService.clearPattern('bookings:');
    cacheService.clearPattern('payments:');
    cacheService.clearPattern('payment-requests:');
    return api.patch<RetreatClient>(`/bookings/${id}/cancel`, data);
  },
  repairRetreatAlignment: (id: string) => {
    cacheService.clearPattern('bookings:'); cacheService.clearPattern('booking-flow:');
    return api.post<RetreatClient>(`/bookings/${id}/repair-retreat-alignment`);
  },
  reschedule: (id: string, data: { targetRetreatId: string; reason: string; note: string; sendEmail?: boolean; allowEarlierRetreat?: boolean }) => {
    cacheService.clearPattern('bookings:'); cacheService.clearPattern('booking-flow:'); cacheService.clearPattern('payments:');
    cacheService.clearPattern('payment-requests:');
    return api.patch<RetreatClient>(`/bookings/${id}/reschedule`, data);
  },
  recordConfirmationHistory: (id: string, data: {
    action?: 'created' | 'updated' | 'sent';
    reason: string;
    language?: string;
    sentEmailId?: string;
    sentEmailDisplayId?: number;
    sentAt?: string;
  }) => {
    cacheService.clearPattern('bookings:');
    return api.post<RetreatClient>(`/bookings/${id}/confirmation-history`, data);
  },
  prepareConfirmation: (id: string) => api.post<RetreatClient>(`/bookings/${id}/prepare-confirmation`),
  storeConfirmationPdf: (id: string, language: 'en' | 'cz' | 'pl', blob: Blob, fileName: string) => {
    const formData = new FormData();
    formData.append('file', blob, fileName);
    cacheService.clearPattern('bookings:');
    return api.post(`/bookings/${id}/confirmation-pdf?language=${language}&templateVersion=2026-09-03-compact-layout-v3`, formData, { headers: { 'Content-Type': 'multipart/form-data' } });
  },
  getConfirmationPdf: (id: string, language: 'en' | 'cz' | 'pl') =>
    api.get(`/bookings/${id}/confirmation-pdf?language=${language}`, { responseType: 'blob' }),
  batchUpdateReferralAttribution: async (updates: Array<{
    bookingId: string;
    referralAttribution: string;
    referralPartnerId?: string | null;
    referralEvidence?: string;
    referralVerifiedDate?: string | Date;
    referralPaymentNote?: string;
  }>) => {
    cacheService.clearPattern('bookings:');
    cacheService.clearPattern('referrals:');
    return api.patch<{ updatedCount: number }>('/bookings/batch-referral-attribution', { updates });
  },
  checkIn: (id: string) => {
    cacheService.clearPattern('bookings:');
    return api.patch<RetreatClient>(`/bookings/${id}/check-in`, {});
  },
  checkOut: (id: string) => {
    cacheService.clearPattern('bookings:');
    return api.patch<RetreatClient>(`/bookings/${id}/check-out`, {});
  },
  cancelBooking: (id: string, data: {
    cancellationDate: string;
    cancellationReason: string;
    cancellationDepositTreatment: 'none' | 'retained' | 'refund_pending' | 'partially_refunded' | 'credited';
    cancellationNotes?: string;
    cancellationRefundAmount?: number;
  }) => {
    cacheService.clearPattern('bookings:');
    cacheService.clearPattern('payments:');
    cacheService.clearPattern('payment-requests:');
    return api.patch<RetreatClient>(`/bookings/${id}/cancel`, data);
  },
  delete: (id: string) => {
    cacheService.clearPattern('bookings:');
    return api.delete(`/bookings/${id}`);
  },
  regenerateBookingHash: (id: string) => {
    cacheService.clearPattern('bookings:');
    return api.post<{ bookingHash: string }>(`/bookings/${id}/regenerate-booking-hash`, {});
  },
};

// Keep the old retreat-clients API for backward compatibility
export const retreatClientsApi = bookingsApi;

export const referralsApi = {
  quotePayout: (data: { referralId: string; retreatId: string; bookingIds: string[]; expenseDate: string }) => api.post<any>('/referrals/payouts/quote', data),
  getAssignmentNotifications: (id: string) => api.get<any[]>(`/referrals/${id}/assignment-notifications`, { suppressGlobalError: true } as ReadOptions),
  retryAssignmentNotification: (id: string, clientId: string, eventId: string) => api.post<any[]>(`/referrals/${id}/assignment-notifications/${clientId}/${eventId}/retry`, {}, { suppressGlobalError: true } as ReadOptions),
  getNotificationSettings: () => api.get<ReferralNotificationSettings>('/referrals/notification-settings', { suppressGlobalError: true } as ReadOptions),
  updateNotificationSettings: (data: Partial<ReferralNotificationSettings>) => api.patch<ReferralNotificationSettings>('/referrals/notification-settings', data, { suppressGlobalError: true } as ReadOptions),
  getAll: (options?: ReadOptions) => readGet<Referral[]>('referrals:all', '/referrals', options),
  getReport: (options?: ReadOptions) => completeReferralReport(params => api.get<ReferralReportPage>('/referrals/report/pages', { ...options, params: { ...options?.params, ...params } })),
  getPayouts: () => api.get<RetreatExpense[]>('/referrals/payouts', { suppressGlobalError: true } as ReadOptions),
  voidPayout: (id: string, reason: string) => api.post<RetreatExpense>(`/referrals/payouts/${id}/void`, { reason }, { suppressGlobalError: true } as ReadOptions),
  createPayout: (data: { manualUsdAmount?: number; fxQuoteSource?: string; fxQuotedAt?: string; expectedPayoutAmount?: number; expectedPayoutCurrency?: string; requestId?: string; referralId: string; retreatId: string; bookingIds: string[]; expenseDate?: string; paymentMethod?: string; paymentAccount?: string; reference?: string; notes?: string }) => api.post<RetreatExpense>('/referrals/payouts', data, { suppressGlobalError: true } as ReadOptions),
  // The settings form owns save errors; the global overlay would remount it and lose edits.
  create: (data: Omit<Referral, '_id'>) => {
    cacheService.clearPattern('referrals:');
    return api.post<Referral>('/referrals', data, { suppressGlobalError: true } as ReadOptions);
  },
  update: (id: string, data: Partial<Referral>) => {
    cacheService.clearPattern('referrals:');
    return api.patch<Referral>(`/referrals/${id}`, data, { suppressGlobalError: true } as ReadOptions);
  },
  delete: (id: string) => {
    cacheService.clearPattern('referrals:');
    return api.delete(`/referrals/${id}`, { suppressGlobalError: true } as ReadOptions);
  },
};

export const expenseTypesApi = {
  // Reference data (expense categories), rarely edited -- 5 minute cache.
  getAll: () => cachedGet<ExpenseType[]>('expense-types:all', () => api.get<ExpenseType[]>('/expense-types'), 300000),
  getOne: (id: string) => api.get<ExpenseType>(`/expense-types/${id}`),
  create: (data: Omit<ExpenseType, '_id'>) => {
    cacheService.clearPattern('expense-types:');
    return api.post<ExpenseType>('/expense-types', data);
  },
  update: (id: string, data: Partial<ExpenseType>) => {
    cacheService.clearPattern('expense-types:');
    return api.patch<ExpenseType>(`/expense-types/${id}`, data);
  },
  delete: (id: string) => {
    cacheService.clearPattern('expense-types:');
    return api.delete(`/expense-types/${id}`);
  },
  activate: (id: string) => {
    cacheService.clearPattern('expense-types:');
    return api.patch(`/expense-types/${id}/activate`, {});
  },
  deactivate: (id: string) => {
    cacheService.clearPattern('expense-types:');
    return api.patch(`/expense-types/${id}/deactivate`, {});
  },
  seed: (dryRun: boolean = false) => {
    cacheService.clearPattern('expense-types:');
    return api.post(`/expense-types/seed${dryRun ? '?dryRun=true' : ''}`, {});
  },
};

export type PaymentRequestTypeSetting = { _id: string; key: string; label: string; active: boolean; sortOrder: number; system: boolean };

export const paymentRequestTypesApi = {
  // Reference data (payment request categories), rarely edited -- 5 minute cache.
  getAll: () => cachedGet<PaymentRequestTypeSetting[]>('payment-request-types:all', () => api.get<PaymentRequestTypeSetting[]>('/payment-request-types'), 300000),
  create: (data: { key: string; label: string; active?: boolean; sortOrder?: number }) => {
    cacheService.clearPattern('payment-request-types:');
    return api.post<PaymentRequestTypeSetting>('/payment-request-types', data);
  },
  update: (key: string, data: { label?: string; active?: boolean; sortOrder?: number }) => {
    cacheService.clearPattern('payment-request-types:');
    return api.patch<PaymentRequestTypeSetting>(`/payment-request-types/${encodeURIComponent(key)}`, data);
  },
};

export type LanguageOption = { _id: string; code: string; name: string; active: boolean; sortOrder: number };

// The single source of truth for which languages this app accepts --
// Settings -> Languages is the only place that adds/disables one; every
// picker elsewhere reads from here instead of hardcoding its own list.
export const languagesApi = {
  getActive: () => cachedGet<LanguageOption[]>('languages:active', () => api.get<LanguageOption[]>('/languages/active'), 300000),
  getAll: () => api.get<LanguageOption[]>('/languages'),
  create: async (data: { code: string; name: string; sortOrder?: number }) => {
    const response = await api.post<LanguageOption>('/languages', data);
    cacheService.clearPattern('languages:');
    window.dispatchEvent(new Event('languages-updated'));
    return response;
  },
  update: async (code: string, data: { name?: string; active?: boolean; sortOrder?: number }) => {
    const response = await api.patch<LanguageOption>(`/languages/${encodeURIComponent(code)}`, data);
    cacheService.clearPattern('languages:');
    window.dispatchEvent(new Event('languages-updated'));
    return response;
  },
};

export const medicalPayoutsApi = {
  summary: (id: string) => api.get(`/medical-payouts/retreat/${id}`, { params: { _fresh: Date.now() } }),
  recipients: () => api.get<any[]>('/medical-payouts/recipients'),
  approve: (id: string, body: any) => api.post(`/medical-payouts/retreat/${id}/approve`, body),
  pay: (id: string, body: any) => api.post(`/medical-payouts/retreat/${id}/payments`, body),
  void: (id: string, reason: string) => api.post(`/medical-payouts/payments/${id}/void`, { reason }),
  exclude: (id: string, reason: string) => api.post(`/medical-payouts/legacy-expenses/${id}/exclude`, { reason }),
  saveSettings: (body: any) => api.post('/medical-payouts/settings', body),
  resume: (id: string, requestId: string) => api.post(`/medical-payouts/retreat/${id}/retry-entry`, { requestId }),
};

export const retreatExpensesApi = {
  getDetailItems: (id: string) => api.get<ExpenseReceiptItemization>(`/retreat-expenses/${id}/detail-items`, { suppressGlobalError: true } as ReadOptions),
  itemizeReceipt: (id: string) => api.post<ExpenseReceiptItemization>(`/retreat-expenses/${id}/itemize-receipt`, {}, { timeout: 120000 }),
  getAll: () => api.get<RetreatExpense[]>('/retreat-expenses'),
  getOne: (id: string) => api.get<RetreatExpense>(`/retreat-expenses/${id}`),
  getByRetreat: (retreatId: string) => api.get<RetreatExpense[]>(`/retreat-expenses/retreat/${retreatId}`),
  getByExpenseType: (expenseTypeId: string) => api.get<RetreatExpense[]>(`/retreat-expenses/expense-type/${expenseTypeId}`),
  getRetreatSummary: (retreatId: string) => api.get<ExpenseSummary>(`/retreat-expenses/retreat/${retreatId}/summary`),
  create: (data: Omit<RetreatExpense, '_id'>) => api.post<RetreatExpense>('/retreat-expenses', data),
  update: (id: string, data: Partial<RetreatExpense>) => api.patch<RetreatExpense>(`/retreat-expenses/${id}`, data),
  uploadReceipt: (id: string, receipt: File) => {
    const formData = new FormData();
    formData.append('receipt', receipt);
    return api.post<{ expense: RetreatExpense; receiptUrl: string }>(`/retreat-expenses/${id}/receipt`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    });
  },
  getReceiptUrl: (id: string) => api.get<{ url: string; fileName?: string; mimeType?: string }>(`/retreat-expenses/${id}/receipt-url`),
  delete: (id: string) => api.delete(`/retreat-expenses/${id}`),
  initializeRetreatExpenses: (retreatId: string) => api.post(`/retreat-expenses/retreat/${retreatId}/initialize`, {}),
  autoGenerateHouseCost: (retreatId: string) => api.post<RetreatExpense>(`/retreat-expenses/retreat/${retreatId}/auto-generate-house-cost`, {}),
};

export interface ScratchpadReceipt {
  _id: string; display_id?: number; revision: number; receivedDate: string; amount: string; amountMinor: number;
  currency: string; provider: string; account: string; accountKey?: string; payer?: string; phone?: string; externalId?: string;
  reference?: string; requestNumber?: string; notes?: string; status: 'unassigned' | 'converted' | 'excluded';
  matchedClient?: any; matchedRequest?: any;
  matchedClientId?: string; matchedPaymentRequestId?: string; matchedBookingId?: string;
  paymentId?: string; payment?: any; paymentMissing?: boolean; duplicatePayments?: Array<{ _id: string; display_id?: number }>; reconciliationPending?: boolean;
  bookingReview?: { kind: string; label: string; message: string; client?: any; request?: any; bookings: any[] };
  detailsCorrection?: any; detailsCorrectionError?: string; deletedAt?: string;
  dateCorrection?: any; dateCorrectionError?: string;
  amountCurrencyCorrection?: any; amountCurrencyCorrectionError?: string;
  reconciliationError?: string; reconciliation?: any; history?: Array<{ action: string; actor: string; at: string; before?: any; after?: any }>;
}
export interface ScratchpadSnapshot {
  items: ScratchpadReceipt[]; total: number; page: number; limit: number; refreshedAt: string;
  totals: Array<{ currency: string; status: string; count: number; amount: string }>;
}
export const scratchpadApi = {
  refundCandidates:(id:string,params:{mode:string;search:string})=>api.get<{payments:any[]}>(`/payment-scratchpad/${id}/refund-candidates`,{params}),
  refund:(id:string,data:any)=>{cacheService.clearPattern('payments:');return api.post<ScratchpadReceipt>(`/payment-scratchpad/${id}/refund`,data);},
  list: (params: Record<string, string | number>) => api.get<ScratchpadSnapshot>('/payment-scratchpad', { params, suppressGlobalError: true } as ReadOptions),
  detail: (id: string) => api.get<ScratchpadReceipt>(`/payment-scratchpad/${id}`),
  create: (data: any) => api.post<ScratchpadReceipt & { possibleDuplicates?: any[]; alreadyRecorded?: boolean }>('/payment-scratchpad', data),
  edit: (id: string, data: any) => { cacheService.clearPattern('payments:'); return api.patch<ScratchpadReceipt>(`/payment-scratchpad/${id}`, data); },
  delete: (id: string, data: { revision: number; reason: string }) => api.delete(`/payment-scratchpad/${id}`, { data }),
  correctDate: (id: string, data: { revision: number; receivedDate: string; reason: string }) => {
    cacheService.clearPattern('payments:');
    cacheService.clearPattern('payment-requests:'); cacheService.clearPattern('bookings:'); cacheService.clearPattern('payment-requests:');
    return api.patch<ScratchpadReceipt>(`/payment-scratchpad/${id}/date`, data);
  },
  correctAmountCurrency: (id: string, data: { revision: number; amount: number; currency: string; reason: string }) => {
    cacheService.clearPattern('payments:');
    cacheService.clearPattern('payment-requests:'); cacheService.clearPattern('bookings:'); cacheService.clearPattern('payment-requests:');
    return api.patch<ScratchpadReceipt>(`/payment-scratchpad/${id}/amount-currency`, data);
  },
  state: (id: string, data: any) => api.post<ScratchpadReceipt>(`/payment-scratchpad/${id}/state`, data),
  reopen: (id: string, data: { revision: number; reason: string }) => api.post<ScratchpadReceipt>(`/payment-scratchpad/${id}/reopen`, data),
  matches: (id: string, params: Record<string,string|number>) => api.get<any>(`/payment-scratchpad/${id}/matches`,{params}),
  associate: (id: string, data: any) => api.patch<ScratchpadReceipt>(`/payment-scratchpad/${id}/association`,data),
  confirmMatch: (id: string, data: any) => {
    cacheService.clearPattern('payments:'); cacheService.clearPattern('payment-requests:'); cacheService.clearPattern('bookings:'); invalidateBookingRequirements();
    return api.post<ScratchpadReceipt>(`/payment-scratchpad/${id}/match-payment`,data);
  },
  candidates: (id: string, params?: { clientId?: string; paymentRequestId?: string; search?: string; bookingId?: string; amount?: string; dateFrom?: string; dateTo?: string; matchMode?: string; page?: number }) => api.get<{ payments: any[]; requests: any[]; match?: any; total?: number; page?: number; limit?: number }>(`/payment-scratchpad/${id}/candidates`, { params }),
  reconcile: (id: string, data: any) => {
    cacheService.clearPattern('payments:');
    cacheService.clearPattern('payment-requests:'); cacheService.clearPattern('bookings:'); cacheService.clearPattern('payment-requests:');
    invalidateBookingRequirements();
    return api.post<ScratchpadReceipt>(`/payment-scratchpad/${id}/reconcile`, data);
  },
};

export const paymentsApi = {
  getAllFresh: () => api.get<Payment[]>('/payments', { suppressGlobalError: true } as ReadOptions),
  resumeEdit: (id: string) => api.post<Payment>(`/payments/${id}/resume-edit`),
  linkRequest: (id: string, paymentRequestId: string) => api.post<Payment & { requestLinkPending?: boolean }>(`/payments/${id}/link-request`, { paymentRequestId }),
  previewBalanceReminder: (bookingId: string, data: any = {}) => api.post(`/payments/booking/${bookingId}/balance-reminder/preview`, data),
  sendBalanceReminder: (bookingId: string, data: any) => api.post(`/payments/booking/${bookingId}/balance-reminder/send`, data),
  getFinancialSummary: (bookingId: string) => api.get(`/payments/booking/${bookingId}/financial-summary`, { params: { _fresh: Date.now() } }),
  getFinancialReconciliation: (after?: string) => api.get(`/payments/financial-reconciliation`, { params: { after } }),
  getPlanSettings: () => api.get('/payments/plan-settings'),
  savePlanSettings: (data: any) => api.patch('/payments/plan-settings', data),
  syncBookingPlan: (bookingId: string) => api.post(`/payments/plan-settings/sync-booking/${bookingId}`),
  getBookingPlan: (bookingId: string) => api.get(`/payments/plan-settings/booking/${bookingId}`),
  updateBookingPlan: (bookingId: string, data: { enabled?: boolean; dueDate?: string }) => api.patch(`/payments/plan-settings/booking/${bookingId}`, data),
  updateBookingPrice: (bookingId: string, data: { basePrice: number; currency: string; reason: string; adjustments: Array<{ id?: string; type: 'discount' | 'addon' | 'surcharge' | 'adjustment'; label: string; amount: number; calculation?: 'fixed' | 'percentage'; percentage?: number; note?: string }> }) => {
    cacheService.clearPattern('payments:');
    cacheService.clearPattern('payment-requests:');
    cacheService.clearPattern('bookings:');
    const totalAmount = Math.max(0, data.basePrice + data.adjustments.reduce(
      (sum, item) => sum + (item.type === 'discount' ? -1 : 1) * Math.abs(item.amount),
      0,
    ));
    return api.patch(`/payments/booking/${bookingId}/price`, { ...data, totalAmount });
  },
  getTypes: () => api.get<Array<{ key: string; label: string; active: boolean; sortOrder: number; system: boolean; behavior: string }>>('/payments/types/configuration'),
  createType: (data: { key: string; label: string; active?: boolean; sortOrder?: number }) => api.post('/payments/types/configuration', data),
  updateType: (key: string, data: { label?: string; active?: boolean; sortOrder?: number }) => api.patch(`/payments/types/configuration/${encodeURIComponent(key)}`, data),
  getAll: () => cachedGet<Payment[]>('payments:all', () => api.get<Payment[]>('/payments')),
  // Financial detail and booking views must reflect server-side linking/reconciliation immediately.
  getOne: (id: string) => api.get<Payment>(`/payments/${id}`),
  getByRetreat: (retreatId: string) => cachedGet<Payment[]>(`payments:retreat:${retreatId}`, () => api.get<Payment[]>(`/payments/by-retreat/${retreatId}`)),
  getByRetreatFresh: (retreatId: string) => api.get<Payment[]>(`/payments/by-retreat/${retreatId}`),
  getByClient: (clientId: string) => cachedGet<Payment[]>(`payments:client:${clientId}`, () => api.get<Payment[]>(`/payments/by-client/${clientId}`)),
  getByBooking: (bookingId: string) => api.get<Payment[]>(`/payments/by-booking/${bookingId}`),
  getUnlinkedCandidatesByBooking: (bookingId: string) => api.get<Payment[]>(`/payments/unlinked-candidates/by-booking/${bookingId}`),
  autoLinkByBooking: (bookingId: string) => {
    cacheService.clearPattern('payments:');
    cacheService.clearPattern('payment-requests:');
    cacheService.clearPattern('bookings:');
    return api.post<{ linked: number; skipped: number; reason?: string }>(`/payments/auto-link/by-booking/${bookingId}`);
  },
  getByBookingHash: (bookingHash: string) => cachedGet<Payment[]>(`payments:hash:${bookingHash}`, () => api.get<Payment[]>(`/payments/by-booking-hash/${bookingHash}`)),
  getByClientAndRetreat: (clientId: string, retreatId: string, options?: ReadOptions) => readGet<Payment[]>(`payments:client-retreat:${clientId}-${retreatId}`, `/payments/by-client-and-retreat?clientId=${clientId}&retreatId=${retreatId}`, options),
  getRetreatSummary: (retreatId: string) => cachedGet<PaymentSummary>(`payments:summary:${retreatId}`, () => api.get<PaymentSummary>(`/payments/retreat-summary/${retreatId}`)),
  getNextDisplayId: () => api.get<number>('/payments/next-display-id'),
  convertToUsd: (amount: number, currency: string) => api.get<{ amount: number; currency: string; usd_amount: number | null; unavailable?: boolean }>(`/payments/convert-to-usd?amount=${encodeURIComponent(String(amount))}&currency=${encodeURIComponent(currency)}`),
  conversionQuote: (amount: number, from: string, to: string, date: string) => api.get<{ amount: number; rate: number; rateDate: string; source: string }>(`/payments/conversion-quote?amount=${encodeURIComponent(String(amount))}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&date=${encodeURIComponent(date)}`),
  convert: (amount: number, from: string, to: string) => api.get<{ amount: number; from: string; to: string; provider: string }>(`/payments/convert?amount=${encodeURIComponent(String(amount))}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
  create: (data: Omit<Payment, '_id'>) => {
    cacheService.clearPattern('payments:');
    cacheService.clearPattern('payment-requests:');
    cacheService.clearPattern('bookings:'); // Clear bookings cache too as payments affect booking status
    return api.post<Payment>('/payments', data);
  },
  splitExistingReceipt: (id: string, data: any) => {
    cacheService.clearPattern('payments:');
    cacheService.clearPattern('payment-requests:');
    cacheService.clearPattern('bookings:');
    return api.post(`/payments/receipts/${encodeURIComponent(id)}/allocations`, data);
  },
  createJoint: (data: any) => {
    cacheService.clearPattern('payments:');
    cacheService.clearPattern('payment-requests:');
    cacheService.clearPattern('bookings:');
    return api.post<{ allocationGroupId: string; receiptId?: string; totalAmount: number; currency: string; payments: Payment[] }>('/payments/joint', data);
  },
  getReceipts: () => api.get<import('../types').PaymentReceipt[]>('/payments/receipts'),
  getReceipt: (id: string) => api.get<import('../types').PaymentReceipt>(`/payments/receipts/${id}`),
  updateReceipt: (id: string, data: Partial<import('../types').PaymentReceipt>) => api.patch<import('../types').PaymentReceipt>(`/payments/receipts/${id}`, data),
  deleteReceipt: (id: string) => api.delete(`/payments/receipts/${id}`),
  downloadReceiptPdf: (id: string, allocationId: string) => api.get(`/payments/receipts/${id}/pdf`, { params: { allocationId }, responseType: 'blob' }),
  regenerateReceiptPdf: (id: string, allocationId: string) => api.post(`/payments/receipts/${id}/regenerate-pdf`, { allocationId }),
  recordReceiptWhatsApp: (id: string, allocationId: string) => api.post(`/payments/receipts/${id}/whatsapp-sent`, { allocationId }),
  sendReceipt: (id: string, data: { allocationId: string; to?: string; attachPdf?: boolean; attachBookingConfirmation?: boolean }) => api.post(`/payments/receipts/${id}/send`, data),
  update: (id: string, data: Partial<Payment>) => {
    cacheService.clearPattern('payments:');
    cacheService.clearPattern('payment-requests:');
    cacheService.clearPattern('bookings:');
    return api.put<Payment>(`/payments/${id}`, data);
  },
  useEntireReceipt: (id: string) => {
    cacheService.clearPattern('payments:');
    cacheService.clearPattern('payment-requests:');
    cacheService.clearPattern('bookings:');
    return api.post<Payment>(`/payments/${id}/use-entire-receipt`);
  },
  delete: (id: string) => {
    cacheService.clearPattern('payments:');
    cacheService.clearPattern('payment-requests:');
    cacheService.clearPattern('bookings:');
    return api.delete(`/payments/${id}`);
  },
  refund: (id: string, refundData: { amount: number; reason?: string }) => {
    cacheService.clearPattern('payments:');
    cacheService.clearPattern('payment-requests:');
    cacheService.clearPattern('bookings:');
    return api.put<Payment>(`/payments/${id}/refund`, { refundAmount: refundData.amount, reason: refundData.reason });
  },
};

export const paymentRequestsApi = {
  existingPayments: (id: string, params: Record<string,string|number>) => api.get<any>(`/payment-requests/${encodeURIComponent(id)}/payment-candidates`, {params,suppressGlobalError:true} as ReadOptions),
  previewInvoice: (id: string) => api.get<{ previewOnly: boolean; invoice: any }>(`/payment-requests/${encodeURIComponent(id)}/invoice-preview`, { suppressGlobalError: true } as any),
  getSettlement: (id: string) => api.get<any>(`/payment-requests/${id}/settlement`),
  getBookingLinkReview: (requestId?: string) => api.get<any[]>('/payment-requests/booking-link-review', { params: { requestId } }),
  linkBooking: (id: string, bookingId: string) => {
    cacheService.clearPattern('payment-requests:');
    cacheService.clearPattern('payments:');
    cacheService.clearPattern('payment-requests:');
    return api.post(`/payment-requests/${id}/link-booking`, { bookingId, confirm: true });
  },
  getAll: () => cachedGet<PaymentRequest[]>('payment-requests:all', () => api.get<PaymentRequest[]>('/payment-requests')),
  getAllFresh: (options?: ReadOptions) => api.get<PaymentRequest[]>('/payment-requests', options),
  getOne: (id: string) => cachedGet<PaymentRequest>(`payment-requests:${id}`, () => api.get<PaymentRequest>(`/payment-requests/${id}`)),
  getOneFresh: (id: string, options?: ReadOptions) => api.get<PaymentRequest>(`/payment-requests/${id}`, options),
  getPublicDeposit: (hash: string) => api.get(`/payment-requests/public/deposit/${hash}`),
  getPublicInvoice: (hash: string) => api.get(`/public/invoices/${hash}`),
  getIdentityChange: (id: string) => api.get(`/payment-requests/${id}/identity-change`),
  decideIdentityChange: (id: string, decision: 'approve' | 'reject', rejectionReason?: string) => api.post(`/payment-requests/${id}/identity-change/decision`, { decision, rejectionReason }),
  getDepositConsent: (id: string) => api.get<{ accepted: boolean; fullName?: string; email?: string; initials?: string; acceptedAt?: string; termsVersion?: string; documentUrl?: string }>(`/payment-requests/${id}/deposit-consent`),
  getNextDisplayId: () => api.get<number>('/payment-requests/next-display-id'),
  getNextDisplayIdFresh: () => api.get<number>('/payment-requests/next-display-id'),
  getByRetreat: (retreatId: string) => cachedGet<PaymentRequest[]>(`payment-requests:retreat:${retreatId}`, () => api.get<PaymentRequest[]>(`/payment-requests?retreatId=${retreatId}`)),
  getByRetreatFresh: (retreatId: string) => api.get<PaymentRequest[]>('/payment-requests', { params: { retreatId } }),
  getByClient: (clientId: string) => cachedGet<PaymentRequest[]>(`payment-requests:client:${clientId}`, () => api.get<PaymentRequest[]>(`/payment-requests?clientId=${clientId}`)),
  getByBooking: (bookingId: string) => api.get<PaymentRequest[]>(`/payment-requests?bookingId=${encodeURIComponent(bookingId)}`),
  create: (data: Omit<PaymentRequest, '_id'>) => {
    cacheService.clearPattern('payment-requests:');
    return api.post<PaymentRequest>('/payment-requests', data);
  },
  update: (id: string, data: Partial<PaymentRequest>) => {
    cacheService.clearPattern('payment-requests:');
    return api.put<PaymentRequest>(`/payment-requests/${id}`, data);
  },
  delete: (id: string) => {
    cacheService.clearPattern('payment-requests:');
    return api.delete(`/payment-requests/${id}`);
  },
  cancel: (id: string, reason?: string) => {
    cacheService.clearPattern('payment-requests:');
    return api.post<PaymentRequest>(`/payment-requests/${id}/cancel`, { reason });
  },
  markAsPaid: (id: string, paymentId: string) => {
    cacheService.clearPattern('payment-requests:');
    cacheService.clearPattern('payments:');
    cacheService.clearPattern('payment-requests:');
    return api.put<PaymentRequest>(`/payment-requests/${id}/mark-paid`, { paymentId });
  },
  markAsOverdue: (id: string) => {
    cacheService.clearPattern('payment-requests:');
    return api.put<PaymentRequest>(`/payment-requests/${id}/mark-overdue`);
  },
  link: (id: string, linkedPaymentRequestId: string) => {
    cacheService.clearPattern('payment-requests:');
    return api.put<PaymentRequest>(`/payment-requests/${id}/link`, { linkedPaymentRequestId });
  },
  sendReminder: (id: string) => {
    cacheService.clearPattern('payment-requests:');
    return api.put<PaymentRequest>(`/payment-requests/${id}/send-reminder`);
  },
};

export const bloodPressureReadingsApi = {
  getByClient: (clientId: string) => api.get<BloodPressureReading[]>(`/blood-pressure-readings?clientId=${encodeURIComponent(clientId)}`),
  update: (id: string, data: Partial<BloodPressureReading>) => api.patch<BloodPressureReading>(`/blood-pressure-readings/${id}`, data),
  delete: (id: string) => api.delete<{ deleted: boolean; id: string }>(`/blood-pressure-readings/${id}`),
};

export const communicationsApi = {
  getAssets: () => cachedGet<EmailAsset[]>('communications:assets', () => api.get<EmailAsset[]>('/communications/assets')),
  uploadAsset: (file: File, data: { name: string; key: string; language: string; assetType?: string }) => { const form = new FormData(); form.append('file', file); form.append('name', data.name); form.append('key', data.key); form.append('language', data.language); form.append('assetType', data.assetType || 'attachment'); cacheService.clearPattern('communications:assets'); return api.post<EmailAsset>('/communications/assets', form, { headers: { 'Content-Type': 'multipart/form-data' } }); },
  updateAsset: (id: string, data: Partial<EmailAsset>) => { cacheService.clearPattern('communications:assets'); return api.patch<EmailAsset>(`/communications/assets/${id}`, data); },
  deleteAsset: (id: string) => { cacheService.clearPattern('communications:assets'); return api.delete(`/communications/assets/${id}`); },
  getSettings: (config: any = {}) => api.get<MailSettings>('/communications/settings', config),
  saveSettings: (data: Partial<MailSettings>) => api.patch<MailSettings>('/communications/settings', data),
  saveMedicalEmailMasterSwitch: (enabled: boolean) => api.patch<MailSettings>('/communications/settings/email-master-switch', { enabled }),
  getAuthUrl: () => api.get<{ authUrl: string; state: string; redirectUri: string }>('/communications/gmail/auth-url'),
  disconnect: () => api.post<MailSettings>('/communications/gmail/disconnect', {}),
  testConnection: () => api.post<{ settings: MailSettings; profile: Record<string, any> }>('/communications/gmail/test', {}),
  getTemplates: () => cachedGet<EmailTemplate[]>('communications:templates', () => api.get<EmailTemplate[]>('/communications/templates')),
  getTemplate: (id: string) => cachedGet<EmailTemplate>(`communications:templates:${id}`, () => api.get<EmailTemplate>(`/communications/templates/${id}`)),
  exportTemplateSeed: (id: string) => api.get<Partial<EmailTemplate>>(`/communications/templates/${id}/seed-export`),
  getTemplateByCategoryAndLanguage: (category: string, language: string) => cachedGet<EmailTemplate>(
    `communications:templates:${category}:${language}`,
    () => api.get<EmailTemplate>(`/communications/templates/category/${category}/${language}`)
  ),
  getTemplateSeedOptions: () => api.get<EmailTemplateSeedOption[]>('/communications/templates/seed-options'),
  getNextTemplateDisplayId: () => api.get<number>('/communications/templates/next-display-id'),
  seedDefaultTemplates: (options: { overwrite?: boolean; templateKey?: string; language?: string; templateSelections?: Array<{ templateKey?: string; language?: string }> } = {}) => {
    cacheService.clearPattern('communications:templates');
    return api.post<{ created: number; updated: number; skipped: number; templates: EmailTemplate[] }>('/communications/templates/seed-defaults', options);
  },
  createTemplate: (data: Omit<EmailTemplate, '_id' | 'createdAt' | 'updatedAt'>) => {
    cacheService.clearPattern('communications:templates');
    return api.post<EmailTemplate>('/communications/templates', data);
  },
  updateTemplate: (id: string, data: Partial<EmailTemplate>) => {
    cacheService.clearPattern('communications:templates');
    return api.patch<EmailTemplate>(`/communications/templates/${id}`, data);
  },
  deleteTemplate: (id: string) => {
    cacheService.clearPattern('communications:templates');
    return api.delete(`/communications/templates/${id}`);
  },
  getSentEmails: (params: { clientId?: string; bookingId?: string; retreatId?: string; relatedEntityType?: string; relatedEntityId?: string } = {}, config: any = {}) => {
    const query = new URLSearchParams();
    if (params.clientId) query.set('clientId', params.clientId);
    if (params.bookingId) query.set('bookingId', params.bookingId);
    if (params.retreatId) query.set('retreatId', params.retreatId);
    if (params.relatedEntityType) query.set('relatedEntityType', params.relatedEntityType);
    if (params.relatedEntityId) query.set('relatedEntityId', params.relatedEntityId);
    const suffix = query.toString() ? `?${query.toString()}` : '';
    if (config?.suppressGlobalError) return api.get<SentEmail[]>(`/communications/sent-emails${suffix}`, config);
    return cachedGet<SentEmail[]>(`communications:sent-emails${suffix}`, () => api.get<SentEmail[]>(`/communications/sent-emails${suffix}`));
  },
  getSentEmail: (id: string) => cachedGet<SentEmail>(`communications:sent-emails:${id}`, () => api.get<SentEmail>(`/communications/sent-emails/${id}`)),
  deleteSentEmail: (id: string) => {
    cacheService.clearPattern('communications:sent-emails');
    return api.delete(`/communications/sent-emails/${id}`);
  },
  setupGmailWatch: () => api.post('/communications/gmail/watch', {}),
  getInboundEmails: (params: { status?: string; limit?: number; clientId?: string } = {}, config: any = {}) => {
    const query = new URLSearchParams();
    if (params.status) query.set('status', params.status);
    if (params.limit) query.set('limit', String(params.limit));
    if (params.clientId) query.set('clientId', params.clientId);
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return api.get(`/communications/inbound-emails${suffix}`, config);
  },
  getInboundEmailJobs: (limit = 100) => api.get(`/communications/inbound-email-jobs?limit=${limit}`),
  processInboundEmails: (limit = 25) => {
    cacheService.clearPattern('communications:');
    return api.post('/communications/inbound-emails/process', { limit });
  },
  reprocessInboundEmail: (id: string) => {
    cacheService.clearPattern('communications:');
    return api.post(`/communications/inbound-emails/${id}/reprocess`, {});
  },
  updateInboundEmail: (id: string, data: any) => {
    cacheService.clearPattern('communications:');
    return api.patch(`/communications/inbound-emails/${id}`, data);
  },
  sendEmail: (data: {
    to: string;
    cc?: string;
    bcc?: string;
    subject?: string;
    bodyText?: string;
    bodyHtml?: string;
    templateId?: string;
    clientId?: string;
    retreatId?: string;
    bookingId?: string;
    relatedEntityType?: string;
    relatedEntityId?: string;
    actionKey?: string;
    actionLabel?: string;
    bookingFlowStepKey?: string;
    bookingFlowStatusOnSend?: string;
    fromName?: string;
    fromEmail?: string;
    replyTo?: string;
    variables?: Record<string, any>;
    languageVariants?: Record<string, { subject: string; bodyText: string; bodyHtml?: string }>;
    attachments?: Array<{
      fileName: string;
      mimeType?: string;
      contentBase64: string;
    }>;
    createdBy?: string;
  }) => {
    cacheService.clearPattern('communications:sent-emails');
    return api.post<SentEmail>('/communications/send', data);
  },
  previewEmail: (data: {
    useRecipientLanguage?: boolean;
    templateId?: string;
    bookingId?: string;
    clientId?: string;
    retreatId?: string;
    relatedEntityType?: string;
    relatedEntityId?: string;
    bookingFlowStepKey?: string;
    variables?: Record<string, any>;
  }) => api.post<{
    templateId?: string;
    templateKey?: string;
    category?: string;
    subject: string;
    bodyText: string;
    bodyHtml: string;
    variables: Record<string, any>;
    bookingConfirmation: boolean;
  }>('/communications/preview', data),
  translateRetreatMessage: (data: { subject: string; bodyText: string }) => api.post<{ languageVariants: Record<string, { subject: string; bodyText: string; bodyHtml: string }> }>('/communications/translate-retreat-message', data),
  sendRetreatEmail: (retreatId: string, data: {
    unknownRecipientLanguage?: string;
    plainTextOnly?: boolean;
    useRecipientLanguage?: boolean;
    subject: string;
    bodyText: string;
    bodyHtml?: string;
    templateId?: string;
    cc?: string;
    bcc?: string;
    fromName?: string;
    fromEmail?: string;
    replyTo?: string;
    bookingFlowStepKey?: string;
    bookingFlowStatusOnSend?: string;
    excludedClientIds?: string[];
    variables?: Record<string, any>;
    languageVariants?: Record<string, { subject: string; bodyText: string; bodyHtml?: string }>;
    attachments?: Array<{
      fileName: string;
      mimeType?: string;
      contentBase64: string;
    }>;
  }) => {
    cacheService.clearPattern('communications:sent-emails');
    return api.post<{
      retreatId: string;
      batchId: string;
      totalBookings: number;
      sent: number;
      failed: number;
      skipped: number;
      results: any[];
    }>(`/communications/retreats/${retreatId}/send`, data);
  },
};

type ContractGateSettings = {
  enabled: boolean; preContractModules: string[];
  portalAccessByStatus: Record<string, Record<string, string>>;
  portalModuleCatalog: Array<{ key: string; label: string; category: string; requiresBooking?: boolean; supportsReadOnly?: boolean }>;
  portalStatusCatalog: Array<{ key: string; label: string }>;
  portalAccessModes: string[];
};
export const contractGateApi = {
  // Admin-configured settings, rarely edited -- 5 minute cache.
  getSettings: () => cachedGet<ContractGateSettings>('contract-gate:settings', () => api.get<ContractGateSettings>('/client-contracts/gate-settings'), 300000),
  saveSettings: (data: { enabled: boolean; preContractModules: string[]; portalAccessByStatus?: Record<string, Record<string, string>> }) => {
    cacheService.clearPattern('contract-gate:');
    return api.patch('/client-contracts/gate-settings', data);
  },
};

export const screeningClientsApi = {
  getAll: () => cachedGet<ScreeningClient[]>('screening:all', () => api.get<ScreeningClient[]>('/screening-clients')),
  getOne: (id: string) => cachedGet<ScreeningClient>(`screening:${id}`, () => api.get<ScreeningClient>(`/screening-clients/${id}`)),
  getByStatus: (status: string) => cachedGet<ScreeningClient[]>(`screening:status:${status}`, () => api.get<ScreeningClient[]>(`/screening-clients?status=${status}`)),
  getOverdue: () => cachedGet<ScreeningClient[]>('screening:overdue', () => api.get<ScreeningClient[]>('/screening-clients/overdue')),
  create: (data: Omit<ScreeningClient, '_id'>) => {
    cacheService.clearPattern('screening:');
    return api.post<ScreeningClient>('/screening-clients', data);
  },
  update: (id: string, data: Partial<ScreeningClient>) => {
    cacheService.clearPattern('screening:');
    return api.patch<ScreeningClient>(`/screening-clients/${id}`, data);
  },
  delete: (id: string) => {
    cacheService.clearPattern('screening:');
    return api.delete(`/screening-clients/${id}`);
  },
  promoteToClient: (id: string) => {
    cacheService.clearPattern('screening:');
    cacheService.clearPattern('clients:'); // Clear clients cache as we're creating a new client
    return api.post<{ screeningClient: ScreeningClient; client: Client }>(`/screening-clients/${id}/promote`, {});
  },
};

export const requirementsApi = {
  getAll: (options?: ReadOptions) => readGet<Requirement[]>('requirements:all', '/requirements', options),
  getOne: (id: string) => cachedGet<Requirement>(`requirements:${id}`, () => api.get<Requirement>(`/requirements/${id}`)),
  getByCategory: (category: string) => cachedGet<Requirement[]>(`requirements:cat:${category}`, () => api.get<Requirement[]>(`/requirements/category/${category}`)),
  create: (data: Omit<Requirement, '_id'>) => api.post<Requirement>('/requirements', data),
  update: (id: string, data: Partial<Requirement>) => api.patch<Requirement>(`/requirements/${id}`, data),
  updateOrder: (requirements: { id: string; order: number }[]) => api.put('/requirements/reorder', requirements),
  delete: (id: string) => api.delete(`/requirements/${id}`),
  seed: () => api.post('/requirements/seed', {}),
};

export const clientRequirementsApi = {
  getAll: () => api.get<ClientRequirement[]>('/client-requirements'),
  getOne: (id: string) => api.get<ClientRequirement>(`/client-requirements/${id}`),
  getByClient: (clientId: string) => api.get<ClientRequirement[]>(`/client-requirements/client/${clientId}`),
  getByRetreat: (retreatId: string) => api.get<ClientRequirement[]>(`/client-requirements/retreat/${retreatId}`),
  getByClientAndRetreat: (clientId: string, retreatId: string, options?: ReadOptions) => api.get<ClientRequirement[]>(`/client-requirements/client/${clientId}/retreat/${retreatId}`, options),
  getRetreatOverview: (retreatId: string) => api.get<any>(`/client-requirements/retreat/${retreatId}/overview`),
  create: (data: Omit<ClientRequirement, '_id'>) => api.post<ClientRequirement>('/client-requirements', data),
  update: (id: string, data: Partial<ClientRequirement>) => api.patch<ClientRequirement>(`/client-requirements/${id}`, data),
  uploadFile: (id: string, file: File, uploadDir?: string) => {
    const formData = new FormData();
    formData.append('file', file);
    const url = `/client-requirements/${id}/upload${uploadDir ? `?uploadDir=${uploadDir}` : ''}`;
    return api.post<ClientRequirement>(url, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  markReceived: (id: string, data: any) => api.patch<ClientRequirement>(`/client-requirements/${id}/received`, data),
  markReviewed: (id: string, reviewerNotes: string) => api.patch<ClientRequirement>(`/client-requirements/${id}/reviewed`, { reviewerNotes }),
  markApproved: (id: string, approvedBy: string, notes?: string) => api.patch<ClientRequirement>(`/client-requirements/${id}/approved`, { approvedBy, notes }),
  markRejected: (id: string, rejectedBy: string, rejectionReason: string) => api.patch<ClientRequirement>(`/client-requirements/${id}/rejected`, { rejectedBy, rejectionReason }),
  initialize: (clientId: string, retreatId: string) => api.post<ClientRequirement[]>(`/client-requirements/initialize/${clientId}/${retreatId}`, {}),
  delete: (id: string) => api.delete(`/client-requirements/${id}`),
};

export const ceremoniesApi = {
  numberingState: () => api.get('/ceremonies/numbering/state', { suppressGlobalError: true } as ReadOptions),
  previewNumbers: (data: { fromId: string; startNumber?: number }) => api.post('/ceremonies/numbering/preview', data),
  applyNumbers: (data: { fromId: string; startNumber: number; snapshotHash: string; operationId: string }) => api.post('/ceremonies/numbering/apply', data),
  resumeNumbering: (operationId: string) => api.post(`/ceremonies/numbering/resume/${encodeURIComponent(operationId)}`, {}),
  getAll: () => api.get<Ceremony[]>('/ceremonies'),
  getOne: (id: string) => api.get<Ceremony>(`/ceremonies/${id}`),
  getByRetreat: (retreatId: string) => api.get<Ceremony[]>(`/ceremonies/retreat/${retreatId}`),
  create: (data: Partial<Ceremony> & { date: Date | string; operationId?: string }) => api.post<Ceremony>('/ceremonies', data),
  update: (id: string, data: Partial<Ceremony>) => api.patch<Ceremony>(`/ceremonies/${id}`, data),
  updateStatus: (id: string, status: string) => api.patch<Ceremony>(`/ceremonies/${id}/status`, { status }),
  updateMedicalApproval: (id: string, approvalData: any) => api.patch<Ceremony>(`/ceremonies/${id}/medical-approval`, approvalData),
  delete: (id: string) => api.delete(`/ceremonies/${id}`),

  // Participant endpoints
  addParticipant: (data: Omit<CeremonyParticipant, '_id'>) => api.post<CeremonyParticipant>('/ceremonies/participant', data),
  getParticipants: (ceremonyId: string) => api.get<CeremonyParticipant[]>(`/ceremonies/${ceremonyId}/participants`),
  getClientParticipations: (clientId: string) => api.get<CeremonyParticipant[]>(`/ceremonies/client/${clientId}/participations`),
  updateParticipant: (id: string, data: Partial<CeremonyParticipant>) => api.patch<CeremonyParticipant>(`/ceremonies/participant/${id}`, data),
  updateMedicalCheck: (id: string, medicalData: any) => api.patch<CeremonyParticipant>(`/ceremonies/participant/${id}/medical`, medicalData),
  recordSpoonIntake: (id: string, spoonData: any) => api.patch<CeremonyParticipant>(`/ceremonies/participant/${id}/spoons`, spoonData),
  recordPurge: (id: string, purgeData: any) => api.patch<CeremonyParticipant>(`/ceremonies/participant/${id}/purge`, purgeData),
  getRetreatSummary: (retreatId: string) => api.get<any>(`/ceremonies/retreat/${retreatId}/summary`),
};

export const boosterOffersApi = {
  getAll: () => api.get<BoosterOffer[]>('/booster-offers'),
  create: (data: Omit<BoosterOffer, '_id' | 'reserved' | 'remaining'>) => api.post<BoosterOffer>('/booster-offers', data),
  update: (id: string, data: Partial<BoosterOffer>) => api.patch<BoosterOffer>(`/booster-offers/${id}`, data),
  delete: (id: string) => api.delete(`/booster-offers/${id}`),
};

// Export the base api instance and Client type for use in other services
export { api };
export type { Client };

const medicalTrackingBaseUrl = '/client-medical';

export const medicalTrackingApi = {
  getAll: () => cachedGet<MedicalItem[]>('medical-tracking:all', () => api.get<MedicalItem[]>(medicalTrackingBaseUrl)),
  getNextDisplayId: async () => {
    const response = await medicalTrackingApi.getAll();
    const items = response.data || [];
    const nextDisplayId = items.reduce((max: number, item: MedicalItem) => {
      return Math.max(max, Number(item.display_id) || 0);
    }, 1000) + 1;
    return { data: nextDisplayId };
  },
  getOne: (id: string) => cachedGet<MedicalItem>(`medical-tracking:${id}`, () => api.get<MedicalItem>(`${medicalTrackingBaseUrl}/${id}`)),
  getByClient: (clientId: string) => cachedGet<MedicalItem[]>(`medical-tracking:client:${clientId}`, () => api.get<MedicalItem[]>(`${medicalTrackingBaseUrl}/client/${clientId}`)),
  getByType: async (type: 'EKG' | 'Liver' | 'Question') => {
    const response = await medicalTrackingApi.getAll();
    return { data: (response.data || []).filter((item: MedicalItem) => item.type === type) };
  },
  create: (data: Omit<MedicalItem, '_id'>) => {
    cacheService.clearPattern('medical-tracking:');
    return api.post<MedicalItem>(medicalTrackingBaseUrl, data);
  },
  update: (id: string, data: Partial<MedicalItem>) => {
    cacheService.clearPattern('medical-tracking:');
    return api.patch<MedicalItem>(`${medicalTrackingBaseUrl}/${id}`, data);
  },
  reviewItem: (id: string, reviewData: {
    medadvisor_review_result: 'OK' | 'caution' | 'NOT OK';
    medadvisor_review_notes: string;
    medadvisor_review_date?: Date | string;
  }) => {
    cacheService.clearPattern('medical-tracking:');
    return api.patch<MedicalItem>(`${medicalTrackingBaseUrl}/${id}`, reviewData);
  },
  uploadImage: (id: string, file: File) => {
    const formData = new FormData();
    formData.append('image', file);
    cacheService.clearPattern('medical-tracking:');
    return api.post<MedicalItem>(`${medicalTrackingBaseUrl}/${id}/upload-image`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  uploadFiles: (id: string, files: File[]) => {
    const formData = new FormData();
    files.forEach(file => {
      formData.append('files', file);
    });
    cacheService.clearPattern('medical-tracking:');
    return api.post(`${medicalTrackingBaseUrl}/${id}/upload-files`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  getFileUrl: (id: string, filePathOrKey: string) => {
    const normalized = (filePathOrKey || '').toLowerCase();
    const type = normalized.includes('liver') ? 'liver-panel' : 'ekg';
    return api.get(`${medicalTrackingBaseUrl}/${id}/file/${type}`, { responseType: 'blob' });
  },
  delete: (id: string) => {
    cacheService.clearPattern('medical-tracking:');
    return api.delete(`${medicalTrackingBaseUrl}/${id}`);
  },
};

// Medical Advisor API - restricted access for medical advisors only
export const medicalAdvisorApi = {
  // Get medical tracking items for review (medical advisor only)
  getMedicalTracking: () => cachedGet<MedicalItem[]>('medical-advisor:tracking', () => api.get<MedicalItem[]>('/medical-advisor/medical-tracking')),

  // Get specific medical tracking item for review
  getMedicalTrackingItem: (id: string) => cachedGet<MedicalItem>(`medical-advisor:tracking:${id}`, () => api.get<MedicalItem>(`/medical-advisor/medical-tracking/${id}`)),

  // Review medical tracking item (approve/deny/caution)
  reviewMedicalTracking: (id: string, reviewData: {
    medadvisor_review_result: 'OK' | 'caution' | 'NOT OK';
    medadvisor_review_notes: string;
  }) => {
    cacheService.clearPattern('medical-advisor:');
    return api.patch<MedicalItem>(`/medical-advisor/medical-tracking/${id}/review`, reviewData);
  },

  // Get basic client info for medical review
  getClientInfo: (clientId: string) => cachedGet<Client>(`medical-advisor:client:${clientId}`, () => api.get<Client>(`/medical-advisor/client/${clientId}`)),

  // Get dashboard statistics
  getDashboardStats: () => cachedGet<any>('medical-advisor:stats', () => api.get<any>('/medical-advisor/dashboard/stats'), 30000), // 30 second cache
};

export const medicalArtifactsApi = {
  getForBooking: (bookingId: string) => api.get<MedicalArtifact[]>(`/medical-artifacts/booking/${encodeURIComponent(bookingId)}`),
  getAll: (filters: {
    clientId?: string;
    retreatId?: string;
    bookingId?: string;
    bookingFlowItemId?: string;
    bookingFlowItemKey?: string;
    ceremonyId?: string;
    artifactType?: MedicalArtifact['artifactType'];
    status?: MedicalArtifact['status'];
    contextType?: MedicalArtifact['contextType'];
    purpose?: MedicalArtifact['purpose'];
    documentStage?: MedicalArtifact['documentStage'];
    documentType?: MedicalArtifact['documentType'];
  } = {}, options?: ReadOptions) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    const suffix = params.toString() ? `?${params.toString()}` : '';
    return readGet<MedicalArtifact[]>(`medical-artifacts:${suffix || 'all'}`, `/medical-artifacts${suffix}`, options);
  },
  getRetreatSubmissions: (filters: {
    retreat: string;
    artifactType?: MedicalArtifact['artifactType'] | 'all';
    documentStage?: MedicalArtifact['documentStage'] | 'all';
    status?: 'all' | 'missing' | 'received';
    search?: string;
  }) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value && value !== 'all') params.set(key, value);
    });
    return api.get<RetreatArtifactSubmissionsResponse>(`/medical-artifacts/retreat-submissions?${params.toString()}`);
  },
  getOne: (id: string) => cachedGet<MedicalArtifact>(`medical-artifacts:${id}`, () => api.get<MedicalArtifact>(`/medical-artifacts/${id}`)),
  generateEnglishTranslation: (id: string, sourceLanguage?: string, force = false) => {
    cacheService.clearPattern('medical-artifacts:');
    return api.post<MedicalArtifact>(`/medical-artifacts/${id}/english-translation`, { sourceLanguage, force });
  },
  generateReviewerTranslation: (id: string, targetLanguage: string, force = false) => {
    cacheService.clearPattern('medical-artifacts:');
    return api.post<MedicalArtifact>(`/medical-artifacts/${id}/reviewer-translation`, { targetLanguage, force });
  },
  generateAiAssessment: (id: string, force = false) => {
    cacheService.clearPattern('medical-artifacts:');
    return api.post<MedicalArtifact>(`/medical-artifacts/${id}/ai-assessment`, { force });
  },
  download: (id: string, language?: 'en' | 'original') => api.get<{ url: string; fileName: string; fileCount: number; expiresInSeconds: number }>(`/medical-artifacts/${id}/download`, { params: language ? { language } : {} }),
  getNextDisplayId: () => api.get<number>('/medical-artifacts/next-display-id'),
  getUploadTargetPreview: (artifactType: NonNullable<MedicalArtifact['artifactType']>, fileName?: string) => api.get<{
    storage: string;
    bucket: string | null;
    keyPattern: string;
    note: string;
    requiredEnvironment?: string[];
  }>(`/medical-artifacts/upload-target/preview?artifactType=${encodeURIComponent(artifactType)}&fileName=${encodeURIComponent(fileName || 'medical-record.pdf')}`),
  create: (data: MedicalArtifactCreateInput) => {
    cacheService.clearPattern('medical-artifacts:');
    invalidateBookingRequirements();
    return api.post<MedicalArtifact>('/medical-artifacts', data);
  },
  uploadFiles: (id: string, files: File[], options: { reviewRequestNumber?: number | string } = {}) => {
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));
    cacheService.clearPattern('medical-artifacts:');
    invalidateBookingRequirements();
    const params = new URLSearchParams();
    if (options.reviewRequestNumber) params.set('reviewRequestNumber', String(options.reviewRequestNumber));
    const suffix = params.toString() ? `?${params.toString()}` : '';
    const fileSummary = files.map((file) => ({
      name: file.name,
      type: file.type,
      size: file.size,
      lastModified: file.lastModified,
    }));
    console.debug('[medical-artifact-upload] starting', {
      artifactId: id,
      reviewRequestNumber: options.reviewRequestNumber,
      fileCount: files.length,
      files: fileSummary,
    });
    return api.post(`/medical-artifacts/${id}/upload-files${suffix}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then((response) => {
      console.debug('[medical-artifact-upload] success', {
        artifactId: id,
        status: response.status,
        response: response.data,
      });
      return response;
    }).catch((error) => {
      console.error('[medical-artifact-upload] failed', {
        artifactId: id,
        status: error?.response?.status,
        response: error?.response?.data,
        files: fileSummary,
        requestUrl: error?.config?.url,
        method: error?.config?.method,
        message: error?.message,
      });
      throw error;
    });
  },
  deleteFile: (id: string, storedPath: string) => {
    cacheService.clearPattern('medical-artifacts:');
    invalidateBookingRequirements();
    return api.delete<MedicalArtifact>(`/medical-artifacts/${id}/files?storedPath=${encodeURIComponent(storedPath)}`);
  },
  getFileBlob: (id: string, storedPath: string) => {
    const legacyFileUploadMatch = storedPath.match(/(?:^|\/)file-uploads\/view\/([^/?#]+)/);
    if (legacyFileUploadMatch?.[1]) {
      return api.get(`/file-uploads/view/${encodeURIComponent(legacyFileUploadMatch[1])}`, { responseType: 'blob', suppressGlobalError: true } as any);
    }
    return api.get(`/medical-artifacts/${id}/files/view?storedPath=${encodeURIComponent(storedPath)}`, { responseType: 'blob', suppressGlobalError: true } as any);
  },
  update: (id: string, data: Partial<MedicalArtifact>) => {
    cacheService.clearPattern('medical-artifacts:');
    invalidateBookingRequirements();
    return api.patch<MedicalArtifact>(`/medical-artifacts/${id}`, data);
  },
  delete: (id: string) => {
    cacheService.clearPattern('medical-artifacts:');
    invalidateBookingRequirements();
    return api.delete(`/medical-artifacts/${id}`);
  },
};

export const helperAccessApi = {
  getCurrentRetreat: () => cachedGet<any>('helper-current-retreat', () => api.get('/helper/current-retreat'), 15000),
  uploadEkg: (bookingId: string, files: File[], data: { notes?: string; receivedAt?: string } = {}) => {
    const formData = new FormData();
    formData.append('bookingId', bookingId);
    if (data.notes !== undefined) formData.append('notes', data.notes);
    if (data.receivedAt) formData.append('receivedAt', data.receivedAt);
    files.forEach((file) => formData.append('files', file));
    cacheService.clearPattern('helper-current-retreat');
    cacheService.clearPattern('medical-artifacts:');
    return api.post('/helper/current-retreat/ekg', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  createBloodPressure: (bookingId: string, data: {
    systolic: number | string;
    diastolic: number | string;
    pulse?: number | string;
    measuredAt?: string;
    notes?: string;
  }) => {
    cacheService.clearPattern('helper-current-retreat');
    cacheService.clearPattern('medical-artifacts:');
    return api.post('/helper/current-retreat/blood-pressure', { bookingId, ...data });
  },
  updateRecord: (id: string, data: Record<string, any>) => {
    cacheService.clearPattern('helper-current-retreat');
    cacheService.clearPattern('medical-artifacts:');
    return api.patch(`/helper/current-retreat/records/${id}`, data);
  },
  deleteRecord: (id: string) => {
    cacheService.clearPattern('helper-current-retreat');
    cacheService.clearPattern('medical-artifacts:');
    return api.delete(`/helper/current-retreat/records/${id}`);
  },
};

export const fileUploadsApi = {
  upload: (formData: FormData) => {
    cacheService.clearPattern('file-uploads:');
    return api.post<FileUpload>('/file-uploads/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },
  getAll: (filters: { documentKind?: FileUpload['documentKind']; foreignKey?: string; isActive?: boolean; uploadedBy?: string } = {}) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== '') params.set(key, String(value));
    });
    const suffix = params.toString() ? `?${params.toString()}` : '';
    return cachedGet<FileUpload[]>(`file-uploads:${suffix || 'all'}`, () => api.get<FileUpload[]>(`/file-uploads${suffix}`));
  },
  getStats: () => cachedGet<any>('file-uploads:stats', () => api.get('/file-uploads/stats')),
  getViewBlob: (fileHash: string) =>
    api.get(`/file-uploads/view/${fileHash}`, { responseType: 'blob', suppressGlobalError: true } as any),
};

export const jotformApi = {
  resolveContractLink: (bookingId: string) => api.get<{ redirectUrl: string }>(`/jotform/contracts/link/${bookingId}`, {
    suppressAuthRedirect: true,
  } as any),
};

export const configSummaryApi = {
  // This is an optional admin-only diagnostic. A denied/unavailable summary
  // must never replace the current page with the global API error overlay.
  get: () => api.get('/config-summary', { suppressGlobalError: true } as any),
};

export interface S3ReadOverrideSettings {
  key: string;
  enabled: boolean;
  bucketOverride: string | null;
  reason: string | null;
  updatedBy: string | null;
  expiresAt: string | null;
}

export const storageSettingsApi = {
  getS3ReadOverride: () => cachedGet<S3ReadOverrideSettings>('storage-settings:s3-read-override', () => api.get<S3ReadOverrideSettings>('/storage-settings/s3-read-override')),
  updateS3ReadOverride: (data: { enabled: boolean; bucketOverride?: string; reason?: string; expiresAt?: string }) => {
    cacheService.clearPattern('storage-settings:');
    return api.patch<S3ReadOverrideSettings>('/storage-settings/s3-read-override', data);
  },
};

export const auditLogsApi = {
  getAll: (filters: {
    action?: string;
    entityType?: string;
    entityId?: string;
    actorUserId?: string;
    actorEmail?: string;
    keyword?: string;
    dateFrom?: string;
    dateTo?: string;
    page?: number;
    limit?: number;
  } = {}) => api.get('/audit-logs', { params: filters }),
  getOne: (id: string) => api.get(`/audit-logs/${id}`),
};

export const developmentRefreshApi = {
  status: () => api.get('/development-refresh', { suppressGlobalError: true } as ReadOptions),
  start: (confirmation: string) => api.post('/development-refresh', { confirmation }, { suppressGlobalError: true } as ReadOptions),
};

export const backupsApi = {
  exportBackup: (options: { redactEmails?: boolean; emailReplacement?: string; collections?: string } = {}) =>
    api.get('/backups/export', {
      params: options,
      responseType: 'blob',
    }),
  importBackup: (file: File, options: {
    dryRun?: boolean;
    confirm?: string;
    emailMode?: 'preserve' | 'override';
    overrideEmail?: string;
    collections?: string;
  } = {}) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/backups/import', formData, {
      params: {
        dryRun: options.dryRun === false ? 'false' : 'true',
        confirm: options.confirm,
        emailMode: options.emailMode || 'preserve',
        overrideEmail: options.overrideEmail,
        collections: options.collections,
      },
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  exportToS3: (options: {
    bucket?: string;
    environment?: string;
    compress?: boolean;
    redactEmails?: boolean;
    emailReplacement?: string;
    collections?: string;
  } = {}) => api.post('/backups/s3/export', {}, { params: options }),
  listS3Files: (options: {
    bucket?: string;
    environment?: string;
    prefix?: string;
    maxKeys?: number;
    continuationToken?: string;
  } = {}) => api.get('/backups/s3/files', { params: options, suppressGlobalError: true } as ReadOptions),
  downloadS3File: (options: { bucket?: string; key: string }) =>
    api.get('/backups/s3/download', {
      params: options,
      responseType: 'blob',
    }),
  importFromS3: (options: {
    bucket?: string;
    key: string;
    dryRun?: boolean;
    confirm?: string;
    emailMode?: 'preserve' | 'override';
    overrideEmail?: string;
    collections?: string;
  }) => api.post('/backups/s3/import', {}, {
    params: {
      ...options,
      dryRun: options.dryRun === false ? 'false' : 'true',
    },
  }),
  getLogs: (filters: { action?: string; storage?: string; limit?: number } = {}) =>
    api.get('/backups/logs', { params: filters }),
};

export const usersApi = {
  findAll: () => api.get<any[]>('/users'),
};

export interface PendingEmailPreview {
  id?: string;
  safety: boolean;
  versions: { code: string; language: string; subject: string; body: string }[];
  recipients: { clientId: string; email: string; code: string; status: string }[];
  excluded: string[];
  missing: number;
  fallback: string[];
}

export const medicalReviewRequestsApi = {
  previewPendingEmail: (draft: { subject: string; body: string; translate: boolean }) =>
    api.post<PendingEmailPreview>('/medical-review-requests/pending-email/preview', draft, { timeout: 90000, suppressGlobalError: true } as any),
  sendPendingEmail: (id: string, clientId: string) =>
    api.post<{status: string}>(`/medical-review-requests/pending-email/${id}/send/${clientId}`, {}, { timeout: 90000, suppressGlobalError: true } as any),
  getWorkspace: () => api.get<MedicalReviewRequest[]>('/medical-review-requests/workspace-index', {suppressGlobalError:true} as any),
  assignAdvisor: async (id: string, assignedToUserId: string, expectedUpdatedAt?: string) => {
    const response = await api.patch<MedicalReviewRequest>(`/medical-review-requests/${id}`, {
      assignedToUserId, expectedUpdatedAt: expectedUpdatedAt ?? '',
    }, { suppressGlobalError: true } as any);
    cacheService.clearPattern('medical-review-requests:');
    invalidateBookingRequirements();
    return response;
  },
  setReviewMethod: (id:string, method:'whatsapp'|'review_link'|'direct', expectedUpdatedAt?:string) => {
    cacheService.clearPattern('medical-review-requests:');
    return api.patch<MedicalReviewRequest>(`/medical-review-requests/${id}/review-method`, {method,expectedUpdatedAt}, {suppressGlobalError:true} as any);
  },
  previewBookingLink: (id: string, bookingId?: string) => api.get<any>(`/medical-review-requests/${encodeURIComponent(id)}/booking-link`, { params: bookingId ? { bookingId } : {} }),
  linkBooking: async (id: string, bookingId: string, previewToken: string) => {
    try { return await api.post<any>(`/medical-review-requests/${encodeURIComponent(id)}/booking-link`, { bookingId, previewToken }); }
    finally { for (const prefix of ['medical-review-requests:', 'medical-artifacts:', 'bookings:', 'booking-flow:']) cacheService.clearPattern(prefix); }
  },

  setFollowUp: (id: string, followUpRequired: boolean) => {
    cacheService.clearPattern('medical-review-requests:');
    return api.patch<Partial<MedicalReviewRequest>>(`/medical-review-requests/${encodeURIComponent(id)}/follow-up`, { followUpRequired }, { suppressGlobalError: true } as any);
  },
  downloadForWhatsapp: (id: string) => api.get<{ url: string; fileName: string; fileCount: number }>(`/medical-review-requests/${encodeURIComponent(id)}/whatsapp-download`, { suppressGlobalError: true } as any),
  downloadArtifact: (id: string, artifactId: string, fileKey: string) => api.get<{ url: string; fileName: string }>(`/medical-review-requests/${id}/artifacts/${artifactId}/download`, { params: { fileKey } }),
  getRequestTypes: () => api.get<Array<{ key: NonNullable<MedicalReviewRequest['requestType']>; label: string }>>('/medical-review-requests/request-types'),
  getAll: (filters: {
    clientId?: string;
    retreatId?: string;
    bookingFlowItemId?: string;
    medicalTrackingId?: string;
    artifactId?: string;
    bookingId?: string;
    documentStage?: MedicalArtifact['documentStage'];
    documentType?: MedicalArtifact['documentType'];
    artifactType?: MedicalArtifact['artifactType'];
    requestType?: MedicalReviewRequest['requestType'];
  } = {}, options?: ReadOptions) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    const suffix = params.toString() ? `?${params.toString()}` : '';
    return readGet<MedicalReviewRequest[]>(`medical-review-requests:${suffix || 'all'}`, `/medical-review-requests${suffix}`, options);
  },
  getQueue: () => api.get<MedicalReviewRequest[]>('/medical-review-requests/queue'),
  downloadPendingArtifacts: (groupId: string, unsentOnly = true, language?: 'en' | 'original') => api.get<{ url: string; fileName: string; fileCount: number; expiresInSeconds: number }>(`/medical-review-requests/groups/${encodeURIComponent(groupId)}/pending-artifacts/download`, { params: { unsentOnly: unsentOnly ? 'true' : 'false', ...(language ? { language } : {}) } }),
  markAdvisorSent: async (requestIds: string[]) => {
    const response = await api.post<{ updated: number }>('/medical-review-requests/mark-advisor-sent', { requestIds });
    cacheService.clearPattern('medical-review-requests:');
    return response;
  },
  getOne: (id: string, options?: ReadOptions) => readGet<MedicalReviewRequest>(`medical-review-requests:${id}`, `/medical-review-requests/${id}`, options),
  getClientMessages: (id: string) => api.get<{ messages: SentEmail[]; skippedNotifications: Array<{ decision?: string; reason?: 'master_switch_disabled' | 'decision_type_disabled' | 'no_client_email'; processedAt?: string }> }>(`/medical-review-requests/${id}/client-messages`),
  getContext: (id: string) => cachedGet<any>(`medical-review-requests:${id}:context`, () => api.get<any>(`/medical-review-requests/${id}/context`)),
  generateMedicalSummary: (id: string) => api.post<{ summary: string; generatedBy: 'rules' | 'openai'; model?: string; unavailableReason?: string; generatedAt: string }>(`/medical-review-requests/${id}/medical-summary/generate`),
  getByClientAndRetreat: (clientId: string, retreatId: string) => cachedGet<MedicalReviewRequest[]>(`medical-review-requests:${clientId}:${retreatId}`, () => api.get<MedicalReviewRequest[]>(`/medical-review-requests?clientId=${clientId}&retreatId=${retreatId}`)),
  getByMedicalTracking: (medicalTrackingId: string) => cachedGet<MedicalReviewRequest[]>(`medical-review-requests:tracking:${medicalTrackingId}`, () => api.get<MedicalReviewRequest[]>(`/medical-review-requests?medicalTrackingId=${medicalTrackingId}`)),
  getByArtifact: (artifactId: string, options?: ReadOptions) => readGet<MedicalReviewRequest[]>(`medical-review-requests:artifact:${artifactId}`, `/medical-review-requests?artifactId=${artifactId}`, options),
  getByArtifacts: (artifactIds: string[]) => {
    const normalizedIds = Array.from(new Set(artifactIds.filter(Boolean))).sort();
    if (!normalizedIds.length) {
      return Promise.resolve({ data: [] as MedicalReviewRequest[] });
    }
    return cachedGet<MedicalReviewRequest[]>(
      `medical-review-requests:artifacts:${normalizedIds.join(',')}`,
      () => api.get<MedicalReviewRequest[]>(`/medical-review-requests/by-artifacts?artifactIds=${encodeURIComponent(normalizedIds.join(','))}`)
    );
  },
  getNextDisplayId: () => api.get<number>('/medical-review-requests/next-display-id'),
  create: (data: Omit<MedicalReviewRequest, '_id'>) => {
    cacheService.clearPattern('medical-review-requests:');
    invalidateBookingRequirements();
    return api.post<MedicalReviewRequest>('/medical-review-requests', data);
  },
  createFromTracking: (medicalTrackingId: string, requestType?: 'ekg' | 'liver' | 'both', data: Partial<MedicalReviewRequest> = {}) => {
    cacheService.clearPattern('medical-review-requests:');
    invalidateBookingRequirements();
    return api.post<MedicalReviewRequest>(`/medical-review-requests/from-tracking/${medicalTrackingId}`, { ...data, requestType });
  },
  createFromArtifact: (artifactId: string, requestType?: MedicalReviewRequest['requestType'], data: Partial<MedicalReviewRequest> = {}) => {
    cacheService.clearPattern('medical-review-requests:');
    invalidateBookingRequirements();
    return api.post<MedicalReviewRequest>(`/medical-review-requests/from-artifact/${artifactId}`, { ...data, requestType });
  },
  update: (id: string, data: Partial<MedicalReviewRequest>) => {
    cacheService.clearPattern('medical-review-requests:');
    invalidateBookingRequirements();
    return api.patch<MedicalReviewRequest>(`/medical-review-requests/${id}`, data);
  },
  resetReview: (id: string, reason: string) => {
    cacheService.clearPattern('medical-review-requests:');
    invalidateBookingRequirements();
    return api.patch<MedicalReviewRequest>(`/medical-review-requests/${id}/reset-review`, { reason });
  },
  updateClientVisibleAdminNote: (id: string, note: string) => {
    cacheService.clearPattern('medical-review-requests:');
    invalidateBookingRequirements();
    return api.patch<MedicalReviewRequest>(`/medical-review-requests/${id}/client-visible-admin-note`, { note });
  },
  emailClientVisibleAdminNote: (id: string) => api.post<{ emailSent: boolean; message: string }>(`/medical-review-requests/${id}/client-visible-admin-note/email`),
  notifySubmission: (id: string) => api.post<{ emailSent: boolean; message: string }>(`/medical-review-requests/${id}/notify-submission`),
  translateClientVisibleAdminNote: (id: string, language: string) => api.post<MedicalReviewRequest>(`/medical-review-requests/${id}/client-visible-admin-note/translate`, { language }),
  getPublic: (token: string) => api.get<{ request: MedicalReviewRequest; artifacts: MedicalArtifact[] }>(
    `/medical-review-public/${encodeURIComponent(token)}`,
    { suppressAuthRedirect: true, suppressGlobalError: true } as any
  ),
  exchangeAccessLink: (token: string) => api.post<{
    access_token: string;
    expiresAt: string;
    redirectTo: string;
    reviewRequestId: string;
    user: {
      id?: string;
      email: string;
      role: string;
      firstName?: string;
      lastName?: string;
      accessType?: string;
      medicalReviewRequestId?: string;
      accessLinkId?: string;
    };
  }>(
    `/medical-review-public/access/${encodeURIComponent(token)}`,
    {},
    { suppressAuthRedirect: true, suppressGlobalError: true } as any
  ),
  // PPVC-1069: strictly single-record "mrr-<displayId>" quick-access links -
  // unauthenticated, never issues a session. The timezone header lets the
  // server's audit trail record the reviewer's own local time alongside IP.
  listQuickAccessPending: (displayId: string, token: string) => api.get<Array<{ displayId: number; requestType?: string; clientName: string }>>(
    `/medical-review-quick-access/mrr-${encodeURIComponent(displayId)}/${encodeURIComponent(token)}/pending`,
    { publicQuickAccess: true, suppressAuthRedirect: true, suppressGlobalError: true } as any,
  ),
  getQuickAccess: (displayId: string | number, token: string, targetId?: number) => api.get<{ request: MedicalReviewRequest; artifacts: MedicalArtifact[] }>(
    `/medical-review-quick-access/mrr-${encodeURIComponent(String(displayId))}/${encodeURIComponent(token)}${targetId === undefined ? '' : `/pending/${targetId}`}`,
    { headers: { 'X-Client-Timezone': Intl.DateTimeFormat().resolvedOptions().timeZone }, publicQuickAccess: true, suppressAuthRedirect: true, suppressGlobalError: true } as any,
  ),
  // PPVC-1088: WONT_DO ("pass to another advisor") carries the same
  // wontDoReason/wontDoNote shape the authenticated desktop admin path uses
  // (QuickAccessDecisionDto already validates it identically - reason
  // required, note required only when reason is "other").
  submitQuickAccessDecision: (displayId: string | number, token: string, data: { reviewDecision: string; medicalStaffNotes?: string; overallNotes?: string; reviewNotes?: string; wontDoReason?: string; wontDoNote?: string }, targetId?: number) => api.post<MedicalReviewRequest>(
    `/medical-review-quick-access/mrr-${encodeURIComponent(String(displayId))}/${encodeURIComponent(token)}${targetId === undefined ? '' : `/pending/${targetId}`}/decision`,
    data,
    { headers: { 'X-Client-Timezone': Intl.DateTimeFormat().resolvedOptions().timeZone }, publicQuickAccess: true, suppressAuthRedirect: true, suppressGlobalError: true } as any,
  ),
  getAccessLinks: (id: string) => api.get<any[]>(`/medical-review-requests/${id}/access-links`),
  updateAdvisorHandoff: (id: string, input: { action: 'set_method' | 'mark_sent'; responseMethod: 'review_link' | 'whatsapp_reply'; expectedUpdatedAt?: string }) => {
    cacheService.clearPattern('medical-review-requests:');
    return api.patch<MedicalReviewRequest>(`/medical-review-requests/${id}/advisor-handoff`, input);
  },
  recordManualWhatsAppReply: (id: string, input: any) => {
    cacheService.clearPattern('medical-review-requests:'); invalidateBookingRequirements();
    return api.post<MedicalReviewRequest>(`/medical-review-requests/${id}/manual-whatsapp-reply`, input);
  },
  createAccessLink: (id: string) => api.post<any>(`/medical-review-requests/${id}/access-links`, {}),
  revokeAccessLink: (accessLinkId: string) => api.patch<any>(`/medical-review-requests/access-links/${accessLinkId}/revoke`, {}),
  getGroups: () => api.get<MedicalReviewGroup[]>('/medical-review-requests/groups'),
  getGroup: (id: string) => api.get<MedicalReviewGroup>(`/medical-review-requests/groups/${id}`),
  reorderGroups: (orderedGroupIds: string[]) => {
    cacheService.clearPattern('medical-review-requests:');
    return api.patch<MedicalReviewGroup[]>('/medical-review-requests/groups/order', { orderedGroupIds });
  },
  updateGroup: (id: string, data: {
    title?: string;
    groupType?: 'retreat' | 'ceremony' | 'custom';
    retreatId?: string;
    ceremonyNumber?: number;
    endDate?: string | null;
    sortOrder?: number;
    reviewRequestIds?: string[];
    removeReviewRequestIds?: string[];
    replaceReviewRequestIds?: string[];
    reviewerUserId?: string;
  }) => {
    cacheService.clearPattern('medical-review-requests:');
    return api.patch<MedicalReviewGroup>(`/medical-review-requests/groups/${id}`, data);
  },
  addRequestsToGroup: (id: string, reviewRequestIds: string[]) => {
    cacheService.clearPattern('medical-review-requests:');
    return api.post<MedicalReviewGroup>(`/medical-review-requests/groups/${id}/requests`, { reviewRequestIds });
  },
  deleteGroup: (id: string) => {
    cacheService.clearPattern('medical-review-requests:');
    return api.delete<{ deleted: boolean; groupId: string; removedRequestIds: string[] }>(`/medical-review-requests/groups/${id}`);
  },
  createGroup: (data: {
    title?: string;
    groupType?: 'retreat' | 'ceremony' | 'custom';
    retreatId?: string;
    ceremonyNumber?: number;
    endDate?: string;
    reviewRequestIds: string[];
    reviewerUserId: string;
  }) => {
    cacheService.clearPattern('medical-review-requests:');
    return api.post<any>('/medical-review-requests/groups', data);
  },
  review: (id: string, reviewData: {
    expectedUpdatedAt?: string;
    onBehalfOfAssignedAdvisor?: boolean;
    delegationReason?: string;
    status?: string;
    reviewDecision?: 'OK' | 'caution' | 'more_info_needed' | 'NOT OK' | 'WONT_DO';
    wontDoReason?: 'duplicate' | 'not_relevant' | 'mistake' | 'no_longer_needed' | 'test_request' | 'other';
    wontDoNote?: string;
    reviewNotes?: string;
    overallNotes?: string;
    medicalStaffNotes?: string;
    fileReviews?: MedicalReviewRequest['fileReviews'];
    ekgReviewDecision?: 'OK' | 'caution' | 'NOT OK';
    ekgReviewNotes?: string;
    liverReviewDecision?: 'OK' | 'caution' | 'NOT OK';
    liverReviewNotes?: string;
    reviewedBy?: string;
  }) => {
    cacheService.clearPattern('medical-review-requests:');
    return api.patch<MedicalReviewRequest>(`/medical-review-requests/${id}/review`, reviewData);
  },
  delete: (id: string) => {
    cacheService.clearPattern('medical-review-requests:');
    return api.delete(`/medical-review-requests/${id}`);
  },
};

export const bookingFlowApi = {
  getRetreatWorkflowSummary: (retreatId: string, options?: ReadOptions) => api.get<RetreatWorkflowSummary>(`/booking-flow/retreats/${retreatId}/workflow-summary`, options),
  getTemplates: (retreatId: string) => cachedGet<BookingFlowTemplate[]>(`booking-flow:templates:${retreatId}`, () => api.get<BookingFlowTemplate[]>(`/booking-flow/templates?retreatId=${retreatId}`)),
  getLibraryTemplates: () => cachedGet<BookingFlowTemplate[]>(
    'booking-flow:library:templates',
    async () => {
      try {
        return await api.get<BookingFlowTemplate[]>('/booking-flow/library/templates');
      } catch (error: any) {
        if (error?.response?.status === 404) {
          return api.get<BookingFlowTemplate[]>('/booking-flow/templates?templateScope=global');
        }
        throw error;
      }
    }
  ),
  exportLibraryBackup: () => api.get<any>('/booking-flow/library/backup/export'),
  previewLibraryImport: (backup: any, mode: 'merge_by_key' | 'restore_exact_ids') => api.post<any>('/booking-flow/library/backup/preview', { backup, mode }),
  importLibraryBackup: (backup: any, mode: 'merge_by_key' | 'restore_exact_ids') => {
    cacheService.clearPattern('booking-flow:');
    return api.post<any>('/booking-flow/library/backup/import', { backup, mode });
  },
  createTemplate: (data: Omit<BookingFlowTemplate, '_id'>) => {
    cacheService.clearPattern('booking-flow:');
    return api.post<BookingFlowTemplate>('/booking-flow/templates', data);
  },
  createLibraryTemplate: (data: Omit<BookingFlowTemplate, '_id'>) => {
    cacheService.clearPattern('booking-flow:');
    return api.post<BookingFlowTemplate>('/booking-flow/library/templates', data);
  },
  updateTemplate: (id: string, data: Partial<BookingFlowTemplate>) => {
    cacheService.clearPattern('booking-flow:');
    return api.patch<BookingFlowTemplate>(`/booking-flow/templates/${id}`, data);
  },
  updateLibraryTemplate: (id: string, data: Partial<BookingFlowTemplate>) => {
    cacheService.clearPattern('booking-flow:');
    return api.patch<BookingFlowTemplate>(`/booking-flow/library/templates/${id}`, data);
  },
  deleteTemplate: (id: string) => {
    cacheService.clearPattern('booking-flow:');
    return api.delete(`/booking-flow/templates/${id}`);
  },
  deleteLibraryTemplate: (id: string) => {
    cacheService.clearPattern('booking-flow:');
    return api.delete(`/booking-flow/library/templates/${id}`);
  },
  seedTemplates: (retreatId: string) => {
    cacheService.clearPattern('booking-flow:');
    return api.post(`/booking-flow/templates/seed/${retreatId}`, {});
  },
  seedLibraryTemplates: () => {
    cacheService.clearPattern('booking-flow:');
    return api.post('/booking-flow/library/templates/seed', {});
  },
  applyLibraryToRetreat: (retreatId: string) => {
    cacheService.clearPattern('booking-flow:');
    return api.post(`/booking-flow/library/templates/apply/${retreatId}`, {});
  },
  applyLibraryTemplateToRetreat: (templateId: string, retreatId: string) => {
    cacheService.clearPattern('booking-flow:');
    return api.post(`/booking-flow/library/templates/${templateId}/apply/${retreatId}`, {});
  },
  generateForBooking: (bookingId: string) => {
    cacheService.clearPattern('booking-flow:');
    return api.post<BookingFlowItem[]>(`/booking-flow/generate/booking/${bookingId}`, {});
  },
  generateForRetreat: (retreatId: string) => {
    cacheService.clearPattern('booking-flow:');
    return api.post<BookingFlowItem[]>(`/booking-flow/generate/retreat/${retreatId}`, {});
  },
  getItems: (params: { bookingId?: string; retreatId?: string; clientId?: string }, options?: ReadOptions) => {
    const query = new URLSearchParams();
    if (params.bookingId) query.set('bookingId', params.bookingId);
    if (params.retreatId) query.set('retreatId', params.retreatId);
    if (params.clientId) query.set('clientId', params.clientId);
    const key = `booking-flow:items:${query.toString()}`;
    return readGet<BookingFlowItem[]>(key, `/booking-flow/items?${query.toString()}`, options);
  },
  getBookingRequirements: (bookingId: string, options: { compact?: boolean; refresh?: boolean; suppressGlobalError?: boolean } = {}) => {
    if (options.refresh) invalidateBookingRequirements();
    return cachedGet<{
    items: BookingFlowItem[];
    templates: BookingFlowTemplate[];
    libraryTemplates: BookingFlowTemplate[];
    actionLogs: BookingFlowActionLog[];
    artifacts: MedicalArtifact[];
    documents: BookingDocument[];
    documentCandidates: BookingDocument[];
    reviews: MedicalReviewRequest[];
    requirements: Array<{
      itemId: string;
      key: string;
      readinessGroup?: string;
      reviewRequired: boolean;
      state: 'missing' | 'received' | 'pending_review' | 'approved' | 'caution' | 'needs_resubmission' | 'declined';
      artifactIds: string[];
      documentIds: string[];
      latestReviewId?: string;
      requiredFromClient: boolean;
      clientFacingName?: { en?: string; pl?: string; cz?: string };
      clientFacingDescription?: { en?: string; pl?: string; cz?: string };
    }>;
  }>(
    `booking-flow:booking-requirements:${bookingId}:${options.compact ? 'compact' : 'full'}`,
    () => api.get(`/booking-flow/bookings/${bookingId}/requirements${options.compact ? '?compact=true' : ''}`, { suppressGlobalError: options.suppressGlobalError } as ReadOptions)
    );
  },
  getBookingRequirementDocumentCandidates: (bookingId: string) =>
    api.get<BookingDocument[]>(`/booking-flow/bookings/${bookingId}/requirement-document-candidates`),
  getMissingClientRequirements: (bookingId: string) =>
    api.get<{ bookingId: string; count: number; ready: boolean; missing: Array<any> }>(`/booking-flow/bookings/${bookingId}/missing-client-requirements`),
  getBookingWorkflowSnapshot: (bookingId: string, options: { refresh?: boolean } = {}) => {
    const key = `booking-flow:workflow-snapshot:${bookingId}`;
    if (options.refresh) cacheService.clearPattern(key);
    return cachedGet<{
      items: BookingFlowItem[];
      actionLogs: BookingFlowActionLog[];
      documents: BookingDocument[];
    }>(key, () => api.get(`/booking-flow/bookings/${bookingId}/workflow-snapshot`), 30000);
  },
  getMatrix: (retreatId: string) => cachedGet<any>(`booking-flow:matrix:${retreatId}`, () => api.get<any>(`/booking-flow/matrix/${retreatId}`)),
  getItem: (id: string) => cachedGet<BookingFlowItem>(`booking-flow:item:${id}`, () => api.get<BookingFlowItem>(`/booking-flow/items/${id}`)),
  createItem: (data: Partial<BookingFlowItem> & { bookingId: string; title: string }) => {
    cacheService.clearPattern('booking-flow:');
    return api.post<BookingFlowItem>('/booking-flow/items', data);
  },
  changeMedicalRequirement: async (bookingId: string, itemId: string, required: boolean, reason?: string) => {
    const response = await api.patch(`/booking-flow/bookings/${bookingId}/items/${itemId}/medical-requirement`,
      { required, reason }, { suppressGlobalError: true } as any);
    cacheService.clearPattern('booking-flow:');
    return response;
  },
  updateItem: (id: string, data: Partial<BookingFlowItem>) => {
    cacheService.clearPattern('booking-flow:');
    return api.patch<BookingFlowItem>(`/booking-flow/items/${id}`, data);
  },
  completeItem: (id: string, notes?: string) => {
    cacheService.clearPattern('booking-flow:');
    return api.patch<BookingFlowItem>(`/booking-flow/items/${id}/complete`, { notes });
  },
  sendItemEmail: (id: string) => {
    cacheService.clearPattern('booking-flow:');
    cacheService.clearPattern('communications:sent-emails');
    return api.post<{ item: BookingFlowItem; sentEmail: SentEmail }>(`/booking-flow/items/${id}/send-email`, {});
  },
  getItemEmailComposeData: async (id: string, actionKey?: string) => {
    const request = () => api.get<{
    to: string;
    templateId: string;
    configuredTemplateId?: string;
    requestedLanguage?: string;
    resolvedLanguage?: string;
    languageFallbackUsed?: boolean;
    clientId: string;
    retreatId: string;
    relatedEntityType: string;
    relatedEntityId: string;
    actionKey?: string;
    actionLabel?: string;
    variables: Record<string, any>;
    }>(`/booking-flow/items/${id}/email-compose-data${actionKey ? `?actionKey=${encodeURIComponent(actionKey)}` : ''}`);

    try {
      return await request();
    } catch (error: any) {
      // A GET is safe to retry when a deploy/gateway interruption produced no
      // HTTP response. Do not retry application, authorization, or validation errors.
      if (error?.response) throw error;
      await new Promise((resolve) => setTimeout(resolve, 750));
      return request();
    }
  },
  getItemReminderPreview: (id: string) => api.get<{
    to: string;
    subject: string;
    bodyText: string;
    stepKey: string;
    stepTitle: string;
    dueDate?: string;
    uploadUrl: string;
    actionKey: string;
    reminderCount: number;
    lastReminderAt?: string;
    duplicateBlocked: boolean;
    duplicateWarning: boolean;
    suggestedFollowUpDate: string;
    history: BookingFlowActionLog[];
  }>(`/booking-flow/items/${id}/reminder-preview`),
  sendItemReminder: (id: string, data: { subject: string; bodyText: string; followUpDate?: string; overrideDuplicate?: boolean }) => {
    cacheService.clearPattern('booking-flow:');
    cacheService.clearPattern('communications:sent-emails');
    return api.post(`/booking-flow/items/${id}/send-reminder`, data);
  },
  getItemReminderAutomation: (id: string) => api.get<{
    paused: boolean;
    pauseReason?: string;
    resumeAt?: string;
    schedules: Array<{
      _id: string;
      ruleKey: string;
      actionType: 'send_email' | 'create_staff_task';
      scheduledFor: string;
      status: string;
      executedAt?: string;
      lastError?: string;
    }>;
  }>(`/booking-flow/items/${id}/reminder-automation`),
  setItemReminderAutomationPaused: (id: string, data: { paused: boolean; reason?: string; resumeAt?: string }) => {
    cacheService.clearPattern('booking-flow:');
    return api.patch(`/booking-flow/items/${id}/reminder-automation/pause`, data);
  },
  syncReminderAutomation: () => api.post('/booking-flow/reminder-automation/sync', {}),
  processReminderAutomation: (limit = 50) => api.post('/booking-flow/reminder-automation/process', { limit }),
  getReminderSchedules: (params: Record<string, any> = {}) => api.get('/booking-flow/reminder-automation/schedules', { params }),
  updateReminderSchedule: (id: string, data: { scheduledFor?: string; status?: 'scheduled' | 'paused' | 'cancelled' }) =>
    api.patch(`/booking-flow/reminder-automation/schedules/${id}`, data),
  getMedicationStopPlan: (bookingId: string) => api.get(`/booking-flow/bookings/${bookingId}/medication-stop-plan`),
  saveMedicationStopPlan: (bookingId: string, entries: Record<string, any>[], allClear = false, allClearNote = '', options: Record<string, any> = {}) =>
    api.put(`/booking-flow/bookings/${bookingId}/medication-stop-plan`, { entries, allClear, allClearNote, ...options }),
  approveMedicationStopPlan: (bookingId: string) => api.post(`/booking-flow/bookings/${bookingId}/medication-stop-plan/approve`, {}),
  publishMedicationStopPlan: (bookingId: string) => api.post(`/booking-flow/bookings/${bookingId}/medication-stop-plan/publish`, {}),
  cancelMedicationStopPlan: (bookingId: string) => api.post(`/booking-flow/bookings/${bookingId}/medication-stop-plan/cancel`, {}),
  getItemActionLogs: (id: string) => cachedGet<BookingFlowActionLog[]>(
    `booking-flow:item-action-logs:${id}`,
    () => api.get<BookingFlowActionLog[]>(`/booking-flow/items/${id}/action-logs`)
  ),
  getBookingActionLogs: (bookingId: string) => cachedGet<BookingFlowActionLog[]>(
    `booking-flow:booking-action-logs:${bookingId}`,
    () => api.get<BookingFlowActionLog[]>(`/booking-flow/bookings/${bookingId}/action-logs`)
  ),
  recordItemEmailSent: (id: string, sentEmailId: string, actionKey?: string) => {
    cacheService.clearPattern('booking-flow:');
    cacheService.clearPattern('communications:sent-emails');
    return api.post<{ item: BookingFlowItem; actionLog: BookingFlowActionLog }>(`/booking-flow/items/${id}/record-email-sent`, { sentEmailId, actionKey });
  },
  recordItemAction: (id: string, data: { actionKey?: string; actionLabel?: string; actionType?: string; statusAfter?: string; notes?: string; metadata?: Record<string, any> }) => {
    cacheService.clearPattern('booking-flow:');
    return api.post<{ item: BookingFlowItem; actionLog: BookingFlowActionLog }>(`/booking-flow/items/${id}/record-action`, data);
  },
  sendTemplateEmailToRetreat: (retreatId: string, templateId: string) => {
    cacheService.clearPattern('booking-flow:');
    cacheService.clearPattern('communications:sent-emails');
    return api.post<{ sent: number; failed: number; skipped: number; results: any[] }>(`/booking-flow/retreat/${retreatId}/templates/${templateId}/send-email`, {});
  },
  deleteItem: (id: string) => {
    cacheService.clearPattern('booking-flow:');
    return api.delete(`/booking-flow/items/${id}`);
  },
};

// PPVC-687: ask a client for a missing EKG/liver panel/medications form
// directly from the Medical Grid.
export const documentRequestsApi = {
  requestMissingDocument: (bookingId: string, documentType: 'ekg' | 'liver' | 'medications') => {
    cacheService.clearPattern('booking-flow:items:');
    return api.post<{ emailSent: boolean; documentRequestedAt: string; message: string }>('/document-requests/missing-document', { bookingId, documentType });
  },
};

export const bookingDocumentsApi = {
  // Library placement is shared configuration; a page refresh must read current settings.
  getTypes: (includeInactive = false) => api.get<BookingDocumentType[]>(`/booking-documents/types${includeInactive ? '?includeInactive=true' : ''}`),
  seedTypes: () => {
    cacheService.clearPattern('booking-documents:');
    return api.post<{ created: number; updated: number; types: BookingDocumentType[] }>('/booking-documents/types/seed', {});
  },
  createType: (data: Omit<BookingDocumentType, '_id' | 'createdAt' | 'updatedAt'>) => {
    cacheService.clearPattern('booking-documents:');
    return api.post<BookingDocumentType>('/booking-documents/types', data);
  },
  updateType: (id: string, data: Partial<BookingDocumentType>) => {
    cacheService.clearPattern('booking-documents:');
    return api.patch<BookingDocumentType>(`/booking-documents/types/${id}`, data);
  },
  deleteType: (id: string) => {
    cacheService.clearPattern('booking-documents:');
    return api.delete(`/booking-documents/types/${id}`);
  },
  getAll: (params: { bookingId?: string; clientId?: string; retreatId?: string; documentType?: string; compact?: boolean } = {}, options?: ReadOptions) => {
    const query = new URLSearchParams();
    if (params.bookingId) query.set('bookingId', params.bookingId);
    if (params.clientId) query.set('clientId', params.clientId);
    if (params.retreatId) query.set('retreatId', params.retreatId);
    if (params.documentType) query.set('documentType', params.documentType);
    if (params.compact) query.set('compact', 'true');
    const key = `booking-documents:${query.toString()}`;
    return readGet<BookingDocument[]>(key, `/booking-documents?${query.toString()}`, options);
  },
  create: (data: Partial<BookingDocument> & { bookingId: string; documentType: string }) => {
    invalidateBookingDocumentDependents();
    return api.post<BookingDocument>('/booking-documents', data).finally(invalidateBookingDocumentDependents);
  },
  update: (id: string, data: Partial<BookingDocument> & { bookingId?: string; documentType?: string }) => {
    invalidateBookingDocumentDependents();
    return api.patch<BookingDocument>(`/booking-documents/${id}`, data).finally(invalidateBookingDocumentDependents);
  },
  uploadFiles: (id: string, files: File[]) => {
    invalidateBookingDocumentDependents();
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));
    return api.post(`/booking-documents/${id}/upload-files`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).finally(invalidateBookingDocumentDependents);
  },
  getFileViewUrl: (id: string, storedPath: string) => `${api.defaults.baseURL}/booking-documents/${id}/files/view?storedPath=${encodeURIComponent(storedPath)}`,
  getFile: (id: string, storedPath: string) => api.get(
    `/booking-documents/${id}/files/view?storedPath=${encodeURIComponent(storedPath)}`,
    { responseType: 'blob' },
  ),
  getContent: (id: string) => api.get<BookingDocumentContent | null>(`/booking-documents/${id}/content`),
  generateEnglishTranslation: (id: string, force = false) => {
    invalidateBookingDocumentDependents();
    return api.post<BookingDocument>(`/booking-documents/${id}/english-translation`, { force }).finally(invalidateBookingDocumentDependents);
  },
  delete: (id: string, reason = 'Upload rollback') => {
    invalidateBookingDocumentDependents();
    return api.delete(`/booking-documents/${id}`, { data: { reason } }).finally(invalidateBookingDocumentDependents);
  },
};

export const notesApi = {
  getAll: (params?: any) => api.get('/notes', { params }),
  getOne: (id: string) => api.get(`/notes/${id}`),
  getByClient: (clientId: string) => api.get(`/notes/client/${clientId}`),
  getByRetreat: (retreatId: string) => api.get(`/notes/retreat/${retreatId}`),
  getStatistics: () => cachedGet<any>('notes:stats', () => api.get<any>('/notes/statistics'), 60000),
  create: (data: any) => {
    cacheService.clearPattern('notes:');
    return api.post('/notes', data);
  },
  update: (id: string, data: any) => {
    cacheService.clearPattern('notes:');
    return api.patch(`/notes/${id}`, data);
  },
  archive: (id: string) => {
    cacheService.clearPattern('notes:');
    return api.patch(`/notes/${id}/archive`);
  },
  unarchive: (id: string) => {
    cacheService.clearPattern('notes:');
    return api.patch(`/notes/${id}/unarchive`);
  },
  delete: (id: string) => {
    cacheService.clearPattern('notes:');
    return api.delete(`/notes/${id}`);
  },
};

// Waiting List API
export const waitingListApi = {
  // Get waiting list matrix (all retreats with their waiting lists)
  getMatrix: () => cachedGet<any>('waiting-list:matrix', () => api.get<any>('/waiting-list/matrix'), 30000),

  // Get waiting list by retreat
  getByRetreat: (retreatId: string) =>
    cachedGet<any>(`waiting-list:retreat:${retreatId}`, () => api.get<any>(`/waiting-list/retreat/${retreatId}`), 30000),

  // Get client's waiting lists
  getClientWaitingLists: (clientId: string) =>
    cachedGet<any>(`waiting-list:client:${clientId}`, () => api.get<any>(`/waiting-list/client/${clientId}`), 30000),

  // Add client to waiting list
  addToWaitingList: (data: any) => {
    cacheService.clearPattern('waiting-list:');
    return api.post('/waiting-list', data);
  },

  // Update waiting list entry
  updateEntry: (id: string, data: any) => {
    cacheService.clearPattern('waiting-list:');
    return api.put(`/waiting-list/${id}`, data);
  },

  // Update positions
  updatePositions: (retreatId: string, data: any) => {
    cacheService.clearPattern('waiting-list:');
    return api.put(`/waiting-list/positions/${retreatId}`, data);
  },

  // Remove from waiting list
  removeFromWaitingList: (id: string) => {
    cacheService.clearPattern('waiting-list:');
    return api.delete(`/waiting-list/${id}`);
  },

  // Convert to booking
  convertToBooking: (id: string) => {
    cacheService.clearPattern('waiting-list:');
    return api.post(`/waiting-list/${id}/convert-to-booking`);
  },

  // Notify next in line
  notifyNextInLine: (retreatId: string) => {
    cacheService.clearPattern('waiting-list:');
    return api.post(`/waiting-list/notify/${retreatId}`);
  },
};

// Screening API
export const screeningApi = {
  // Create screening
  create: (data: any) => {
    cacheService.clearPattern('clients:');
    return api.put(`/clients/${data.clientId}/screening`, data);
  },

  // Get all screenings
  getAll: () => api.get('/screening'),

  // Get screening by ID
  getOne: (id: string) => api.get(`/screening/${id}`),

  // Get screenings by client
  getByClient: (clientId: string) => api.get(`/screening/client/${clientId}`),

  // Update screening
  update: (id: string, data: any) => {
    cacheService.clearPattern('clients:');
    return api.put(`/clients/${id}/screening`, data);
  },

  // Delete screening
  delete: (id: string) => api.delete(`/screening/${id}`),

  // Upload handwriting image
  uploadHandwriting: async (id: string, formData: FormData) => {
    formData.set('documentKind', 'other');
    formData.set('foreignKey', id);
    formData.set('description', 'Screening handwriting upload');

    const response = await fileUploadsApi.upload(formData);
    const storedFileName = response.data.storedFileName;
    return {
      ...response,
      data: {
        ...response.data,
        imageUrl: storedFileName ? `${API_BASE_URL}/uploads/medical-tracking/${storedFileName}` : '',
      },
    };
  },
};

export type AssistantFinding = {
  severity: 'high' | 'medium' | 'low';
  title: string;
  detail: string;
  link?: string;
};

export type AssistantAction = {
  label: string;
  reason: string;
  link?: string;
  priority: 'high' | 'medium' | 'low';
};

export type BookingReadinessAssistantResult = {
  generatedAt: string;
  generatedBy: 'rules' | 'openai';
  model?: string;
  aiUnavailableReason?: string;
  booking: {
    id: string;
    bookingNumber?: number;
    status?: string;
    totalAmount?: number;
    currency?: string;
    paidAmount?: number;
    balanceDue?: number;
    link?: string;
  };
  client: {
    id?: string;
    displayId?: number;
    name?: string;
    email?: string;
    phone?: string;
    link?: string;
  };
  retreat: {
    id?: string;
    name?: string;
    code?: string;
    startDate?: string;
    endDate?: string;
    location?: string;
    daysUntilRetreat?: number | null;
    link?: string;
  };
  metrics: Record<string, number | string | null | undefined>;
  findings: AssistantFinding[];
  suggestedActions: AssistantAction[];
  summary: string;
  aiSummary?: string;
};

export type RetreatReadinessClientRow = {
  bookingId: string;
  bookingNumber?: number;
  bookingStatus?: string;
  bookingLink: string;
  clientId?: string;
  clientDisplayId?: number;
  clientName: string;
  clientEmail?: string;
  clientLink?: string;
  ekgReceived: boolean;
  liverReceived: boolean;
  medicalReviewSent: boolean;
  medicalApproved: boolean;
  pendingMedicalReviews: number;
  openBlockingSteps: number;
  overdueSteps: number;
  missingSteps: string[];
  balanceDue: number;
  bookingCurrency: string;
  isBehindOnEverything: boolean;
  nextAction: string;
  severity: 'high' | 'medium' | 'low';
};

export type AssistantTask = {
  severity: 'high' | 'medium' | 'low';
  category: 'medical' | 'documents' | 'payment' | 'review';
  clientName: string;
  clientLink?: string;
  bookingLink: string;
  reviewLink?: string;
  message: string;
};

export type RetreatReadinessAssistantResult = {
  generatedAt: string;
  generatedBy: 'rules' | 'openai';
  model?: string;
  aiUnavailableReason?: string;
  retreat: {
    id: string;
    name?: string;
    code?: string;
    startDate?: string;
    endDate?: string;
    location?: string;
    daysUntilRetreat?: number | null;
    link?: string;
  };
  metrics: Record<string, number | string | null | undefined>;
  findings: AssistantFinding[];
  suggestedActions: AssistantAction[];
  clients: RetreatReadinessClientRow[];
  tasks: AssistantTask[];
  summary: string;
  aiSummary?: string;
};

export type TodayTask = AssistantTask & { retreatId: string; retreatName?: string; retreatLink?: string };

export type TasksForTodayResult = {
  generatedAt: string;
  retreats: Array<{ id: string; name?: string; daysUntilRetreat: number | null; link?: string; highRiskClients: number; totalBookings: number }>;
  tasks: TodayTask[];
};

export type AssistantChatResponse = {
  answer: string;
  generatedBy: 'rules' | 'openai';
  model?: string;
  aiUnavailableReason?: string;
  analysis?: BookingReadinessAssistantResult | RetreatReadinessAssistantResult;
};

export const assistantApi = {
  analyzeBookingReadiness: (bookingId: string) =>
    api.get<BookingReadinessAssistantResult>(`/assistant/booking-readiness/${bookingId}`),
  analyzeRetreatReadiness: (retreatId: string) =>
    api.get<RetreatReadinessAssistantResult>(`/assistant/retreat-readiness/${retreatId}`),
  getTasksForToday: () => api.get<TasksForTodayResult>('/assistant/tasks-for-today'),
  chat: (data: { scope: 'retreat' | 'booking'; retreatId?: string; bookingId?: string; message: string }) =>
    api.post<AssistantChatResponse>('/assistant/chat', data),
};

export type FoodMatrixColumn = {
  clientId: string;
  bookingId?: string;
  selectionVersion?: number;
  previousForm?: { id: string; displayId?: number; submittedAt?: string; retreatLabel?: string; selected: boolean };
  usingPreviousForm?: boolean;
  previousFormUnavailable?: boolean;
  label: string;
  submitted: boolean;
  language?: string;
  answers: Record<string, any>;
};

export type FoodMatrixData = {
  questions: Array<{ key: string; label: string }>;
  columns: FoodMatrixColumn[];
  retreatLabel?: string;
  cook?: { name: string; email: string; language: 'en' | 'pl' | 'cs' } | null;
  translationWarning?: string;
};

export const foodMatrixApi = {
  setPreviousForm: (retreatId: string, bookingId: string, formId: string | null, expectedVersion: number) =>
    api.post<FoodMatrixData>(`/retreats/${retreatId}/food-matrix/bookings/${bookingId}/previous-form`, { formId, expectedVersion }),
  get: (retreatId: string) => api.get<FoodMatrixData>(`/retreats/${retreatId}/food-matrix`),
  getPdf: (retreatId: string, language?: string) =>
    api.get(`/retreats/${retreatId}/food-matrix/pdf`, { params: language ? { language } : {}, responseType: 'blob' }),
  emailCook: (retreatId: string) =>
    api.post<{ sent: boolean; to: string; cookName: string; language: string }>(`/retreats/${retreatId}/food-matrix/email-cook`),
};

export type RevolutPaymentLink = {
  _id: string; name: string; checkoutUrl: string; externalId: string; amount: number; currency: string;
  paymentLimit: number | null; observedPaymentCount: number; paymentCountOverride: number | null;
  effectivePaymentCount: number; remainingPayments: number | null; overrideActive: boolean;
  status: string; notes?: string; countSource: string; lastCountedAt?: string;
};

export const revolutPaymentLinksApi = {
  list: () => api.get<RevolutPaymentLink[]>('/revolut-payment-links'),
  create: (data: any) => api.post<RevolutPaymentLink>('/revolut-payment-links', data),
  update: (id: string, data: any) => api.patch<RevolutPaymentLink>(`/revolut-payment-links/${id}`, data),
};

export const drugScreeningsApi = {
  list: (retreatId: string) => api.get('/drug-screenings', { params: { retreatId } }),
  save: (retreatId: string, bookingId: string, data: { clientId: string; administeredAt: string; testedFor: string[]; result: string; notes?: string }, image?: File) => {
    const form = new FormData();
    form.append('clientId', data.clientId); form.append('administeredAt', data.administeredAt); form.append('testedFor', JSON.stringify(data.testedFor)); form.append('result', data.result); form.append('notes', data.notes || '');
    if (image) form.append('image', image);
    return api.put(`/drug-screenings/retreat/${retreatId}/booking/${bookingId}`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
  },
};

export type IntegrationCheckpointSummary = { checkpointNumber: number; targetDate: string; reachedCount: number; totalCount: number };

export type IntegrationRetreatSummary = {
  id: string;
  name?: string;
  startDate?: string;
  endDate?: string;
  totalClients: number;
  checkpoints: IntegrationCheckpointSummary[];
};

export type IntegrationTile = {
  responseId: string;
  clientId: string;
  clientName: string;
  clientLink?: string;
  bookingId?: string;
  callType: 'group' | 'individual';
  scheduledAt?: string;
  status: 'not_reached' | 'reached' | 'no_show' | 'rescheduled';
  reachedAt?: string;
  answers: Record<string, string>;
  notes?: string;
};

export type IntegrationCheckpointDetail = {
  retreat: { id: string; name?: string };
  checkpoint: { id?: string; checkpointNumber: number; targetDate: string; notes?: string };
  questions: Array<{ key: string; label: string }>;
  tiles: IntegrationTile[];
};

export const integrationApi = {
  listRetreats: () => api.get<IntegrationRetreatSummary[]>('/integration/retreats'),
  getCheckpointDetail: (retreatId: string, checkpointNumber: number) =>
    api.get<IntegrationCheckpointDetail>(`/integration/retreats/${retreatId}/checkpoints/${checkpointNumber}`),
  updateCheckpoint: (retreatId: string, checkpointNumber: number, data: { targetDate?: string; notes?: string }) =>
    api.patch(`/integration/retreats/${retreatId}/checkpoints/${checkpointNumber}`, data),
  updateResponse: (responseId: string, data: { callType?: 'group' | 'individual'; status?: string; scheduledAt?: string; answers?: Record<string, string>; notes?: string }) =>
    api.patch<IntegrationTile>(`/integration/responses/${responseId}`, data),
};

export const announcementsApi = {
  automation: (action:string) => api.patch('/announcements/automation',{action}),
  changeMode: (id:string,mode:string) => api.patch(`/announcements/retreats/${id}/settings`,{mode}),
  sendTest: (id: string, bookingId: string) => api.post(`/announcements/rules/${id}/test`, { bookingId }),
  setRuleActive: (retreatId: string | undefined, ruleId: string, active: boolean) => api.patch(retreatId ? `/announcements/retreats/${retreatId}/rules/${ruleId}/active` : `/announcements/library/${ruleId}/active`, { active }),
  get: (retreatId?: string) => api.get(retreatId ? `/announcements/retreats/${retreatId}` : '/announcements/library'),
  save: (retreatId: string | undefined, ruleId: string | undefined, body: any) => {
    const path = retreatId ? `/announcements/retreats/${retreatId}/rules` : '/announcements/library';
    return ruleId ? api.patch(`${path}/${ruleId}`, body) : api.post(path, body);
  },
  prepare: (retreatId: string, ruleIds: string[]) => api.post(`/announcements/retreats/${retreatId}/prepare`, { ruleIds }),
  applyDefaults: (retreatId: string) => api.post(`/announcements/retreats/${retreatId}/defaults`),
  restoreDefaults: (retreatId: string) => api.post(`/announcements/retreats/${retreatId}/restore-defaults`),
  generate: (retreatId: string) => api.post(`/announcements/retreats/${retreatId}/generate`),
  setEnabled: (retreatId: string, enabled: boolean) => api.patch(`/announcements/retreats/${retreatId}/settings`, { enabled }),
  preview: (id: string, bookingId: string) => api.post(`/announcements/rules/${id}/preview`, { bookingId }),
  updateDelivery: (id: string, action: string) => api.patch(`/announcements/deliveries/${id}`, { action }),
};

export const emailSafetyApi = {
  get: () => api.get<{ enabled: boolean; recipient: string }>('/communications/email-safety'),
  save: (data: { enabled: boolean; recipient: string }) => api.patch<{ enabled: boolean; recipient: string }>('/communications/email-safety', data),
};

export interface ReviewSourceRule {
  enabled: boolean;
  source: 'ir' | 'website';
  artifactType: string;
  advisorUserId: string;
  packetMode: 'match' | 'fixed';
  packetId: string;
  notifyAdvisor: boolean;
  notifyAdmin: boolean;
  adminEmails: string[];
}
export interface ArtifactTypeConfig { key: string; label: string; requestType: string }
export interface ReviewAutomationSettings { artifactTypes: ArtifactTypeConfig[]; rules: ReviewSourceRule[] }
export const medicalReviewAutomationApi = {
  get: () => api.get<ReviewAutomationSettings>('/medical-review-automation'),
  save: (settings: ReviewAutomationSettings) => api.patch<ReviewAutomationSettings>('/medical-review-automation', settings),
};

export const morningDigestApi = {
  get: () => api.get('/morning-digest/settings'),
  save: (settings: any) => api.put('/morning-digest/settings', settings),
  preview: () => api.get('/morning-digest/preview'),
};

export const missingItemsReminderApi = {
  get: () => api.get('/missing-items-reminder/settings'),
  save: (settings: any) => api.put('/missing-items-reminder/settings', settings),
  preview: () => api.get('/missing-items-reminder/preview'),
};

export const invoiceDraftsApi = {
 list:()=>api.get<any[]>('/service-invoice-drafts'),
 get:(id:string)=>api.get<any>(`/service-invoice-drafts/${id}`),
 save:(id:string,body:any)=>api.put<any>(`/service-invoice-drafts/${id}`,body),
 discard:(id:string,body:any)=>api.post(`/service-invoice-drafts/${id}/discard`,body),
 issue:(id:string,body:any)=>{cacheService.clearPattern('payment-requests:');return api.post<any>(`/service-invoice-drafts/${id}/issue`,body);},
};

export const serviceRequestsApi = {
 previewInvoice: (id:string,data:any) => api.post(`/service-payment-requests/${id}/invoice-preview`,data,{responseType:"blob"}),
 issueInvoice: (id:string, data:any) => api.post(`/service-payment-requests/${id}/invoice`,data),
 invoicePdf: (id:string) => api.get(`/service-payment-requests/${id}/invoice.pdf`,{responseType:"blob"}),
 settings: () => api.get('/service-payment-requests/settings'),
 saveSettings: (data: any) => api.put('/service-payment-requests/settings',data),
 create: (data: any) => {cacheService.clearPattern('payment-requests:');return api.post('/service-payment-requests',data);},
 get: (id: string) => api.get(`/service-payment-requests/${id}`),
 action: (id: string, action: string) => {cacheService.clearPattern('payment-requests:');return api.post(`/service-payment-requests/${id}/${action}`,{});},
};

export const clientSupportApi = {
  settings: () => api.get('/tasks/support/settings'),
  saveSettings: (data: any) => api.patch('/tasks/support/settings', data),
  list: (params: any) => api.get('/tasks/support/requests', { params }),
  detail: (id: string) => api.get('/tasks/support/requests/' + encodeURIComponent(id)),
  update: (id: string, data: any) => api.patch('/tasks/support/requests/' + id, data),
  message: (id: string, data: any) => api.post('/tasks/support/requests/' + id + '/messages', data),
  retry: (id: string) => api.post('/tasks/support/requests/' + id + '/retry-notifications'),
  create: (data: any) => api.post('/tasks/support/requests', data),
};
