import React, { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { AiOutlineClose, AiOutlineDelete, AiOutlineHistory, AiOutlineMessage, AiOutlineMinus, AiOutlinePlus } from 'react-icons/ai';
import { BsRobot } from 'react-icons/bs';
import aiApi from '../../api/aiApi';
import useTranslation from '../../common/hooks/useTranslation';
import ChatInput from './ChatInput';
import MessageList from './MessageList';
import { confirmUiAction, runUiAction } from './actions/registry';
import styles from './Assistant.module.scss';

// Gắn trong MainLayout: giữ hội thoại khi chuyển trang và tự huỷ khi đăng xuất.
const ChatWidget = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const dispatch = useDispatch();
    const roles = useSelector((state) => state.auth.roles);
    // Staff chỉ hỏi được tài liệu nên không gợi ý câu hỏi về phiếu
    const canAskOrders = useSelector((state) => state.auth.roles.some((r) => r === 'Admin' || r === 'Manager'));
    const [isOpen, setIsOpen] = useState(false);
    const [view, setView] = useState('chat');
    const [messages, setMessages] = useState([]);
    const [conversationId, setConversationId] = useState(null);
    const [conversations, setConversations] = useState(null);
    const [isStreaming, setIsStreaming] = useState(false);
    const [notice, setNotice] = useState('');
    // null = kích thước mặc định của CSS; sau khi kéo thì lưu px
    const [size, setSize] = useState(null);
    const panelRef = useRef(null);
    const abortRef = useRef(null);
    const keyRef = useRef(0);

    useEffect(() => () => abortRef.current?.abort(), []);

    const nextKey = () => `local-${++keyRef.current}`;

    const updateAnswer = (key, change) => {
        setMessages((current) => current.map((m) => (m.key === key ? { ...m, ...change(m) } : m)));
    };

    const updateAction = (id, patch) => {
        setMessages((current) => current.map((m) => (
            m.actions?.some((a) => a.id === id)
                ? { ...m, actions: m.actions.map((a) => (a.id === id ? { ...a, ...patch } : a)) }
                : m
        )));
    };

    // The audit report is best effort: the change itself has already succeeded or failed
    const report = (id, status, detail) => aiApi.reportActionOutcome(id, status, detail).catch(() => {});

    const handleConfirmAction = async (action) => {
        updateAction(action.id, { result: 'running' });
        const outcome = await confirmUiAction(action, { roles });
        updateAction(action.id, { result: outcome.status, detail: outcome.status === 'failed' ? outcome.detail : undefined });
        report(action.id, outcome.status, outcome.detail);
    };

    const handleCancelAction = (action) => {
        updateAction(action.id, { result: 'cancelled' });
        report(action.id, 'cancelled', null);
    };

    const handleSend = async (text) => {
        const answerKey = nextKey();
        setNotice('');
        setMessages((current) => [
            ...current,
            { key: nextKey(), role: 'user', content: text },
            { key: answerKey, role: 'assistant', content: '', sources: [], actions: [], pending: true },
        ]);
        setIsStreaming(true);
        const controller = new AbortController();
        abortRef.current = controller;
        let finished = false;

        const handleEvent = (event, data) => {
            if (event === 'meta') {
                setConversationId(data.conversationId);
            } else if (event === 'status') {
                updateAnswer(answerKey, () => ({ tool: data.tool }));
            } else if (event === 'delta') {
                updateAnswer(answerKey, (m) => ({ content: m.content + data.text, tool: undefined }));
            } else if (event === 'citation') {
                updateAnswer(answerKey, (m) => (
                    m.sources.some((s) => s.source === data.source) ? {} : { sources: [...m.sources, data] }
                ));
            } else if (event === 'ui_action') {
                const result = runUiAction(data, { navigate, roles, dispatch });
                updateAnswer(answerKey, (m) => ({
                    actions: [...m.actions, { id: data.id, type: data.type, params: data.params, result }],
                }));
            } else if (event === 'done') {
                finished = true;
            } else if (event === 'error') {
                finished = true;
                updateAnswer(answerKey, () => ({ error: t('assistant.error') }));
            }
        };

        try {
            await aiApi.streamChat({ conversationId, message: text, signal: controller.signal, onEvent: handleEvent });
            if (!finished) {
                updateAnswer(answerKey, () => ({ error: t('assistant.error') }));
            }
        } catch (error) {
            if (!controller.signal.aborted) {
                // Hội thoại đã bị xoá ở nơi khác: câu hỏi sau mở hội thoại mới
                if (error.status === 404) {
                    setConversationId(null);
                }
                const key = error.status === 429 ? 'assistant.rateLimited' : 'assistant.error';
                updateAnswer(answerKey, () => ({ error: t(key) }));
            }
        } finally {
            // Lượt đã bị huỷ (mở hội thoại khác) thì không đụng tới trạng thái của lượt sau
            if (abortRef.current === controller) {
                updateAnswer(answerKey, () => ({ pending: false, tool: undefined }));
                setIsStreaming(false);
            }
        }
    };

    const resetStream = () => {
        abortRef.current?.abort();
        abortRef.current = null;
        setIsStreaming(false);
        setNotice('');
    };

    const startNew = () => {
        resetStream();
        setMessages([]);
        setConversationId(null);
        setView('chat');
    };

    const showHistory = async () => {
        if (view === 'history') {
            setView('chat');
            return;
        }
        setView('history');
        setConversations(null);
        setNotice('');
        try {
            setConversations(await aiApi.listConversations());
        } catch {
            setConversations([]);
            setNotice(t('assistant.loadError'));
        }
    };

    const openConversation = async (id) => {
        resetStream();
        try {
            const history = await aiApi.getMessages(id);
            setMessages(history.map((m) => ({
                key: `saved-${m.id}`,
                role: m.role,
                content: m.content,
                sources: m.sources || [],
            })));
            setConversationId(id);
            setView('chat');
        } catch {
            setNotice(t('assistant.loadError'));
        }
    };

    const removeConversation = async (id) => {
        try {
            await aiApi.deleteConversation(id);
            setConversations((current) => current.filter((c) => c.id !== id));
            if (id === conversationId) {
                resetStream();
                setMessages([]);
                setConversationId(null);
            }
        } catch {
            setNotice(t('assistant.loadError'));
        }
    };

    // Thu nhỏ: chỉ ẩn khung, hội thoại và luồng trả lời vẫn giữ nguyên
    const minimize = () => setIsOpen(false);

    // Đóng hẳn: kết thúc hội thoại hiện tại
    const closeAndReset = () => {
        startNew();
        setIsOpen(false);
    };

    // axis: 'x' (cạnh trái), 'y' (cạnh trên) hoặc 'xy' (góc trên-trái)
    const startResize = (axis) => (event) => {
        event.preventDefault();
        const rect = panelRef.current.getBoundingClientRect();
        const startX = event.clientX;
        const startY = event.clientY;
        const onMove = (e) => {
            const maxW = window.innerWidth - 40;
            const maxH = window.innerHeight - 40;
            setSize({
                width: axis.includes('x') ? Math.min(maxW, Math.max(320, rect.width + (startX - e.clientX))) : rect.width,
                height: axis.includes('y') ? Math.min(maxH, Math.max(360, rect.height + (startY - e.clientY))) : rect.height,
            });
        };
        const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
    };

    if (!isOpen) {
        return (
            <button type="button" className={styles.fab} onClick={() => setIsOpen(true)} aria-label={t('assistant.open')}>
                <AiOutlineMessage />
            </button>
        );
    }

    return (
        <section ref={panelRef} className={styles.panel} style={size || undefined} aria-label={t('assistant.title')}>
            <div className={styles.resizeLeft} onPointerDown={startResize('x')} aria-hidden="true" />
            <div className={styles.resizeTop} onPointerDown={startResize('y')} aria-hidden="true" />
            <div className={styles.resizeHandle} onPointerDown={startResize('xy')} role="separator" aria-label={t('assistant.resize')} title={t('assistant.resize')} />
            <header className={styles.header}>
                <span className={styles.avatar} aria-hidden="true"><BsRobot /></span>
                <div className={styles.heading}>
                    <span className={styles.title}>{t('assistant.title')}</span>
                    <span className={styles.subtitle}>{t('assistant.subtitle')}</span>
                </div>
                <button type="button" className={styles.iconButton} onClick={startNew} aria-label={t('assistant.newChat')} title={t('assistant.newChat')}>
                    <AiOutlinePlus />
                </button>
                <button type="button" className={styles.iconButton} onClick={showHistory} aria-label={t('assistant.history')} title={t('assistant.history')} aria-pressed={view === 'history'}>
                    <AiOutlineHistory />
                </button>
                <button type="button" className={styles.iconButton} onClick={minimize} aria-label={t('assistant.minimize')} title={t('assistant.minimize')}>
                    <AiOutlineMinus />
                </button>
                <button type="button" className={styles.iconButton} onClick={closeAndReset} aria-label={t('common.close')} title={t('common.close')}>
                    <AiOutlineClose />
                </button>
            </header>

            {notice && <div className={styles.notice} role="alert">{notice}</div>}

            {view === 'history' ? (
                <ul className={styles.history}>
                    {conversations === null && <li className={styles.empty}>{t('common.loading')}</li>}
                    {conversations?.length === 0 && !notice && <li className={styles.empty}>{t('assistant.noHistory')}</li>}
                    {conversations?.map((c) => (
                        <li key={c.id} className={styles.historyItem}>
                            <button type="button" className={styles.historyTitle} onClick={() => openConversation(c.id)}>
                                {c.title}
                            </button>
                            <button type="button" className={styles.iconButton} onClick={() => removeConversation(c.id)} aria-label={`${t('common.delete')}: ${c.title}`}>
                                <AiOutlineDelete />
                            </button>
                        </li>
                    ))}
                </ul>
            ) : (
                <MessageList
                    onConfirmAction={handleConfirmAction}
                    onCancelAction={handleCancelAction}
                    messages={messages}
                    suggestions={(canAskOrders ? ['procedure', 'orders', 'statistics'] : ['procedure', 'safety'])
                        .map((key) => t(`assistant.suggestions.${key}`))}
                    onSuggest={handleSend}
                />
            )}

            <ChatInput onSend={(text) => { setView('chat'); handleSend(text); }} disabled={isStreaming} />
        </section>
    );
};

export default ChatWidget;
