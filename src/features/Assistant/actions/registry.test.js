import { describe, it, expect, vi } from 'vitest';
import { runUiAction } from './registry';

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
});
