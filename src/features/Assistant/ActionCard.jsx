import React from 'react';
import useTranslation from '../../common/hooks/useTranslation';
import { lotStatusChangeData } from '../../app/mockData/LotStatusData';
import { lotStatusLabelKey, resolveLabel } from '../../common/i18n/labels';
import styles from './Assistant.module.scss';

// Confirmation card for a change proposed by the assistant. The text is built here from the
// action's params (not from model text), so it says exactly what Confirm will do.
const ActionCard = ({ action, onConfirm, onCancel }) => {
    const { t } = useTranslation();
    const label = (status) => resolveLabel(lotStatusLabelKey, lotStatusChangeData[status], t);
    const { params } = action;
    const settled = action.result !== 'pending';

    return (
        <div className={styles.actionCard} role="group" aria-label={t('assistant.confirm.title')}>
            <div className={styles.actionTitle}>{t('assistant.confirm.title')}</div>
            <div>
                {t(`assistant.confirm.lot.${params.kind}`, {
                    lot: params.lotNumber, order: params.orderId, from: label(params.from), to: label(params.status),
                })}
            </div>
            {params.status === 'Done' && (
                <div className={styles.actionNote}>{t(`assistant.confirm.effect.${params.kind}`)}</div>
            )}
            {!settled && (
                <div className={styles.actionButtons}>
                    <button type="button" className={styles.actionConfirm} onClick={() => onConfirm(action)}>
                        {t('assistant.confirm.confirm')}
                    </button>
                    <button type="button" className={styles.actionCancel} onClick={() => onCancel(action)}>
                        {t('assistant.confirm.cancel')}
                    </button>
                </div>
            )}
            {action.result === 'running' && <div className={styles.actionNote}>{t('assistant.confirm.running')}</div>}
            {action.result === 'succeeded' && <div className={styles.actionNote}>{t('assistant.confirm.succeeded')}</div>}
            {action.result === 'cancelled' && <div className={styles.actionNote}>{t('assistant.confirm.cancelled')}</div>}
            {action.result === 'failed' && (
                <div className={styles.error} role="alert">
                    {t('assistant.confirm.failed')}{action.detail ? ` ${action.detail}` : ''}
                </div>
            )}
        </div>
    );
};

export default ActionCard;
