import React, { useEffect, useRef } from 'react';
import clsx from 'clsx';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { BsRobot } from 'react-icons/bs';
import useTranslation from '../../common/hooks/useTranslation';
import SourceList from './SourceList';
import ActionCard from './ActionCard';
import styles from './Assistant.module.scss';

// react-markdown không render HTML thô. Bỏ thêm ảnh: URL ảnh do nội dung tài liệu chèn vào
// có thể gửi dữ liệu ra ngoài ngay khi hiển thị.
// Trạng thái trong ô bảng được tô thành nhãn màu để dễ quét. Chỉ khớp nguyên văn cả ô,
// nên không ảnh hưởng tới các ô dữ liệu khác.
const STATUS_TONE = {
    'hoàn thành': 'success', 'khớp': 'success', 'đang chứa hàng': 'success',
    'đang thực hiện': 'info', 'được phân bổ': 'info',
    'chờ xử lý': 'warning', 'tạm hoãn': 'warning', 'thiếu': 'warning', 'dư': 'warning',
    'đã hủy': 'error', 'bị chặn': 'error', 'đã đầy': 'error',
};

const textOf = (node) => (Array.isArray(node) ? node.map(textOf).join('') : (typeof node === 'string' ? node : ''));

const Cell = ({ children }) => {
    const tone = STATUS_TONE[textOf(children).trim().toLowerCase()];
    return (
        <td>
            {tone ? <span className={clsx(styles.badge, styles[`badge-${tone}`])}>{children}</span> : children}
        </td>
    );
};

const markdownComponents = {
    td: Cell,
    a: ({ href, title, children }) => (
        <a href={href} title={title} target="_blank" rel="noopener noreferrer">{children}</a>
    ),
};

const TOOLS = [
    'search_documents', 'search_orders', 'get_order_detail', 'order_statistics',
    'find_material', 'get_stock_by_material', 'get_lot_stock',
    'list_warehouses', 'get_warehouse_summary', 'get_location_info',
    'search_locations', 'get_location_history', 'get_stock_summary',
    'get_lot_info', 'find_lots', 'get_lot_history',
    'inventory_movement_report', 'search_stock_takes', 'navigate',
    'apply_filter', 'prefill_receipt', 'prefill_issue', 'update_lot_status',
];

const CARD_STATES = ['pending', 'running', 'succeeded', 'failed', 'cancelled'];

const MessageList = ({ messages, suggestions, onSuggest, onConfirmAction, onCancelAction }) => {
    const { t } = useTranslation();
    const endRef = useRef(null);

    useEffect(() => {
        endRef.current?.scrollIntoView?.({ block: 'end' });
    }, [messages]);

    return (
        <div className={styles.messages} aria-live="polite">
            {messages.length === 0 && (
                <div className={styles.welcome}>
                    <span className={styles.welcomeIcon} aria-hidden="true"><BsRobot /></span>
                    <div className={styles.greeting}>{t('assistant.greeting')}</div>
                    <div className={styles.welcomeText}>{t('assistant.welcome')}</div>
                    <div className={styles.suggestions}>
                        {suggestions.map((text) => (
                            <button key={text} type="button" className={styles.suggestion} onClick={() => onSuggest(text)}>
                                {text}
                            </button>
                        ))}
                    </div>
                </div>
            )}
            {messages.map((message) => (
                <div key={message.key} className={clsx(styles.row, message.role === 'user' && styles.userRow)}>
                    {message.role !== 'user' && (
                        <span className={styles.messageAvatar} aria-hidden="true"><BsRobot /></span>
                    )}
                    <div className={clsx(styles.message, styles[message.role])}>
                        {message.role === 'user' ? (
                            message.content
                        ) : (
                            <ReactMarkdown remarkPlugins={[remarkGfm]} disallowedElements={['img']} components={markdownComponents}>
                                {message.content}
                            </ReactMarkdown>
                        )}
                        {message.pending && !message.content && (
                            <div className={styles.status}>
                                <span className={styles.dots} aria-hidden="true"><i /><i /><i /></span>
                                {!message.tool ? t('assistant.thinking')
                                    : t(`assistant.tool.${TOOLS.includes(message.tool) ? message.tool : 'other'}`)}
                            </div>
                        )}
                        {message.error && <div className={styles.error} role="alert">{message.error}</div>}
                        {message.actions?.map((action) => (
                            CARD_STATES.includes(action.result) ? (
                                <ActionCard key={action.id} action={action} onConfirm={onConfirmAction} onCancel={onCancelAction} />
                            ) : (
                                <div key={action.id} className={styles.actionNote}>
                                    {t(`assistant.action.${action.result === 'done' ? action.type : action.result}`)}
                                </div>
                            )
                        ))}
                        <SourceList sources={message.sources} />
                    </div>
                </div>
            ))}
            <div ref={endRef} />
        </div>
    );
};

export default MessageList;
