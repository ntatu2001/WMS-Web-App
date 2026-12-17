import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/test-utils';
import aiApi from '../../api/aiApi';
import ChatWidget from './ChatWidget';

vi.mock('../../api/aiApi', () => ({
    isAiEnabled: () => false,
    default: {
        streamChat: vi.fn(),
        listConversations: vi.fn(),
        getMessages: vi.fn(),
        deleteConversation: vi.fn(),
    },
}));

const emit = (...events) => async ({ onEvent }) => events.forEach(([name, data]) => onEvent(name, data));

async function ask(text) {
    const user = userEvent.setup();
    renderWithProviders(<ChatWidget />);
    await user.click(screen.getByRole('button', { name: 'Mở trợ lý' }));
    await user.type(screen.getByRole('textbox'), `${text}{Enter}`);
    return user;
}

describe('ChatWidget', () => {
    beforeEach(() => vi.resetAllMocks());

    it('hiển thị câu trả lời stream kèm nguồn trích dẫn và gửi tiếp cùng hội thoại', async () => {
        aiApi.streamChat.mockImplementation(emit(
            ['meta', { conversationId: 'c1' }],
            ['status', { tool: 'search_documents' }],
            ['delta', { text: 'Có **hai** ' }],
            ['delta', { text: 'bước.' }],
            ['citation', { index: 1, title: 'Quy trình › Kiểm kê', source: 'doc:1#0', citedText: 'Bước một' }],
            ['done', { messageId: 2 }],
        ));

        const user = await ask('Kiểm kê thế nào?');

        expect(await screen.findByText('hai')).toBeInTheDocument();
        expect(screen.getByText('[1] Quy trình › Kiểm kê')).toBeInTheDocument();
        expect(aiApi.streamChat.mock.calls[0][0]).toMatchObject({ conversationId: null, message: 'Kiểm kê thế nào?' });

        await user.type(screen.getByRole('textbox'), 'Tiếp{Enter}');
        await waitFor(() => expect(aiApi.streamChat).toHaveBeenCalledTimes(2));
        expect(aiApi.streamChat.mock.calls[1][0].conversationId).toBe('c1');
    });

    it('không render HTML thô hay ảnh từ câu trả lời', async () => {
        aiApi.streamChat.mockImplementation(emit(
            ['delta', { text: '<img src="x"> ![a](http://evil.test/?q=1) xong' }],
            ['done', { messageId: 1 }],
        ));

        await ask('hỏi');

        await screen.findByText(/xong/);
        expect(document.querySelector('img')).toBeNull();
    });

    it('thực thi action điều hướng do AI gửi và báo lại cho người dùng', async () => {
        aiApi.streamChat.mockImplementation(emit(
            ['ui_action', { id: 'a1', type: 'navigate', version: 1, params: { path: '/goodreceipt' } }],
            ['delta', { text: 'Đã mở.' }],
            ['done', { messageId: 1 }],
        ));

        await ask('mở trang nhập kho');

        expect(await screen.findByText('Đã mở màn hình theo yêu cầu.')).toBeInTheDocument();
    });

    it('báo lỗi khi bị giới hạn số câu hỏi', async () => {
        aiApi.streamChat.mockRejectedValue(Object.assign(new Error('429'), { status: 429 }));
        await ask('hỏi');
        expect(await screen.findByRole('alert')).toHaveTextContent('Bạn hỏi quá nhanh');
    });

    it('báo lỗi khi luồng đứt giữa chừng', async () => {
        aiApi.streamChat.mockImplementation(emit(['delta', { text: 'dở dang' }]));
        await ask('hỏi');
        expect(await screen.findByRole('alert')).toHaveTextContent('Không trả lời được');
    });
});
