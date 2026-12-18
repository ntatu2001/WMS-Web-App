import { describe, it, expect, vi } from 'vitest';
import receiptLotApi from '../../../api/receiptLotApi';
import issueLotApi from '../../../api/issueLotApi';
import { runUiAction, confirmUiAction } from './registry';
import { setDraft } from '../../../store/slices/aiDraftSlice';

vi.mock('../../../api/receiptLotApi', () => ({ default: { updateReceiptLotStatus: vi.fn() } }));
vi.mock('../../../api/issueLotApi', () => ({ default: { updateIssueLotStatus: vi.fn() } }));

const navigateAction = (path) => ({ id: 'a1', type: 'navigate', version: 1, params: { path } });

describe('runUiAction', () => {
    it('mở màn hình trong danh sách cho phép', () => {
        const navigate = vi.fn();
        expect(runUiAction(navigateAction('/goodreceipt'), { navigate, roles: ['Staff'] })).toBe('done');
        expect(navigate).toHaveBeenCalledWith('/goodreceipt');
    });

    it('từ chối màn hình ngoài quyền của role', () => {
        const navigate = vi.fn();
        expect(runUiAction(navigateAction('/history'), { navigate, roles: ['Staff'] })).toBe('denied');
        expect(navigate).not.toHaveBeenCalled();
    });

    it('bỏ qua đường dẫn lạ, loại action lạ và phiên bản lạ', () => {
        const navigate = vi.fn();
        const context = { navigate, roles: ['Admin'] };
        expect(runUiAction(navigateAction('https://evil.test'), context)).toBe('unsupported');
        expect(runUiAction({ ...navigateAction('/history'), type: 'delete_all' }, context)).toBe('unsupported');
        expect(runUiAction({ ...navigateAction('/history'), version: 2 }, context)).toBe('unsupported');
        expect(navigate).not.toHaveBeenCalled();
    });

    it('áp bộ lọc vào tab quản lý và chỉ cho Manager/Admin', () => {
        const navigate = vi.fn();
        const action = {
            id: 'a2', type: 'apply_filter', version: 1,
            params: { kind: 'receipt', warehouseName: 'Kho NVL & BTP', period: 'month', lotNumber: 'L1' },
        };
        expect(runUiAction(action, { navigate, roles: ['Manager'] })).toBe('done');
        const url = new URL(navigate.mock.calls[0][0], 'http://x');
        expect(url.pathname).toBe('/goodreceipt');
        expect(Object.fromEntries(url.searchParams)).toEqual({
            tab: 'manage', warehouse: 'Kho NVL & BTP', period: 'month', lot: 'L1',
        });

        navigate.mockClear();
        expect(runUiAction(action, { navigate, roles: ['Staff'] })).toBe('denied');
        const badPeriod = { ...action, params: { ...action.params, period: 'forever' } };
        expect(runUiAction(badPeriod, { navigate, roles: ['Admin'] })).toBe('unsupported');
        expect(navigate).not.toHaveBeenCalled();
    });

    it('lưu bản nháp phiếu rồi mở form tạo phiếu, không lưu gì lên server', () => {
        const navigate = vi.fn();
        const dispatch = vi.fn();
        const params = {
            kind: 'issue', warehouseId: 'NVL01', partnerId: 'C1', partnerName: 'Globex',
            lines: [{ materialId: 'M1', materialName: 'Thép', quantity: 3, lotNumber: 'L1' }],
        };
        const action = { id: 'a3', type: 'prefill_issue', version: 1, params };
        expect(runUiAction(action, { navigate, roles: ['Manager'], dispatch })).toBe('done');
        expect(navigate).toHaveBeenCalledWith('/goodissue?tab=create');
        expect(dispatch).toHaveBeenCalledWith(setDraft({
            kind: 'issue', warehouseId: 'NVL01', partnerId: 'C1',
            lines: [{ materialId: 'M1', materialName: 'Thép', quantity: 3, lotNumber: 'L1' }],
        }));
    });

    it('từ chối bản nháp sai dạng hoặc sai loại phiếu', () => {
        const navigate = vi.fn();
        const dispatch = vi.fn();
        const line = { materialId: 'M1', materialName: 'Thép', quantity: 1 };
        const base = { id: 'a4', version: 1, type: 'prefill_receipt' };
        const context = { navigate, roles: ['Manager'], dispatch };
        const wrongKind = { ...base, params: { kind: 'issue', warehouseId: 'W', lines: [line] } };
        const noLines = { ...base, params: { kind: 'receipt', warehouseId: 'W', lines: [] } };
        const badQty = { ...base, params: { kind: 'receipt', warehouseId: 'W', lines: [{ ...line, quantity: -2 }] } };
        for (const action of [wrongKind, noLines, badQty]) {
            expect(runUiAction(action, context)).toBe('unsupported');
        }
        expect(navigate).not.toHaveBeenCalled();
        expect(dispatch).not.toHaveBeenCalled();
    });

    describe('thay đổi cần xác nhận', () => {
        const lotAction = (overrides = {}, flag = false) => ({
            id: 'w1', type: 'update_lot_status', version: 1, requiresConfirmation: flag,
            params: { kind: 'receipt', orderId: 'PN1', lotNumber: 'L1', lotId: 'L1', from: 'InProgress', status: 'Done', ...overrides },
        });

        it('chỉ trả về pending, chưa gọi API nào, bất kể cờ requiresConfirmation', () => {
            const context = { navigate: vi.fn(), roles: ['Manager'], dispatch: vi.fn() };
            expect(runUiAction(lotAction({}, false), context)).toBe('pending');
            expect(receiptLotApi.updateReceiptLotStatus).not.toHaveBeenCalled();
            expect(issueLotApi.updateIssueLotStatus).not.toHaveBeenCalled();
        });

        it('từ chối Staff và tham số sai', () => {
            expect(runUiAction(lotAction(), { roles: ['Staff'] })).toBe('denied');
            expect(runUiAction(lotAction({ status: 'IsBlocked' }), { roles: ['Admin'] })).toBe('unsupported');
            expect(runUiAction(lotAction({ kind: 'transfer' }), { roles: ['Admin'] })).toBe('unsupported');
        });

        it('xác nhận phiếu nhập gọi đúng API của lô nhập', async () => {
            receiptLotApi.updateReceiptLotStatus.mockResolvedValue(true);
            const result = await confirmUiAction(lotAction(), { roles: ['Manager'] });
            expect(result.status).toBe('succeeded');
            expect(receiptLotApi.updateReceiptLotStatus).toHaveBeenCalledWith({ receiptLotId: 'L1', receiptLotStatus: 'Done' });
        });

        it('xác nhận phiếu xuất gọi đúng API của lô xuất', async () => {
            issueLotApi.updateIssueLotStatus.mockResolvedValue(true);
            const action = lotAction({ kind: 'issue', lotId: 'IL9' });
            expect((await confirmUiAction(action, { roles: ['Admin'] })).status).toBe('succeeded');
            expect(issueLotApi.updateIssueLotStatus).toHaveBeenCalledWith({ issueLotId: 'IL9', issueLotStatus: 'Done' });
        });

        it('báo thất bại khi backend từ chối hoặc báo lỗi, và không chạy khi thiếu quyền', async () => {
            receiptLotApi.updateReceiptLotStatus.mockResolvedValueOnce(false);
            expect((await confirmUiAction(lotAction(), { roles: ['Manager'] })).status).toBe('failed');
            receiptLotApi.updateReceiptLotStatus.mockRejectedValueOnce({ response: { data: { message: 'Lot is Done' } } });
            expect(await confirmUiAction(lotAction(), { roles: ['Manager'] })).toEqual({ status: 'failed', detail: 'Lot is Done' });
            receiptLotApi.updateReceiptLotStatus.mockClear();
            expect((await confirmUiAction(lotAction(), { roles: ['Staff'] })).status).toBe('failed');
            expect(receiptLotApi.updateReceiptLotStatus).not.toHaveBeenCalled();
        });
    });
});
