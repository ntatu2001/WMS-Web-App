import React, { useEffect, useRef } from 'react';
import clsx from 'clsx';
import ReactMarkdown from 'react-markdown';
import useTranslation from '../../common/hooks/useTranslation';
import SourceList from './SourceList';
import styles from './Assistant.module.scss';

// react-markdown không render HTML thô. Bỏ thêm ảnh: URL ảnh do nội dung tài liệu chèn vào
// có thể gửi dữ liệu ra ngoài ngay khi hiển thị.
const markdownComponents = {
    a: ({ href, title, children }) => (
        <a href={href} title={title} target="_blank" rel="noopener noreferrer">{children}</a>
    ),
};

const MessageList = ({ messages }) => {
    const { t } = useTranslation();
    const endRef = useRef(null);

    useEffect(() => {
        endRef.current?.scrollIntoView?.({ block: 'end' });
    }, [messages]);

    return (
        <div className={styles.messages} aria-live="polite">
            {messages.length === 0 && <div className={styles.empty}>{t('assistant.welcome')}</div>}
            {messages.map((message) => (
                <div key={message.key} className={clsx(styles.message, styles[message.role])}>
                    {message.role === 'user' ? (
                        message.content
                    ) : (
                        <ReactMarkdown disallowedElements={['img']} components={markdownComponents}>
                            {message.content}
                        </ReactMarkdown>
                    )}
                    {message.pending && !message.content && (
                        <div className={styles.status}>
                            {message.tool ? t(`assistant.tool.${message.tool}`) : t('assistant.thinking')}
                        </div>
                    )}
                    {message.error && <div className={styles.error} role="alert">{message.error}</div>}
                    <SourceList sources={message.sources} />
                </div>
            ))}
            <div ref={endRef} />
        </div>
    );
};

export default MessageList;
