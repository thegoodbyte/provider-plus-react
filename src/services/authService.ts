import { isFinanceWorkspace } from '../finance/financeScope';
import { API_BASE_URL } from '../config/api.config';
import { cacheService } from './cacheService';
import { APP_MODE_STORAGE_KEY } from '../utils/appModeStorage';

const ORIGINAL_APP_MODE_KEY = 'originalAppMode';

interface LoginResponse {
  access_token: string;
  user: {
    id?: string;
    email: string;
    role: string;
    firstName?: string;
    lastName?: string;
    navPreference?: 'full' | 'simple';
    originalRole?: string;
    impersonatedBy?: string;
    impersonatedByEmail?: string;
    impersonatedUserId?: string;
    impersonatedUserName?: string;
    impersonationType?: string;
    readOnly?: boolean;
    accessType?: string;
    medicalReviewRequestId?: string;
    accessLinkId?: string;
  };
}

export const authService = {
  async login(email: string, password: string): Promise<LoginResponse> {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        // Check if it's an authentication error (401) or other server error
        if (response.status === 401) {
          throw new Error('Invalid credentials');
        } else if (response.status >= 500) {
          throw new Error('Sign-in service is temporarily unavailable.');
        } else {
          throw new Error(`Error: ${response.statusText}`);
        }
      }

      const data = await response.json();

      cacheService.clear();
      // Store token in localStorage
      localStorage.setItem('token', data.access_token);
      localStorage.setItem('user', JSON.stringify(data.user));

      return data;
    } catch (error: any) {
      // Check if it's a network/connection error
      if (error instanceof TypeError && error.message === 'Failed to fetch') {
        throw new Error('CONNECTION_ERROR');
      }
      // Re-throw the error if it's already our custom error
      if (error.message === 'Invalid credentials' ||
          error.message === 'CONNECTION_ERROR' ||
          error.message === 'Sign-in service is temporarily unavailable.' ||
          error.message.startsWith('Server error') ||
          error.message.startsWith('Error:')) {
        throw error;
      }
      // Default to connection error for any other unexpected errors
      throw new Error('CONNECTION_ERROR');
    }
  },

  logout() {
    for(const key of Object.keys(sessionStorage))if(key.startsWith('integration-live:'))sessionStorage.removeItem(key);
    cacheService.clear();
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('originalToken');
    localStorage.removeItem('originalUser');
    localStorage.removeItem(ORIGINAL_APP_MODE_KEY);
  },

  async startMedicalStaffPreview(): Promise<LoginResponse> {
    const token = this.getToken();
    const user = this.getUser();
    if (!token || !user) {
      throw new Error('Not authenticated');
    }

    if (!localStorage.getItem('originalToken')) {
      localStorage.setItem('originalToken', token);
      localStorage.setItem('originalUser', JSON.stringify(user));
    }

    const response = await fetch(`${API_BASE_URL}/auth/impersonate/medical-staff`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error('Unable to start medical staff preview');
    }

    const data = await response.json();
    cacheService.clear();
    localStorage.setItem('token', data.access_token);
    localStorage.setItem('user', JSON.stringify(data.user));
    return data;
  },

  async startUserImpersonation(userId: string): Promise<LoginResponse> {
    const token = this.getToken();
    const user = this.getUser();
    if (!token || !user) {
      throw new Error('Not authenticated');
    }

    if (user.impersonatedBy || user.originalRole || user.impersonationType || user.readOnly || user.accessType) {
      throw new Error('Return to your own account before starting another login-as session');
    }

    const response = await fetch(`${API_BASE_URL}/auth/impersonate/users/${encodeURIComponent(userId)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.message || 'Unable to impersonate user');
    }

    const data = await response.json();
    // Preserve the original session only after a successful exchange. A failed
    // request must not leave a stale return target or alter the current menu.
    localStorage.setItem('originalToken', token);
    localStorage.setItem('originalUser', JSON.stringify(user));
    localStorage.setItem(ORIGINAL_APP_MODE_KEY, JSON.stringify(localStorage.getItem(APP_MODE_STORAGE_KEY)));
    localStorage.removeItem(APP_MODE_STORAGE_KEY);
    cacheService.clear();
    localStorage.setItem('token', data.access_token);
    localStorage.setItem('user', JSON.stringify(data.user));
    return data;
  },

  stopImpersonation() {
    const originalToken = localStorage.getItem('originalToken');
    const originalUser = localStorage.getItem('originalUser');
    if (!originalToken || !originalUser) return null;

    cacheService.clear();
    localStorage.setItem('token', originalToken);
    localStorage.setItem('user', originalUser);
    const mode = localStorage.getItem(ORIGINAL_APP_MODE_KEY);
    if (mode !== null) {
      const restored = JSON.parse(mode);
      if (typeof restored === 'string') localStorage.setItem(APP_MODE_STORAGE_KEY, restored);
      else localStorage.removeItem(APP_MODE_STORAGE_KEY);
      localStorage.removeItem(ORIGINAL_APP_MODE_KEY);
    }
    localStorage.removeItem('originalToken');
    localStorage.removeItem('originalUser');
    return JSON.parse(originalUser);
  },

  storeSession(data: LoginResponse) {
    // The only real callers of this method are the magic-link/group-link
    // quick-access exchange pages (medical advisors have no password to log
    // in with). Clearing everything first guarantees a clean slate on every
    // link open -- a stale token/appMode left over from a previously opened
    // packet or request can never leak into this new session.
    localStorage.clear();
    cacheService.clear();
    localStorage.setItem('token', data.access_token);
    localStorage.setItem('user', JSON.stringify(data.user));
  },

  getToken(): string | null {
    return localStorage.getItem('token');
  },

  getUser() {
    const userStr = localStorage.getItem('user');
    return userStr ? JSON.parse(userStr) : null;
  },

  isAuthenticated(): boolean {
    return !!this.getToken();
  }
};

export const authFetch = async (url: string, options: RequestInit = {}): Promise<Response> => {
  const token = authService.getToken();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(isFinanceWorkspace() ? {'X-Work-Mode':'payments'} : {}),
    ...(options.headers ? (options.headers as Record<string, string>) : {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return fetch(url, {
    ...options,
    headers,
  });
};
