import React from 'react';
import SelectContainer from '../Selection/SelectContainer.jsx';
import styles from './SlipSheet.module.scss';

// Một ô thông tin ở đầu phiếu: nhãn nhỏ phía trên, control không viền bên trong.
const SlipField = ({ label, error, className = '', children }) => (
  <div className={`${styles.field} ${className}`}>
    {/* Chuỗi i18n có dấu ":" cuối, trên ô phiếu không cần */}
    <div className={`${styles.fieldLabel} ${styles.required}`}>{label.replace(/:$/, '')}</div>
    <SelectContainer>{children}</SelectContainer>
    {error && <div className={styles.error}>{error}</div>}
  </div>
);

export default SlipField;
