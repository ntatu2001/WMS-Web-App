import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { AiOutlineDelete, AiOutlineReload, AiOutlineUpload } from 'react-icons/ai';
import aiApi from '../../../../api/aiApi';
import { getApiErrorMessage } from '../../../../api/apiError';
import useTranslation from '../../../../common/hooks/useTranslation';
import styles from './AiDocuments.module.scss';

const POLL_MS = 3000;
const ACCEPT = '.md,.pdf,.docx';

// AI service (FastAPI) trả lỗi ở `detail`, khác envelope của backend
const errorMessage = (error, fallback) => {
    const detail = error?.response?.data?.detail;
    return typeof detail === 'string' ? detail : getApiErrorMessage(error, fallback);
};

const AiDocuments = ({ onCancel }) => {
    const { t } = useTranslation();
    const [documents, setDocuments] = useState(null);
    const [file, setFile] = useState(null);
    const [title, setTitle] = useState('');
    const [isUploading, setIsUploading] = useState(false);
    const [confirmingId, setConfirmingId] = useState(null);
    const fileInputRef = useRef(null);

    const load = useCallback(async () => {
        try {
            setDocuments(await aiApi.listDocuments());
        } catch (error) {
            setDocuments((current) => current ?? []);
            toast.error(errorMessage(error, t('assistant.docs.loadError')));
        }
    }, [t]);

    useEffect(() => {
        load();
    }, [load]);

    // Index chạy nền: hỏi lại trạng thái cho tới khi không còn tài liệu đang xử lý
    useEffect(() => {
        if (!documents?.some((d) => d.status === 'processing')) {
            return undefined;
        }
        const timer = setTimeout(load, POLL_MS);
        return () => clearTimeout(timer);
    }, [documents, load]);

    const run = async (action) => {
        try {
            await action();
            await load();
        } catch (error) {
            toast.error(errorMessage(error, t('assistant.docs.actionError')));
        }
    };

    const handleUpload = async (event) => {
        event.preventDefault();
        if (!file) {
            return;
        }
        // Tên file định danh tài liệu: tải lên trùng tên sẽ thay bản cũ
        if (documents?.some((doc) => doc.externalId === file.name)
            && !window.confirm(t('assistant.docs.confirmReplace', { name: file.name }))) {
            return;
        }
        setIsUploading(true);
        await run(async () => {
            const result = await aiApi.uploadDocument(file, title.trim());
            toast.success(t(result.skipped ? 'assistant.docs.unchanged' : 'assistant.docs.uploaded'));
            setFile(null);
            setTitle('');
            fileInputRef.current.value = '';
        });
        setIsUploading(false);
    };

    const handleDelete = async (id) => {
        setConfirmingId(null);
        await run(() => aiApi.deleteDocument(id));
    };

    return (
        <div className={styles.backdrop} onClick={onCancel}>
            <div className={styles.panel} onClick={(e) => e.stopPropagation()}>
                <div className={styles.header}>
                    <div className={styles.title}>{t('assistant.docs.title')}</div>
                    {onCancel && (
                        <button type="button" className={styles.closeButton} onClick={onCancel} aria-label={t('common.close')}>
                            ×
                        </button>
                    )}
                </div>

                <div className={styles.body}>
                    <form className={styles.uploadForm} onSubmit={handleUpload}>
                        <label className={styles.filePicker} title={file?.name}>
                            <AiOutlineUpload aria-hidden="true" />
                            <span>{file ? file.name : t('assistant.docs.file')}</span>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept={ACCEPT}
                                aria-label={t('assistant.docs.file')}
                                onChange={(e) => setFile(e.target.files[0] || null)}
                            />
                        </label>
                        <input
                            type="text"
                            className={styles.textInput}
                            value={title}
                            placeholder={t('assistant.docs.titlePlaceholder')}
                            aria-label={t('assistant.docs.titlePlaceholder')}
                            onChange={(e) => setTitle(e.target.value)}
                        />
                        <button type="submit" className={styles.upload} disabled={!file || isUploading}>
                            {isUploading ? t('common.loading') : t('assistant.docs.upload')}
                        </button>
                    </form>

                    {documents === null && <div className={styles.empty}>{t('common.loading')}</div>}
                    {documents?.length === 0 && <div className={styles.empty}>{t('assistant.docs.empty')}</div>}
                    {documents?.length > 0 && (
                        <table className={styles.table}>
                            <thead>
                                <tr>
                                    <th>{t('assistant.docs.name')}</th>
                                    <th>{t('assistant.docs.status')}</th>
                                    <th />
                                </tr>
                            </thead>
                            <tbody>
                                {documents.map((doc) => (
                                    <tr key={doc.id}>
                                        <td>
                                            <div className={styles.name}>{doc.title}</div>
                                            <div className={styles.muted}>{doc.filename}</div>
                                        </td>
                                        <td>
                                            <span className={styles[doc.status]}>{t(`assistant.docs.statuses.${doc.status}`)}</span>
                                            {doc.error && <div className={styles.errorText}>{doc.error}</div>}
                                        </td>
                                        <td>
                                            <div className={styles.actions}>
                                                {confirmingId === doc.id ? (
                                                    <>
                                                        <button type="button" className={styles.delete} onClick={() => handleDelete(doc.id)}>
                                                            {t('common.confirm')}
                                                        </button>
                                                        <button type="button" className={styles.cancel} onClick={() => setConfirmingId(null)}>
                                                            {t('common.cancel')}
                                                        </button>
                                                    </>
                                                ) : (
                                                    <>
                                                        <button
                                                            type="button"
                                                            className={styles.reindex}
                                                            disabled={doc.status === 'processing'}
                                                            onClick={() => run(() => aiApi.reindexDocument(doc.id))}
                                                        >
                                                            <AiOutlineReload aria-hidden="true" />
                                                            {t('assistant.docs.reindex')}
                                                        </button>
                                                        <button type="button" className={styles.delete} onClick={() => setConfirmingId(doc.id)}>
                                                            <AiOutlineDelete aria-hidden="true" />
                                                            {t('common.delete')}
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>
        </div>
    );
};

export default AiDocuments;
