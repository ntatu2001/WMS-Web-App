import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../../../test/test-utils';
import aiApi from '../../../../api/aiApi';
import AiDocuments from './AiDocuments';

vi.mock('../../../../api/aiApi', () => ({
    default: {
        listDocuments: vi.fn(),
        uploadDocument: vi.fn(),
        reindexDocument: vi.fn(),
        deleteDocument: vi.fn(),
    },
}));

const doc = { id: 'd1', title: 'Quy trình kiểm kê', filename: 'kiem-ke.md', status: 'ready', error: null };

describe('AiDocuments', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        aiApi.listDocuments.mockResolvedValue([doc]);
    });

    it('chỉ xoá sau khi xác nhận', async () => {
        const user = userEvent.setup();
        aiApi.deleteDocument.mockResolvedValue(undefined);
        renderWithProviders(<AiDocuments />);

        await user.click(await screen.findByRole('button', { name: 'Xóa' }));
        expect(aiApi.deleteDocument).not.toHaveBeenCalled();

        await user.click(screen.getByRole('button', { name: 'Xác nhận' }));
        await waitFor(() => expect(aiApi.deleteDocument).toHaveBeenCalledWith('d1'));
    });

    it('tải file lên rồi nạp lại danh sách', async () => {
        const user = userEvent.setup();
        aiApi.uploadDocument.mockResolvedValue({ id: 'd2', skipped: false });
        renderWithProviders(<AiDocuments />);
        await screen.findByText('Quy trình kiểm kê');

        const file = new File(['# A'], 'a.md', { type: 'text/markdown' });
        await user.upload(screen.getByLabelText('Chọn file'), file);
        await user.click(screen.getByRole('button', { name: 'Tải lên' }));

        await waitFor(() => expect(aiApi.uploadDocument).toHaveBeenCalledWith(file, ''));
        expect(aiApi.listDocuments).toHaveBeenCalledTimes(2);
    });
});
