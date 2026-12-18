import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { logout } from '../../../../store/slices/authSlice';
import authApi from '../../../../api/authApi';
import styles from './Logout.module.scss';
import useTranslation from '../../../../common/hooks/useTranslation';

const Logout = ({ onCancel }) => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const refreshToken = useSelector((state) => state.auth.refreshToken);

  const handleLogout = async () => {
    if (refreshToken) {
      // Thu hồi refresh token ở backend — best-effort, không chặn logout ở FE nếu lỗi
      await authApi.logout(refreshToken).catch((error) => {
        console.error('Error calling Auth/Logout:', error);
      });
    }
    dispatch(logout());
    localStorage.clear();
    sessionStorage.clear();
    console.log("User logged out");
    navigate('/login'); // Navigate back to LoginScreen
    window.location.reload(); // Refresh the page
  };

  return (
    <div className={styles.dialog} role="dialog" aria-labelledby="logout-title">
      <h1 id="logout-title" className={styles.title}>{t('account.logoutTitle')}</h1>
      <p className={styles.text}>{t('account.logoutConfirm')}</p>
      <div className={styles.actions}>
        {onCancel && (
          <button type="button" className={styles.cancel} onClick={onCancel}>
            {t('common.cancel')}
          </button>
        )}
        <button type="button" className={styles.confirm} onClick={handleLogout}>
          {t('account.logoutTitle')}
        </button>
      </div>
    </div>
  );
};

export default Logout;
