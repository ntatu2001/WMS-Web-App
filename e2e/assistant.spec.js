import { test, expect } from '@playwright/test';
import { loginAs } from './fixtures/auth.js';
import { mockJson } from './fixtures/mockApi.js';

const sse = (...events) => events
    .map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    .join('');

test('hỏi trợ lý và thấy câu trả lời kèm nguồn', async ({ page }) => {
    // API của màn hình nền (đăng ký trước nên các mock cụ thể bên dưới được ưu tiên)
    await mockJson(page, '**/api/**', []);
    await page.route('**/ai/api/v1/chat', (route) => route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: sse(
            ['meta', { conversationId: 'c1' }],
            ['delta', { text: 'Kiểm kê gồm hai bước.' }],
            ['citation', { index: 1, title: 'Quy trình kiểm kê', source: 'doc:1#0', citedText: 'Bước một' }],
            ['done', { messageId: 1 }],
        ),
    }));
    await loginAs(page, { roles: ['Staff'], targetPath: '/goodreceipt' });

    await page.getByRole('button', { name: 'Mở trợ lý' }).click();
    await page.getByRole('textbox', { name: 'Nhập câu hỏi...' }).fill('Kiểm kê thế nào?');
    await page.getByRole('button', { name: 'Gửi' }).click();

    await expect(page.getByText('Kiểm kê gồm hai bước.')).toBeVisible();
    await expect(page.getByText('[1] Quy trình kiểm kê')).toBeVisible();
});

// Mở trợ lý, gửi một câu hỏi; AI service được mock bằng luồng SSE cố định
async function askWithEvents(page, roles, events) {
    await mockJson(page, '**/api/**', []);
    await page.route('**/ai/api/v1/chat', (route) => route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: sse(['meta', { conversationId: 'c1' }], ...events, ['done', { messageId: 1 }]),
    }));
    await loginAs(page, { roles, targetPath: '/goodreceipt' });
    await page.getByRole('button', { name: 'Mở trợ lý' }).click();
    await page.getByRole('textbox', { name: 'Nhập câu hỏi...' }).fill('yêu cầu');
    await page.getByRole('button', { name: 'Gửi' }).click();
}

test('trợ lý mở màn hình theo action navigate', async ({ page }) => {
    await askWithEvents(page, ['Manager'], [
        ['ui_action', { id: 'a1', type: 'navigate', version: 1, params: { path: '/history' } }],
        ['delta', { text: 'Đã mở lịch sử.' }],
    ]);

    await expect(page).toHaveURL(/\/history/);
    await expect(page.getByText('Đã mở màn hình theo yêu cầu.')).toBeVisible();
});

test('Staff không mở được màn hình ngoài quyền qua action', async ({ page }) => {
    await askWithEvents(page, ['Staff'], [
        ['ui_action', { id: 'a1', type: 'navigate', version: 1, params: { path: '/history' } }],
    ]);

    await expect(page.getByText('Tài khoản của bạn không thực hiện được thao tác này.')).toBeVisible();
    await expect(page).toHaveURL(/\/goodreceipt/);
});

test('trợ lý áp bộ lọc vào danh sách phiếu nhập', async ({ page }) => {
    await askWithEvents(page, ['Manager'], [
        ['ui_action', {
            id: 'a2', type: 'apply_filter', version: 1,
            params: { kind: 'receipt', warehouseName: 'Kho A', period: 'month', lotNumber: 'L1' },
        }],
    ]);

    await expect(page).toHaveURL(/\/goodreceipt\?tab=manage&warehouse=Kho\+A&period=month&lot=L1/);
    await expect(page.getByText('Đã áp dụng bộ lọc trong danh sách phiếu.')).toBeVisible();
});

const LOT_ACTION = ['ui_action', {
    id: 'w1', type: 'update_lot_status', version: 1, requiresConfirmation: true,
    params: { kind: 'receipt', orderId: 'PN1', lotNumber: 'L1', lotId: 'L1', from: 'InProgress', status: 'Done' },
}];

test('đổi trạng thái lô: chưa gọi API trước khi bấm Xác nhận', async ({ page }) => {
    let lotCalls = 0;
    await page.route('**/InventoryReceiptLot/UpdateReceiptLotStatus', (route) => {
        lotCalls += 1;
        return route.fulfill({ status: 200, contentType: 'application/json', body: 'true' });
    });
    await page.route('**/ai/api/v1/actions/w1/outcome', (route) => route.fulfill({ status: 204 }));
    await askWithEvents(page, ['Manager'], [LOT_ACTION]);

    await expect(page.getByText(/Đổi trạng thái lô nhập L1 của phiếu PN1/)).toBeVisible();
    expect(lotCalls).toBe(0);

    const lotRequest = page.waitForRequest('**/InventoryReceiptLot/UpdateReceiptLotStatus');
    const outcomeRequest = page.waitForRequest('**/ai/api/v1/actions/w1/outcome');
    await page.getByRole('button', { name: 'Xác nhận' }).click();

    expect((await lotRequest).postDataJSON()).toEqual({ receiptLotId: 'L1', receiptLotStatus: 'Done' });
    expect((await outcomeRequest).postDataJSON()).toMatchObject({ status: 'succeeded' });
    await expect(page.getByText(/Đã cập nhật/)).toBeVisible();
});

test('đổi trạng thái lô: Hủy thì không gọi API', async ({ page }) => {
    let lotCalls = 0;
    await page.route('**/InventoryReceiptLot/UpdateReceiptLotStatus', (route) => {
        lotCalls += 1;
        return route.fulfill({ status: 200, contentType: 'application/json', body: 'true' });
    });
    await page.route('**/ai/api/v1/actions/w1/outcome', (route) => route.fulfill({ status: 204 }));
    await askWithEvents(page, ['Manager'], [LOT_ACTION]);

    await page.getByRole('button', { name: 'Hủy' }).click();

    await expect(page.getByText('Đã hủy, không có gì thay đổi.')).toBeVisible();
    expect(lotCalls).toBe(0);
});

test('Admin xem được màn hình tài liệu', async ({ page }) => {
    await mockJson(page, '**/ai/api/v1/ingestion/documents', [
        { id: 'd1', title: 'Quy trình nhập kho', filename: 'nhap-kho.md', status: 'ready', error: null },
    ]);
    await loginAs(page, { roles: ['Admin'], targetPath: '/setting/documents' });

    await expect(page.getByText('Quy trình nhập kho')).toBeVisible();
});
