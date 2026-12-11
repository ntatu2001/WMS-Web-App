import React from 'react';
import useTranslation from '../../common/hooks/useTranslation';
import styles from './Assistant.module.scss';

const SourceList = ({ sources }) => {
    const { t } = useTranslation();
    if (!sources?.length) {
        return null;
    }

    return (
        <div className={styles.sources}>
            <div className={styles.sourcesTitle}>{t('assistant.sources')}</div>
            {sources.map((source) => (
                <details key={source.source}>
                    <summary>[{source.index}] {source.title}</summary>
                    <blockquote>{source.citedText}</blockquote>
                </details>
            ))}
        </div>
    );
};

export default SourceList;
