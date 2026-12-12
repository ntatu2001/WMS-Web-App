import React, { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import AccountApi from '../../../../api/AccountApi.js';
import styles from './Account.module.scss';
import useTranslation from '../../../../common/hooks/useTranslation';

// ⚠️ Backend đôi khi trả propertyName kèm khoảng trắng thừa (vd: "Gender "),
// nên so sánh sau khi trim thay vì so khớp tuyệt đối.
const findProperty = (properties, name) =>
  properties?.find((prop) => prop.propertyName?.trim() === name)?.propertyValue || '--';

const Account = ({ onCancel }) => {
  const { t } = useTranslation();
  const userName = useSelector((state) => state.auth.userName);
  const roles = useSelector((state) => state.auth.roles);
  const employeeId = useSelector((state) => state.auth.employeeId);

  const [employeeInfo, setEmployeeInfo] = useState(null);
  const [isLoadingEmployee, setIsLoadingEmployee] = useState(false);

  useEffect(() => {
    if (!employeeId) {
      setEmployeeInfo(null);
      return;
    }
    setIsLoadingEmployee(true);
    AccountApi.GetAccountInfo(employeeId)
      .then((data) => setEmployeeInfo(data))
      .catch((error) => {
        console.error('Error fetching employee info:', error);
        setEmployeeInfo(null);
      })
      .finally(() => setIsLoadingEmployee(false));
  }, [employeeId]);

  return (
    <div className={styles.backdrop} onClick={onCancel}>
      <div className={styles.panel} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <h1 className={styles.title}>{t('account.manageTitle')}</h1>
          {onCancel && (
            <button type="button" className={styles.closeButton} onClick={onCancel} aria-label={t('common.close')}>
              ×
            </button>
          )}
        </div>

        <div className={styles.body}>
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>{t('account.accountInfo')}</h2>
            <dl className={styles.rows}>
              <div className={styles.row}>
                <dt>{t('account.username')}</dt>
                <dd>{userName || '--'}</dd>
              </div>
              <div className={styles.row}>
                <dt>{t('account.role')}</dt>
                <dd>
                  {roles && roles.length > 0
                    ? roles.map((role) => (
                        <span key={role} className={styles.roleChip}>{role}</span>
                      ))
                    : '--'}
                </dd>
              </div>
            </dl>
          </section>

          {employeeId && (
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>{t('account.employeeInfo')}</h2>

              {isLoadingEmployee && <p className={styles.note}>{t('common.loading')}</p>}

              {!isLoadingEmployee && employeeInfo && (
                <dl className={styles.rows}>
                  {[
                    ['account.fullName', employeeInfo.employeeName || '--'],
                    ['account.employeeId', employeeInfo.employeeId || '--'],
                    ['account.dateOfBirth', findProperty(employeeInfo.employeePropertyDTOs, 'DateOfBirth')],
                    ['account.workingTime', findProperty(employeeInfo.employeePropertyDTOs, 'DailyWorkingTime')],
                    ['account.email', findProperty(employeeInfo.employeePropertyDTOs, 'Email')],
                    ['account.phone', findProperty(employeeInfo.employeePropertyDTOs, 'PhoneNumber')],
                    ['account.gender', findProperty(employeeInfo.employeePropertyDTOs, 'Gender')],
                  ].map(([key, value]) => (
                    <div className={styles.row} key={key}>
                      <dt>{t(key)}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              )}

              {!isLoadingEmployee && !employeeInfo && (
                <p className={styles.note}>{t('account.employeeLoadError')}</p>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};

export default Account;
