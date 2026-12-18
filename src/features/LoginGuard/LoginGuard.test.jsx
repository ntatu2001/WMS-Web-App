import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import LoginGuard, { BOOTSTRAP_REFRESH_TIMEOUT_MS } from './LoginGuard';
import { createTestStore } from '../../test/test-utils';

// LoginGuard import authApi trực tiếp (không qua axiosClient) nên mock cả module này.
vi.mock('../../api/authApi', () => ({
  default: { refresh: vi.fn() },
  decodeRoles: vi.fn(),
  decodeEmployeeId: vi.fn(),
}));

import authApi, { decodeRoles, decodeEmployeeId } from '../../api/authApi';

beforeEach(() => {
  authApi.refresh.mockReset();
  decodeRoles.mockReset();
  decodeEmployeeId.mockReset();
});

function renderGuardedRoute(preloadedState) {
  const store = createTestStore(preloadedState);
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route element={<LoginGuard />}>
            <Route path="/dashboard" element={<div>Nội dung được bảo vệ</div>} />
          </Route>
          <Route path="/login" element={<div>Trang đăng nhập</div>} />
        </Routes>
      </MemoryRouter>
    </Provider>
  );
  return store;
}

describe('LoginGuard', () => {
  it('đã đăng nhập -> render Outlet ngay, không gọi authApi.refresh', () => {
    renderGuardedRoute({
      auth: { isLogin: true, accessToken: 'token', refreshToken: 'refresh', isBootstrapping: false, roles: ['Admin'] },
    });

    expect(screen.getByText('Nội dung được bảo vệ')).toBeInTheDocument();
    expect(authApi.refresh).not.toHaveBeenCalled();
  });

  it('chưa đăng nhập và không có refreshToken -> chuyển hướng /login', () => {
    renderGuardedRoute({
      auth: { isLogin: false, accessToken: null, refreshToken: null, isBootstrapping: false, roles: [] },
    });

    expect(screen.getByText('Trang đăng nhập')).toBeInTheDocument();
    expect(authApi.refresh).not.toHaveBeenCalled();
  });

  it('đang bootstrapping (F5 với refreshToken cũ) -> không render gì, gọi refresh, thành công thì vào được trang', async () => {
    authApi.refresh.mockResolvedValue({ accessToken: 'new-access', refreshToken: 'new-refresh' });
    decodeRoles.mockReturnValue(['Admin']);
    decodeEmployeeId.mockReturnValue('EMP001');

    const store = renderGuardedRoute({
      auth: { isLogin: false, accessToken: null, refreshToken: 'old-refresh', isBootstrapping: true, roles: [] },
    });

    // Trong lúc đang refresh: chưa thấy nội dung bảo vệ, cũng chưa bị đá về /login.
    expect(screen.queryByText('Nội dung được bảo vệ')).not.toBeInTheDocument();
    expect(screen.queryByText('Trang đăng nhập')).not.toBeInTheDocument();

    await waitFor(() => expect(authApi.refresh).toHaveBeenCalledWith('old-refresh', expect.objectContaining({ signal: expect.anything() })));
    await waitFor(() => expect(screen.getByText('Nội dung được bảo vệ')).toBeInTheDocument());

    expect(store.getState().auth).toMatchObject({
      isLogin: true,
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
      roles: ['Admin'],
      employeeId: 'EMP001',
      isBootstrapping: false,
    });
  });

  it('đang bootstrapping nhưng refresh thất bại -> dispatch bootstrapFailed rồi chuyển hướng /login', async () => {
    authApi.refresh.mockRejectedValue(new Error('refresh token expired'));

    renderGuardedRoute({
      auth: { isLogin: false, accessToken: null, refreshToken: 'old-refresh', isBootstrapping: true, roles: [] },
    });

    await waitFor(() => expect(screen.getByText('Trang đăng nhập')).toBeInTheDocument());
  });

  describe('backend phản hồi quá chậm (cold start)', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    const advance = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));

    // refresh không bao giờ trả lời, chỉ kết thúc khi bị huỷ qua AbortSignal (giống axios).
    const hangUntilAborted = (_token, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('canceled')));
    });

    it('quá thời hạn -> huỷ request, tắt spinner và chuyển hướng /login', async () => {
      authApi.refresh.mockImplementation(hangUntilAborted);

      const store = renderGuardedRoute({
        auth: { isLogin: false, accessToken: null, refreshToken: 'old-refresh', isBootstrapping: true, roles: [] },
      });

      await advance(BOOTSTRAP_REFRESH_TIMEOUT_MS - 1);
      expect(screen.queryByText('Trang đăng nhập')).not.toBeInTheDocument();
      expect(store.getState().app.isLoading).toBe(true);

      await advance(1);
      expect(screen.getByText('Trang đăng nhập')).toBeInTheDocument();
      expect(store.getState().app.isLoading).toBe(false);
      expect(store.getState().auth.isBootstrapping).toBe(false);
    });

    it('refresh trả lời kịp -> không huỷ request', async () => {
      authApi.refresh.mockResolvedValue({ accessToken: 'new-access', refreshToken: 'new-refresh' });
      decodeRoles.mockReturnValue(['Admin']);
      decodeEmployeeId.mockReturnValue('EMP001');

      renderGuardedRoute({
        auth: { isLogin: false, accessToken: null, refreshToken: 'old-refresh', isBootstrapping: true, roles: [] },
      });

      await advance(0);
      expect(screen.getByText('Nội dung được bảo vệ')).toBeInTheDocument();
      expect(authApi.refresh.mock.calls[0][1].signal.aborted).toBe(false);

      await advance(BOOTSTRAP_REFRESH_TIMEOUT_MS);
      expect(authApi.refresh.mock.calls[0][1].signal.aborted).toBe(false);
    });
  });
});
