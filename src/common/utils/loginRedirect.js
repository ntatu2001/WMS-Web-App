// Chế độ router: 'hash' (mặc định ở production) hoặc 'browser'. VITE_ROUTER_MODE cho phép ép kiểu
// bất kể PROD/DEV (E2E dùng 'browser' trên production build để URL sạch).
export const getRouterMode = () => import.meta.env.VITE_ROUTER_MODE || (import.meta.env.PROD ? 'hash' : 'browser');

// Điều hướng cứng về trang đăng nhập từ ngoài React (ví dụ interceptor axios). Với HashRouter, đường dẫn
// thật phải nằm sau dấu #, còn "/login" thuần sẽ trả 404 trên host tĩnh như Vercel.
export function redirectToLogin() {
  if (getRouterMode() === 'hash') {
    window.location.hash = '#/login';
  } else {
    window.location.href = '/login';
  }
}
