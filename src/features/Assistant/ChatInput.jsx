import React, { useState } from 'react';
import { AiOutlineSend } from 'react-icons/ai';
import useTranslation from '../../common/hooks/useTranslation';
import styles from './Assistant.module.scss';

const MAX_LENGTH = 2000;

const ChatInput = ({ onSend, disabled }) => {
    const { t } = useTranslation();
    const [value, setValue] = useState('');

    const submit = (event) => {
        event.preventDefault();
        const text = value.trim();
        if (!text || disabled) {
            return;
        }
        setValue('');
        onSend(text);
    };

    const handleKeyDown = (event) => {
        // isComposing: đang gõ dở bằng bộ gõ tiếng Việt thì Enter chưa gửi
        if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            submit(event);
        }
    };

    return (
        <form className={styles.composer} onSubmit={submit}>
            <div className={styles.inputRow}>
                <textarea
                    className={styles.input}
                    rows={2}
                    maxLength={MAX_LENGTH}
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={t('assistant.placeholder')}
                    aria-label={t('assistant.placeholder')}
                />
                <button type="submit" className={styles.sendButton} disabled={disabled || !value.trim()} aria-label={t('assistant.send')}>
                    <AiOutlineSend />
                </button>
            </div>
            <div className={styles.hint}>{t('assistant.hint')}</div>
        </form>
    );
};

export default ChatInput;
