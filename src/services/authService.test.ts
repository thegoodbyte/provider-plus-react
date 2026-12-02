import { authFetch, authService } from './authService';
import { cacheService } from './cacheService';
import { APP_MODE_STORAGE_KEY } from '../utils/appModeStorage';

jest.mock('./cacheService', () => ({ cacheService: { clear: jest.fn() } }));
const fetchMock = jest.fn();
const response = (ok: boolean, status = 200, data: any = {}, statusText = '') => ({ ok, status, statusText, json: jest.fn().mockResolvedValue(data) });
const session = { access_token: 'new-token', user: { id: 'u1', email: 'ada@example.com', role: 'admin' } };

describe('authService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    (global as any).fetch = fetchMock;
  });

  it('logs in, clears cached API data, and stores the session', async () => {
    fetchMock.mockResolvedValue(response(true, 200, session));
    await expect(authService.login('ada@example.com', 'secret')).resolves.toEqual(session);
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/auth/login'), expect.objectContaining({ method: 'POST', body: JSON.stringify({ email: 'ada@example.com', password: 'secret' }) }));
    expect(cacheService.clear).toHaveBeenCalled();
    expect(authService.getToken()).toBe('new-token');
    expect(authService.getUser()).toEqual(session.user);
    expect(authService.isAuthenticated()).toBe(true);
  });

  it('storeSession wipes any prior localStorage state before writing the new session (medical-advisor quick-access links must never see a stale token)', () => {
    localStorage.setItem('token', 'stale-token-from-a-different-packet');
    localStorage.setItem('user', JSON.stringify({ email: 'stale@example.com', role: 'medical_advisor' }));
    localStorage.setItem('appMode', JSON.stringify({ mode: 'retreat', retreatId: 'stale-retreat' }));
    localStorage.setItem('unrelatedKey', 'should also be gone');

    authService.storeSession(session);

    expect(authService.getToken()).toBe('new-token');
    expect(authService.getUser()).toEqual(session.user);
    expect(localStorage.getItem('appMode')).toBeNull();
    expect(localStorage.getItem('unrelatedKey')).toBeNull();
  });

  it.each([
    [401, '', 'Invalid credentials'],
    [503, '', 'Sign-in service is temporarily unavailable.'],
    [400, 'Bad Request', 'Error: Bad Request'],
  ])('maps HTTP %s login errors', async (status, statusText, message) => {
    fetchMock.mockResolvedValue(response(false, status as number, {}, statusText as string));
    await expect(authService.login('x', 'y')).rejects.toThrow(message as string);
  });

  it('maps fetch and unexpected failures to a connection error', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(authService.login('x', 'y')).rejects.toThrow('CONNECTION_ERROR');
    fetchMock.mockRejectedValueOnce(new Error('unexpected'));
    await expect(authService.login('x', 'y')).rejects.toThrow('CONNECTION_ERROR');
  });

  it('starts medical staff preview while preserving the original session once', async () => {
    authService.storeSession({ access_token: 'original', user: { email: 'admin@example.com', role: 'admin' } });
    fetchMock.mockResolvedValue(response(true, 200, session));
    await expect(authService.startMedicalStaffPreview()).resolves.toEqual(session);
    expect(localStorage.getItem('originalToken')).toBe('original');
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/auth/impersonate/medical-staff'), expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer original' }) }));
    fetchMock.mockResolvedValue(response(true, 200, session));
    await authService.startMedicalStaffPreview();
    expect(localStorage.getItem('originalToken')).toBe('original');
  });

  it('rejects unauthenticated and failed medical previews', async () => {
    await expect(authService.startMedicalStaffPreview()).rejects.toThrow('Not authenticated');
    authService.storeSession({ access_token: 'token', user: { email: 'a@b.c', role: 'admin' } });
    fetchMock.mockResolvedValue(response(false));
    await expect(authService.startMedicalStaffPreview()).rejects.toThrow('Unable to start medical staff preview');
  });

  it('starts user impersonation and uses a server-provided failure message', async () => {
    authService.storeSession({ access_token: 'original', user: { email: 'a@b.c', role: 'admin' } });
    fetchMock.mockResolvedValueOnce(response(true, 200, session));
    await authService.startUserImpersonation('user/with space');
    expect(fetchMock.mock.calls[0][0]).toContain('user%2Fwith%20space');
    fetchMock.mockResolvedValueOnce(response(false, 403, { message: 'Role forbidden' }));
    await expect(authService.startUserImpersonation('u2')).rejects.toThrow('Role forbidden');
    const broken = response(false, 403, {}); broken.json.mockRejectedValueOnce(new Error('invalid json'));
    fetchMock.mockResolvedValueOnce(broken);
    await expect(authService.startUserImpersonation('u3')).rejects.toThrow('Unable to impersonate user');
  });

  it('requires a session before user impersonation', async () => {
    await expect(authService.startUserImpersonation('u1')).rejects.toThrow('Not authenticated');
  });

  it('switches admin menus without leaking app mode and restores the original session after reload', async () => {
    const owner={id:'owner',email:'owner@example.invalid',role:'admin',navPreference:'full' as const};
    authService.storeSession({access_token:'owner-token',user:owner});
    const mode=JSON.stringify({mode:'retreat',retreatId:'r1'});
    localStorage.setItem(APP_MODE_STORAGE_KEY,mode);
    const target={...session,user:{...session.user,id:'partner',navPreference:'simple',impersonatedBy:'owner',impersonationType:'user_impersonation'}};
    fetchMock.mockResolvedValue(response(true,201,target));
    await authService.startUserImpersonation('partner');
    expect(authService.getUser().navPreference).toBe('simple');expect(localStorage.getItem(APP_MODE_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem('originalToken')).toBe('owner-token');
    await expect(authService.startUserImpersonation('other')).rejects.toThrow('Return to your own account');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    localStorage.setItem(APP_MODE_STORAGE_KEY,JSON.stringify({mode:'shopping'}));
    expect(authService.stopImpersonation()).toEqual(owner);
    expect(authService.getToken()).toBe('owner-token');expect(localStorage.getItem(APP_MODE_STORAGE_KEY)).toBe(mode);
    expect(localStorage.getItem('originalAppMode')).toBeNull();
  });

  it('keeps current session and menu untouched when login-as fails', async () => {
    authService.storeSession({access_token:'owner-token',user:session.user});
    localStorage.setItem(APP_MODE_STORAGE_KEY,'{"mode":"shopping"}');
    const before={...localStorage};fetchMock.mockResolvedValue(response(false,403,{message:'Denied'}));
    await expect(authService.startUserImpersonation('partner')).rejects.toThrow('Denied');
    expect({...localStorage}).toEqual(before);
  });

  it('stops impersonation and restores the original user', () => {
    expect(authService.stopImpersonation()).toBeNull();
    localStorage.setItem('originalToken', 'original');
    localStorage.setItem('originalUser', JSON.stringify({ email: 'owner@example.com', role: 'admin' }));
    expect(authService.stopImpersonation()).toEqual({ email: 'owner@example.com', role: 'admin' });
    expect(authService.getToken()).toBe('original');
    expect(localStorage.getItem('originalToken')).toBeNull();
  });

  it('logs out every active and original session value', () => {
    ['token', 'user', 'originalToken', 'originalUser'].forEach((key) => localStorage.setItem(key, 'value'));
    authService.logout();
    expect(cacheService.clear).toHaveBeenCalled();
    expect(authService.getToken()).toBeNull();
    expect(authService.getUser()).toBeNull();
    expect(authService.isAuthenticated()).toBe(false);
    expect(localStorage.getItem('originalToken')).toBeNull();
  });

  it('adds authentication headers without overwriting caller headers', async () => {
    localStorage.setItem('token', 'abc');
    fetchMock.mockResolvedValue(response(true));
    await authFetch('/resource', { method: 'PATCH', headers: { 'X-Trace': 'one' } });
    expect(fetchMock).toHaveBeenCalledWith('/resource', { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-Trace': 'one', Authorization: 'Bearer abc' } });
    localStorage.removeItem('token');
    await authFetch('/public');
    expect(fetchMock).toHaveBeenLastCalledWith('/public', { headers: { 'Content-Type': 'application/json' } });
  });
});
