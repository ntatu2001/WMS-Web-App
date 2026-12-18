import { test, expect } from '@playwright/test';
import { mockJson } from './fixtures/mockApi.js';
import { loginAs } from './fixtures/auth.js';

// Kiểm tra giao diện responsive. Dữ liệu danh sách được mock đủ để bảng/thẻ render; các
// endpoint khác trả mảng rỗng. Chạy ở khổ điện thoại (375px) và desktop (1280px) để chắc
// rằng việc đổi sang dạng thẻ/drawer không làm hỏng giao diện máy tính.
const MOBILE = { width: 375, height: 800 };
const DESKTOP = { width: 1280, height: 800 };

const ENTRIES = Array.from({ length: 3 }, (_, i) => ({
  inventoryReceiptEntryId: `E${i}`,
  materialName: `Thép tấm loại ${i + 1}`,
  materialId: `MAT-00${i}`,
  lotNumber: `LOT-2026-${i}`,
  receiptDate: '2026-12-10T08:00:00Z',
  warehouseName: 'Kho nguyên liệu A',
  receiptLot: { receiptLotId: `L${i}`, importedQuantity: 100 + i, receiptLotStatus: 'Đang xử lý' },
}));

async function mockCommon(page) {
  // Đăng ký catch-all trước; route đăng ký sau được ưu tiên nên các mock cụ thể ghi đè nó.
  await page.route(/\/api\/(?!Auth)/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route(/\/ai\//, (route) => route.fulfill({ status: 404, body: '' }));
  await mockJson(page, '**/InventoryReceiptEntry/GetReceiptEntriesNotPendingByDate**', {
    results: ENTRIES,
    totalItems: ENTRIES.length,
  });
}

const documentOverflow = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe('Responsive — điện thoại (375px)', () => {
  test.use({ viewport: MOBILE, hasTouch: true });

  test.beforeEach(async ({ page }) => {
    await mockCommon(page);
  });

  test('menu là drawer: ẩn mặc định, mở bằng nút ☰, tự đóng khi chuyển trang', async ({ page }) => {
    await loginAs(page, { roles: ['Admin'], targetPath: '/goodreceipt?tab=manage' });

    const nav = page.getByRole('navigation');
    // visibility:hidden -> không thấy và cũng không nhận focus bàn phím
    await expect(nav).toBeHidden();

    await page.getByRole('button', { name: 'Mở menu' }).click();
    await expect(nav).toBeVisible();

    await nav.getByText('Xuất kho', { exact: true }).click();
    await expect(page).toHaveURL(/\/goodissue/);
    await expect(nav).toBeHidden();
  });

  test('danh sách quản lý nhập kho hiển thị dạng thẻ có nhãn, không cuộn ngang', async ({ page }) => {
    await loginAs(page, { roles: ['Admin'], targetPath: '/goodreceipt?tab=manage' });

    const main = page.getByRole('main');
    const firstCard = main.locator('tbody tr').first();
    await expect(firstCard).toBeVisible();
    await expect(firstCard.locator('td')).toHaveCount(8);

    // Tiêu đề cột bị ẩn về mặt thị giác; mỗi ô mang nhãn của cột và tên sản phẩm đọc được
    await expect(firstCard.locator('td[data-label="Tên sản phẩm"]')).toHaveText('Thép tấm loại 1');
    await expect(firstCard.locator('td[data-label="Kho hàng"]')).toHaveText('Kho nguyên liệu A');
    const display = await firstCard.locator('td').nth(1).evaluate((el) => getComputedStyle(el).display);
    expect(display).toBe('flex');

    expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
  });

  test('bộ lọc Danh mục: ô chọn chiếm trọn hàng thay vì bị bóp nhỏ', async ({ page }) => {
    await loginAs(page, { roles: ['Admin'], targetPath: '/catalogue' });

    const searchBar = page.getByRole('main').locator('[class*="searchBar"]').first();
    await expect(searchBar).toBeVisible();
    const select = searchBar.locator('> div').first();
    const barWidth = (await searchBar.boundingBox()).width;
    const selectWidth = (await select.boundingBox()).width;
    expect(selectWidth).toBeGreaterThan(barWidth * 0.9);
  });

  test('ô nhập đủ 16px để iOS không tự phóng to khi focus', async ({ page }) => {
    await loginAs(page, { roles: ['Admin'], targetPath: '/goodreceipt?tab=manage' });

    const search = page.getByPlaceholder('Tìm mã lô / tên sản phẩm');
    await expect(search).toBeVisible();
    const size = await search.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(size).toBeGreaterThanOrEqual(16);
  });

  for (const [name, path] of [
    ['Dashboard', '/dashboard'],
    ['Tạo phiếu nhập', '/goodreceipt?tab=create'],
    ['Tạo phiếu xuất', '/goodissue?tab=create'],
    ['Kiểm kê', '/inventory'],
    ['Lịch sử', '/history'],
    ['Danh mục', '/catalogue'],
  ]) {
    test(`${name}: trang không bị tràn ngang`, async ({ page }) => {
      await loginAs(page, { roles: ['Admin'], employeeId: 1, targetPath: path });
      await expect(page.getByRole('main')).toBeVisible();
      await page.waitForTimeout(500);
      expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
    });
  }
});

test.describe('Responsive — desktop (1280px) giữ nguyên bố cục', () => {
  test.use({ viewport: DESKTOP });

  test('sidebar luôn hiện, không có nút ☰, bảng giữ dạng bảng', async ({ page }) => {
    await mockCommon(page);
    await loginAs(page, { roles: ['Admin'], targetPath: '/goodreceipt?tab=manage' });

    await expect(page.getByRole('navigation')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mở menu' })).toHaveCount(0);

    const main = page.getByRole('main');
    await expect(main.getByRole('columnheader', { name: 'Tên sản phẩm' })).toBeVisible();
    const display = await main.locator('tbody td').nth(1).evaluate((el) => getComputedStyle(el).display);
    expect(display).toBe('table-cell');
  });
});
