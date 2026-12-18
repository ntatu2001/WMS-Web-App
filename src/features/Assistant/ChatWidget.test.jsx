import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders, createTestStore } from '../../test/test-utils';
import aiApi from '../../api/aiApi';
import ChatWidget from './ChatWidget';
import receiptLotApi from '../../api/receiptLotApi';

vi.mock('../../api/receiptLotApi', () => ({ default: { updateReceiptLotStatus: vi.fn() } }));
vi.mock('../../api/issueLotApi', () => ({ default: { updateIssueLotStatus: vi.fn() } }));

vi.mock('../../api/aiApi', () => ({
    isAiEnabled: () => false,
    default: {
        streamChat: vi.fn(),
        listConversations: vi.fn(),
        getMessages: vi.fn(),
        deleteConversation: vi.fn(),
        reportActionOutcome: vi.fn(),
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

    describe('thay đổi cần xác nhận', () => {
        const lotAction = ['ui_action', {
            id: 'w1', type: 'update_lot_status', version: 1, requiresConfirmation: true,
            params: { kind: 'receipt', orderId: 'PN1', lotNumber: 'L1', lotId: 'L1', from: 'InProgress', status: 'Done' },
        }];
        const asManager = () => ({ auth: { ...createTestStore().getState().auth, roles: ['Manager'] } });

        async function askAsManager() {
            const user = userEvent.setup();
            renderWithProviders(<ChatWidget />, { preloadedState: asManager() });
            await user.click(screen.getByRole('button', { name: 'Mở trợ lý' }));
            await user.type(screen.getByRole('textbox'), 'đóng lô L1{Enter}');
            return user;
        }

        it('hiện thẻ xác nhận và chưa gọi API cho đến khi bấm Xác nhận', async () => {
            aiApi.streamChat.mockImplementation(emit(lotAction, ['delta', { text: 'Hãy xác nhận.' }], ['done', { messageId: 1 }]));
            aiApi.reportActionOutcome.mockResolvedValue(undefined);
            receiptLotApi.updateReceiptLotStatus.mockResolvedValue(true);

            const user = await askAsManager();
            expect(await screen.findByText(/Đổi trạng thái lô nhập L1 của phiếu PN1/)).toBeInTheDocument();
            expect(receiptLotApi.updateReceiptLotStatus).not.toHaveBeenCalled();

            await user.click(screen.getByRole('button', { name: 'Xác nhận' }));

            expect(await screen.findByText(/Đã cập nhật/)).toBeInTheDocument();
            expect(receiptLotApi.updateReceiptLotStatus).toHaveBeenCalledWith({ receiptLotId: 'L1', receiptLotStatus: 'Done' });
            expect(aiApi.reportActionOutcome).toHaveBeenCalledWith('w1', 'succeeded', null);
        });

        it('bấm Hủy thì không gọi API và ghi nhận đã hủy', async () => {
            aiApi.streamChat.mockImplementation(emit(lotAction, ['done', { messageId: 1 }]));
            aiApi.reportActionOutcome.mockResolvedValue(undefined);

            const user = await askAsManager();
            await user.click(await screen.findByRole('button', { name: 'Hủy' }));

            expect(await screen.findByText(/Đã hủy, không có gì thay đổi/)).toBeInTheDocument();
            expect(receiptLotApi.updateReceiptLotStatus).not.toHaveBeenCalled();
            expect(aiApi.reportActionOutcome).toHaveBeenCalledWith('w1', 'cancelled', null);
        });

        it('hiện lỗi khi backend từ chối', async () => {
            aiApi.streamChat.mockImplementation(emit(lotAction, ['done', { messageId: 1 }]));
            aiApi.reportActionOutcome.mockResolvedValue(undefined);
            receiptLotApi.updateReceiptLotStatus.mockRejectedValue({ response: { data: { message: 'Lot is Done' } } });

            const user = await askAsManager();
            await user.click(await screen.findByRole('button', { name: 'Xác nhận' }));

            expect(await screen.findByRole('alert')).toHaveTextContent('Không cập nhật được. Lot is Done');
            expect(aiApi.reportActionOutcome).toHaveBeenCalledWith('w1', 'failed', 'Lot is Done');
        });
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
