import React from 'react';
import styles from './HistoryShared.module.scss';
import { WORKFLOW_STATUS, STATUS_COLOR } from '../../../../common/constants/statusColors.js';

// Nhãn trạng thái: chấm màu theo trạng thái + chữ, dùng chung cho ba tab lịch sử.
const StatusPill = ({ status, t }) => {
  const info = WORKFLOW_STATUS[status];
  return (
    <span className={styles.status} style={{ '--tag': info?.color || STATUS_COLOR.neutral }}>
      {info?.labelKey ? t(info.labelKey) : '--'}
    </span>
  );
};

export default StatusPill;
