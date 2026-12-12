import React, { useState } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { loginSuccess } from '../../store/slices/authSlice';
import authApi, { decodeRoles, decodeEmployeeId } from '../../api/authApi';
import { getApiErrorMessage } from '../../api/apiError';
import { getDefaultRouteForRoles } from '../../common/config/menuConfig.js';
import useTranslation from '../../common/hooks/useTranslation';
import companyLogo from '../../assets/truong_nguyen_logo.png';
import { COMPANY_INFO } from '../../common/config/companyInfo.js';
import styles from './LoginScreen.module.scss';
import { FaUser, FaLock, FaEye, FaEyeSlash } from 'react-icons/fa';

const LoginScreen = () => {
  const { t } = useTranslation();
  const [userName, setUserName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await authApi.login(userName, password);
      const roles = decodeRoles(data.accessToken);
      const employeeId = decodeEmployeeId(data.accessToken);
      dispatch(loginSuccess({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        roles,
        userName,
        employeeId,
      }));
      navigate(getDefaultRouteForRoles(roles));
    } catch (err) {
      setError(getApiErrorMessage(err, t('login.error')));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.page}>
      <form className={styles.card} onSubmit={handleSubmit}>
        <div className={styles.brand}>
          <img className={styles.logo} src={companyLogo} alt="Trường Nguyên Logo" />
          <div>
            <h1 className={styles.systemName}>{t('login.systemName')}</h1>
            <p className={styles.company}>{COMPANY_INFO.nameEn}</p>
          </div>
        </div>

        <h2 className={styles.title}>{t('login.title')}</h2>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="login-username">{t('login.username')}</label>
          <div className={styles.control}>
            <FaUser className={styles.icon} aria-hidden="true" />
            <input
              id="login-username"
              className={styles.input}
              type="text"
              placeholder={t('login.username')}
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              required
              autoFocus
            />
          </div>
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="login-password">{t('login.password')}</label>
          <div className={styles.control}>
            <FaLock className={styles.icon} aria-hidden="true" />
            <input
              id="login-password"
              className={styles.input}
              type={showPassword ? 'text' : 'password'}
              placeholder={t('login.password')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button
              type="button"
              className={styles.toggle}
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? t('login.hidePassword') : t('login.showPassword')}
            >
              {showPassword ? <FaEyeSlash /> : <FaEye />}
            </button>
          </div>
        </div>

        <label className={styles.remember}>
          <input type="checkbox" checked={remember} onChange={() => setRemember(!remember)} />
          {t('login.remember')}
        </label>

        {error && <p className={styles.error} role="alert">{error}</p>}

        <button type="submit" className={styles.submit} disabled={loading}>
          {loading ? t('login.submitting') : t('login.submit')}
        </button>
      </form>
      <div className={styles.footer}>{t('login.footer')}</div>
    </div>
  );
};

export default LoginScreen;
