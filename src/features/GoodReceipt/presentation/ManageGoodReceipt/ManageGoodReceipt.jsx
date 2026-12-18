import React, { useEffect, useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import SelectContainer from '../../../../common/components/Selection/SelectContainer';
import Select from '../../../../common/components/Selection/Select';
import { lotStatusChangeData } from '../../../../app/mockData/LotStatusData.js';
import inventoryReceiptEntryApi from '../../../../api/inventoryReceiptEntryApi.js';
import wareHouseApi from '../../../../api/wareHouseApi.js';
import { ClipLoader} from 'react-spinners';
import ReceiptProgress from '../Progress/ReceiptProgress';
import receiptLotApi from '../../../../api/receiptLotApi.js';
import { toast } from "react-toastify"; // Import toast for notifications
import "react-toastify/dist/ReactToastify.css";
import Pagination from '../../../../common/components/Pagination/Pagination.jsx';
import { AiOutlineDownload, AiOutlineSearch } from 'react-icons/ai';
import styles from '../../../../common/components/ManagePage/ManagePage.module.scss';
import { exportReceiptEntriesToExcel } from '../../utils/exportReceiptEntriesExcel.js';
import useTranslation from '../../../../common/hooks/useTranslation';
import { formatDate } from '../../../../common/i18n/format';

const PERIOD_OPTIONS = [
  { value: 'today', labelKey: 'receipt.periodToday' },
  { value: 'week', labelKey: 'receipt.periodWeek' },
  { value: 'month', labelKey: 'receipt.periodMonth' },
  { value: 'year', labelKey: 'receipt.periodYear' },
  { value: 'all', labelKey: 'receipt.periodAll' },
];

// Khoảng thời gian (fromDate -> toDate) tương ứng với lựa chọn period, gửi lên
// backend để lọc dữ liệu ngay tại nguồn thay vì tải hết rồi lọc ở client.
// "all" lấy mốc bắt đầu rất xa trong quá khứ để lấy toàn bộ dữ liệu.
const getDateRange = (period) => {
  const toDate = new Date();
  toDate.setHours(23, 59, 59, 999);
  const fromDate = new Date();
  fromDate.setHours(0, 0, 0, 0);
  if (period === 'all') fromDate.setFullYear(2000, 0, 1);
  if (period === 'week') fromDate.setDate(fromDate.getDate() - 6);
  if (period === 'month') fromDate.setDate(fromDate.getDate() - 29);
  if (period === 'year') fromDate.setDate(fromDate.getDate() - 364);
  return { fromDate, toDate };
};

const PAGE_SIZE = 5;

const ManageGoodReceipt = () => {
  const { t, lang } = useTranslation();
  // Filters can come from the URL (set by the AI assistant); the parent remounts this screen when they change
  const [searchParams] = useSearchParams();

  const [receiptEntries, setReceiptEntries] = useState([]);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);
  const [warehouses, setWarehouses] = useState([]);
  const [warehouseFilter, setWarehouseFilter] = useState(() => searchParams.get('warehouse') || '');
  // Một số kho hàng trùng tên (do mở rộng thêm kho mới), nên chỉ hiển thị mỗi tên 1 lần trên bộ lọc
  const uniqueWarehouseNames = useMemo(
    () => Array.from(new Set(warehouses.map(w => w.warehouseName))),
    [warehouses]
  );
  const [searchTerm, setSearchTerm] = useState(() => searchParams.get('lot') || '');
  // Từ khóa thực sự dùng để gọi API — chỉ cập nhật khi người dùng bấm nút "Tìm kiếm"
  // (hoặc Enter), tránh gọi API GetReceiptEntriesByLotNumber liên tục theo từng ký tự gõ.
  const [appliedSearchTerm, setAppliedSearchTerm] = useState(() => (searchParams.get('lot') || '').trim());
  const [period, setPeriod] = useState(() => {
    const value = searchParams.get('period');
    return PERIOD_OPTIONS.some((option) => option.value === value) ? value : 'today';
  });
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);

  const handleSearch = () => setAppliedSearchTerm(searchTerm.trim());
  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter') handleSearch();
  };

  // Xuất TOÀN BỘ lô hàng khớp bộ lọc hiện tại (không chỉ trang đang xem) ra file .xlsx.
  const handleExportExcel = async () => {
    if (totalItems === 0 || loading) return;
    setExporting(true);
    try {
      let rows;
      if (appliedSearchTerm) {
        // Nhánh tìm kiếm: 2 API không phân trang, gộp + dedupe như logic tải bảng
        const [byLotNumber, byMaterialName] = await Promise.all([
          inventoryReceiptEntryApi.getReceiptEntriesByLotNumber(appliedSearchTerm, undefined, warehouseFilter || undefined),
          inventoryReceiptEntryApi.getReceiptEntriesByLotNumber(undefined, appliedSearchTerm, warehouseFilter || undefined),
        ]);
        const merged = [...(byLotNumber.results || []), ...(byMaterialName.results || [])];
        rows = Array.from(new Map(merged.map(item => [item.inventoryReceiptEntryId, item])).values());
      } else {
        // Nhánh khoảng thời gian: gọi KHÔNG kèm pageNumber/pageSize -> backend trả full
        const { fromDate, toDate } = getDateRange(period);
        const response = await inventoryReceiptEntryApi.getReceiptEntriesNotPendingByDate(
          fromDate.toISOString(), toDate.toISOString(), warehouseFilter || undefined, undefined, undefined
        );
        rows = response.results || [];
        // Phòng hờ: nếu backend vẫn cắt trang -> gom nốt các trang còn lại
        if (rows.length < (response.totalItems || 0)) {
          const totalPages = Math.ceil((response.totalItems || 0) / PAGE_SIZE);
          const pages = await Promise.all(
            Array.from({ length: totalPages }, (_, i) =>
              inventoryReceiptEntryApi.getReceiptEntriesNotPendingByDate(
                fromDate.toISOString(), toDate.toISOString(), warehouseFilter || undefined, i + 1, PAGE_SIZE
              )
            )
          );
          rows = pages.flatMap(r => r.results || []);
        }
      }

      if (!rows.length) {
        toast.info(t('receipt.noLotToExport'), { position: 'top-right', autoClose: 3000 });
        return;
      }

      const p2 = (x) => String(x).padStart(2, '0');
      const n = new Date();
      const stamp = `${n.getFullYear()}${p2(n.getMonth() + 1)}${p2(n.getDate())}_${p2(n.getHours())}${p2(n.getMinutes())}`;
      const periodOpt = PERIOD_OPTIONS.find(o => o.value === period);
      const scope = appliedSearchTerm
        ? t('receipt.exportScopeSearch')
        : (periodOpt ? t(periodOpt.labelKey) : period);
      const whPart = warehouseFilter ? `_${warehouseFilter}` : '';
      const filename = `Lo_nhap_kho_${scope}${whPart}_${stamp}.xlsx`.replace(/\s+/g, '_');

      await exportReceiptEntriesToExcel(rows, filename, lang);
      toast.success(t('receipt.exportedLots', { count: rows.length }), { position: 'top-right', autoClose: 3000 });
    } catch (error) {
      console.error('Export excel error:', error);
      toast.error(t('receipt.exportFailRetry'), { position: 'top-right', autoClose: 3000 });
    } finally {
      setExporting(false);
    }
  };

  // Đổi bộ lọc (kho hàng/khoảng thời gian/từ khóa đã áp dụng) -> quay về trang 1
  useEffect(() => {
    setPage(1);
  }, [period, warehouseFilter, appliedSearchTerm]);

  useEffect(() => {
    const GetApi = async() => {
      try {
        setLoading(true);

        if (appliedSearchTerm) {
          // 2 API GetReceiptEntriesByLotNumber không có fromDate/toDate, và lotNumber/materialName
          // kết hợp là AND — nên gọi song song 2 lượt (khớp lotNumber HOẶC materialName) rồi gộp lại
          // để giữ đúng hành vi "Tìm mã lô / tên sản phẩm" (khớp 1 trong 2 trường) như trước đây.
          // Vì không có pageNumber/pageSize ở đây, tải toàn bộ 2 tập kết quả rồi tự phân trang ở client.
          const [byLotNumber, byMaterialName] = await Promise.all([
            inventoryReceiptEntryApi.getReceiptEntriesByLotNumber(appliedSearchTerm, undefined, warehouseFilter || undefined),
            inventoryReceiptEntryApi.getReceiptEntriesByLotNumber(undefined, appliedSearchTerm, warehouseFilter || undefined),
          ]);
          const merged = [...(byLotNumber.results || []), ...(byMaterialName.results || [])];
          const deduped = Array.from(new Map(merged.map(item => [item.inventoryReceiptEntryId, item])).values());
          setTotalItems(deduped.length);
          setReceiptEntries(deduped.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE));
        } else {
          const { fromDate, toDate } = getDateRange(period);
          const response = await inventoryReceiptEntryApi.getReceiptEntriesNotPendingByDate(
            fromDate.toISOString(), toDate.toISOString(), warehouseFilter || undefined, page, PAGE_SIZE
          );
          setTotalItems(response.totalItems || 0);
          setReceiptEntries(response.results || []);
        }
      } catch (error) {
        console.error("Error fetching receipt entries:", error);
      } finally {
        setLoading(false);
      }
    };

    GetApi();
  },[period, warehouseFilter, appliedSearchTerm, page])

  useEffect(() => {
    const fetchWarehouses = async () => {
      try {
        const wareHouseList = await wareHouseApi.getAllWarehouseNameId();
        setWarehouses(wareHouseList);
      } catch (error) {
        console.error("Error fetching warehouse data:", error);
      }
    };

    fetchWarehouses();
  }, []);

  const LoadingSpinner = () => (
    <div className={styles.state}>
      <ClipLoader color="var(--color-teal)" size={40} speedMultiplier={0.8} />
      <div>{t('receipt.loadingData')}</div>
    </div>
  );

  const handleStatusChange = async (itemId, newStatus) => {
    try {
      // Find the receipt entry to check its current status
      const entryToUpdate = receiptEntries.find(entry => entry.receiptLot.receiptLotId === itemId);

      // If the status is already Done, don't allow changing it
      if (entryToUpdate && entryToUpdate.receiptLot.receiptLotStatus === "Done") {
        console.log("Cannot modify completed receipt lots");
        return false;
      }

      // Find the reverse mapping for the new status (from UI display status to backend status)
      const reversedStatus = Object.keys(lotStatusChangeData).find(
        key => lotStatusChangeData[key] === newStatus
      );

      if (!reversedStatus) {
        console.error("Invalid status mapping");
        return false;
      }

      const updateReceiptLotStatus = {
        receiptLotId: itemId,
        receiptLotStatus: reversedStatus
      }
      console.log(updateReceiptLotStatus)
      // Make API call to update the status
      const success = await receiptLotApi.updateReceiptLotStatus(updateReceiptLotStatus);

      // Backend có thể trả về false (từ chối do vi phạm điều kiện nghiệp vụ) mà không ném lỗi HTTP,
      // nên phải kiểm tra giá trị trả về trước khi coi là thành công, nếu không UI sẽ hiển thị
      // sai trạng thái "lạc quan" trong khi backend chưa thực sự lưu.
      if (success === false) {
        toast.error(t('receipt.statusUpdateRejected'), {
          position: "top-right",
          autoClose: 3000,
          hideProgressBar: false,
          closeOnClick: true,
          pauseOnHover: true,
          draggable: true,
          progress: undefined,
        });
        return false;
      }

      // Update local state
      setReceiptEntries(entries => entries.map(entry => {
        if (entry.receiptLot.receiptLotId === itemId) {
          return {
            ...entry,
            receiptLot: {
              ...entry.receiptLot,
              receiptLotStatus: reversedStatus
            }
          };
        }
        return entry;
      }));
      toast.success(t('receipt.statusUpdateOk'), {
        position: "top-right",
        autoClose: 3000,
        hideProgressBar: false,
        closeOnClick: true,
        pauseOnHover: true,
        draggable: true,
        progress: undefined,
      });
      return true;
    } catch (error) {
      console.error("Error updating receipt lot status:", error);
      toast.error(t('receipt.statusUpdateFail'), {
        position: "top-right",
        autoClose: 3000,
        hideProgressBar: false,
        closeOnClick: true,
        pauseOnHover: true,
        draggable: true,
        progress: undefined,
      });
      return false;
    }
  };

  return (
    <div className={styles.page}>
      <section className={styles.panel}>
        <div className={styles.head}>
          <h2 className={styles.title}>{t('receipt.lotInfoTitle')}</h2>
          <div className={styles.headEnd}>
            <div className={styles.segmented} role="group">
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  type="button"
                  key={opt.value}
                  aria-pressed={period === opt.value}
                  onClick={() => setPeriod(opt.value)}
                >
                  {t(opt.labelKey)}
                </button>
              ))}
            </div>
            <span className={styles.count}>{t('receipt.lotCount', { count: totalItems })}</span>
            <button
              type="button"
              className={styles.ghostBtn}
              onClick={handleExportExcel}
              disabled={exporting || loading || totalItems === 0}
            >
              <AiOutlineDownload size={16} /> {exporting ? t('receipt.exporting') : t('receipt.exportExcel')}
            </button>
          </div>
        </div>

        <div className={styles.toolbar}>
          <div className={styles.selectWrap}>
            <SelectContainer>
              <Select
                value={warehouseFilter}
                onChange={(e) => setWarehouseFilter(e.target.value)}
                placeholder={t('receipt.allWarehouses')}
              >
                <option value="">{t('receipt.allWarehouses')}</option>
                {uniqueWarehouseNames.map((warehouseName, index) => (
                  <option key={`filter-warehouse-${index}`} value={warehouseName}>
                    {warehouseName}
                  </option>
                ))}
              </Select>
            </SelectContainer>
          </div>
          <div className={styles.searchBox}>
            <AiOutlineSearch size={18} aria-hidden="true" />
            <input
              type="text"
              placeholder={t('receipt.searchLotOrProduct')}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={handleSearchKeyDown}
            />
          </div>
          <button type="button" className={styles.primary} onClick={handleSearch}>
            {t('common.search')}
          </button>
        </div>

        <div className={styles.tableScroll}>
          {loading ? (
            <LoadingSpinner />
          ) : receiptEntries.length > 0 ? (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={styles.colNo}>{t('receipt.colNo')}</th>
                  <th>{t('receipt.colProductName')}</th>
                  <th>{t('receipt.colProductId')}</th>
                  <th>{t('receipt.colLotOrPo')}</th>
                  <th className={styles.num}>{t('receipt.colReceiptQtyManage')}</th>
                  <th>{t('receipt.colReceiptDate')}</th>
                  <th>{t('receipt.colWarehouse')}</th>
                  <th>{t('receipt.colProgress')}</th>
                </tr>
              </thead>
              <tbody>
                {receiptEntries.map((item, index) => (
                  <tr key={item.inventoryReceiptEntryId || index}>
                    <td data-label={t('receipt.colNo')} className={styles.colNo}>{(page - 1) * PAGE_SIZE + index + 1}</td>
                    <td data-label={t('receipt.colProductName')}>{item.materialName}</td>
                    <td data-label={t('receipt.colProductId')}>{item.materialId}</td>
                    <td data-label={t('receipt.colLotOrPo')}>{item.lotNumber}</td>
                    <td data-label={t('receipt.colReceiptQtyManage')} className={styles.num}>{item.receiptLot?.importedQuantity}</td>
                    <td data-label={t('receipt.colReceiptDate')}>{formatDate(item.receiptDate, lang)}</td>
                    <td data-label={t('receipt.colWarehouse')}>{item.warehouseName}</td>
                    <td data-label={t('receipt.colProgress')}>
                      {item.receiptLot && (
                        <ReceiptProgress
                          item={{
                            id: item.receiptLot.receiptLotId,
                            status: lotStatusChangeData[item.receiptLot.receiptLotStatus]
                          }}
                          handleStatusChange={handleStatusChange}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className={styles.state}>
              {warehouseFilter || appliedSearchTerm ? t('receipt.noMatchingLot') : t('receipt.noDataInPeriod')}
            </div>
          )}
        </div>

        {!loading && (
          <div className={styles.pager}>
            <Pagination
              currentPage={page}
              totalItems={totalItems}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
              itemLabel={t('receipt.itemLabelLot')}
            />
          </div>
        )}
      </section>
    </div>
  );
};

export default ManageGoodReceipt;
