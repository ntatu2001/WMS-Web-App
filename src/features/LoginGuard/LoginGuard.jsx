import React, { useEffect } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { tokensRefreshed, bootstrapFailed } from '../../store/slices/authSlice';
import { setLoading } from '../../store/slices/appSlice';
import authApi, { decodeRoles, decodeEmployeeId } from '../../api/authApi';

// Backend chạy trên gói miễn phí có thể "ngủ" và mất cả phút để khởi động lại. Quá hạn này thì thôi chờ
// và chuyển sang trang đăng nhập, thay vì để spinner toàn trang quay mãi.
export const BOOTSTRAP_REFRESH_TIMEOUT_MS = 8000;

const LoginGuard = () => {
  const isLogin = useSelector((state) => state.auth.isLogin);
  const accessToken = useSelector((state) => state.auth.accessToken);
  const refreshToken = useSelector((state) => state.auth.refreshToken);
  const isBootstrapping = useSelector((state) => state.auth.isBootstrapping);
  const dispatch = useDispatch();

  // Sau khi F5, Redux mất accessToken (chỉ refreshToken còn trong localStorage) — thử refresh ngầm 1 lần
  // trước khi quyết định điều hướng /login, để tránh bị đá ra ngoài dù phiên đăng nhập vẫn còn hiệu lực.
  useEffect(() => {
    if (!accessToken && refreshToken && isBootstrapping) {
      dispatch(setLoading(true));
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), BOOTSTRAP_REFRESH_TIMEOUT_MS);
      authApi.refresh(refreshToken, { signal: controller.signal })
        .then((data) => {
          dispatch(tokensRefreshed({
            accessToken: data.accessToken,
            refreshToken: data.refreshToken,
            roles: decodeRoles(data.accessToken),
            employeeId: decodeEmployeeId(data.accessToken),
          }));
        })
        .catch(() => {
          dispatch(bootstrapFailed());
        })
        .finally(() => {
          clearTimeout(timer);
          dispatch(setLoading(false));
        });
    }
  }, [accessToken, refreshToken, isBootstrapping, dispatch]);

  if (isBootstrapping) {
    return null;
  }

  if (!isLogin) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
};

export default LoginGuard; 