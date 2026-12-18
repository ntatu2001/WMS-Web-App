import { describe, it, expect, vi, afterEach } from 'vitest';
import { redirectToLogin, getRouterMode } from './loginRedirect';

afterEach(() => {
  vi.unstubAllEnvs();
  window.history.replaceState(null, '', '/');
});

describe('redirectToLogin', () => {
  it('hash router -> đặt #/login, không rời khỏi trang hiện tại (tránh 404 trên host tĩnh)', () => {
    vi.stubEnv('VITE_ROUTER_MODE', 'hash');

    redirectToLogin();

    expect(window.location.hash).toBe('#/login');
    expect(window.location.pathname).toBe('/');
  });

  it('browser router -> đường dẫn /login', () => {
    vi.stubEnv('VITE_ROUTER_MODE', 'browser');
    const original = window.location;
    delete window.location;
    window.location = { href: '', hash: '' };

    try {
      redirectToLogin();
      expect(window.location.href).toBe('/login');
      expect(window.location.hash).toBe('');
    } finally {
      window.location = original;
    }
  });
});

describe('getRouterMode', () => {
  it('VITE_ROUTER_MODE ghi đè mặc định', () => {
    vi.stubEnv('VITE_ROUTER_MODE', 'hash');
    expect(getRouterMode()).toBe('hash');
  });

  it('không set biến -> hash ở production, browser ở dev', () => {
    vi.stubEnv('VITE_ROUTER_MODE', '');
    vi.stubEnv('PROD', true);
    expect(getRouterMode()).toBe('hash');
    vi.stubEnv('PROD', false);
    expect(getRouterMode()).toBe('browser');
  });
});
