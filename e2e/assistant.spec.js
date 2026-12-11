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

test('Admin xem được màn hình tài liệu', async ({ page }) => {
    await mockJson(page, '**/ai/api/v1/ingestion/documents', [
        { id: 'd1', title: 'Quy trình nhập kho', filename: 'nhap-kho.md', status: 'ready', error: null },
    ]);
    await loginAs(page, { roles: ['Admin'], targetPath: '/setting/documents' });

    await expect(page.getByText('Quy trình nhập kho')).toBeVisible();
});
