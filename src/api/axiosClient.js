import axios from 'axios';
import store from '../store/store';
import { tokensRefreshed, logout } from '../store/slices/authSlice';
import { redirectToLogin } from '../common/utils/loginRedirect';

const BASE_URL = import.meta.env.VITE_API_BASE_URL;

const axiosClient = axios.create ({
    baseURL: BASE_URL,
    headers : {
      'Content-Type' : 'application/json',
    },
});

// Interceptors

// Gắn access token vào mọi request (Authentication_Authorization_Guide.md mục 4)
axiosClient.interceptors.request.use(function (config) {
    const accessToken = store.getState().auth.accessToken;
    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
    return config;
  }, function (error) {
    return Promise.reject(error);
  });

// Tự động refresh khi gặp 401 (guide mục 5.2). Mọi nơi cần refresh (axios và SSE của trợ lý) dùng chung
// một promise, nên không bao giờ gọi Auth/Refresh hai lần song song.
let refreshPromise = null;

export function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const refreshToken = store.getState().auth.refreshToken;
        if (!refreshToken) {
          throw new Error('Missing refresh token');
        }

        // Dùng axios trần (không qua axiosClient) để tránh đệ quy interceptor
        const { data } = await axios.post(`${BASE_URL}Auth/Refresh`, { refreshToken });

        store.dispatch(tokensRefreshed({ accessToken: data.accessToken, refreshToken: data.refreshToken }));
        return data.accessToken;
      } catch (refreshError) {
        // Refresh token cũng hết hạn/không hợp lệ -> bắt buộc đăng nhập lại
        store.dispatch(logout());
        redirectToLogin();
        throw refreshError;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

axiosClient.interceptors.response.use(function (response) {
    return response.data;
  }, async function (error) {
    const originalRequest = error.config;
    const isAuthEndpoint = originalRequest?.url?.startsWith('Auth/Login') || originalRequest?.url?.startsWith('Auth/Refresh');

    if (error.response?.status !== 401 || originalRequest._retry || isAuthEndpoint) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;
    const newAccessToken = await refreshAccessToken();
    originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
    return axiosClient(originalRequest);
  });

export default axiosClient;
