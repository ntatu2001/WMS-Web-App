import React, { useEffect, useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import SelectContainer from '../../../../common/components/Selection/SelectContainer';
import Select from '../../../../common/components/Selection/Select';
import { lotStatusChangeData } from '../../../../app/mockData/LotStatusData.js';
import inventoryIssueEntryApi from '../../../../api/inventoryIssueEntryApi.js';
import wareHouseApi from '../../../../api/wareHouseApi.js';
import { ClipLoader} from 'react-spinners';
import IssueProgress from '../Progress/IssueProgress';
import issueLotApi from '../../../../api/issueLotApi.js';
import { toast } from "react-toastify"; // Import toast for notifications
import "react-toastify/dist/ReactToastify.css";
import Pagination from '../../../../common/components/Pagination/Pagination.jsx';
import { AiOutlineDownload, AiOutlineSearch } from 'react-icons/ai';
import styles from '../../../../common/components/ManagePage/ManagePage.module.scss';
import { exportIssueEntriesToExcel } from '../../utils/exportIssueEntriesExcel.js';
import useTranslation from '../../../../common/hooks/useTranslation';
import { formatDate } from '../../../../common/i18n/format';

const PERIOD_OPTIONS = [
  { value: 'today', labelKey: 'issue.periodToday' },
  { value: 'week', labelKey: 'issue.periodWeek' },
  { value: 'month', labelKey: 'issue.periodMonth' },
  { value: 'year', labelKey: 'issue.periodYear' },
  { value: 'all', labelKey: 'issue.periodAll' },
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

const ManageGoodIssue = () => {
  const { t, lang } = useTranslation();
  // Filters can come from the URL (set by the AI assistant); the parent remounts this screen when they change
  const [searchParams] = useSearchParams();
  const [issueEntries, setIssueEntries] = useState([]);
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
  // (hoặc Enter), tránh gọi API GetIssueEntriesByLotNumber liên tục theo từng ký tự gõ.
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
          inventoryIssueEntryApi.getIssueEntriesByLotNumber(appliedSearchTerm, undefined, warehouseFilter || undefined),
          inventoryIssueEntryApi.getIssueEntriesByLotNumber(undefined, appliedSearchTerm, warehouseFilter || undefined),
        ]);
        const merged = [...(byLotNumber.results || []), ...(byMaterialName.results || [])];
        rows = Array.from(new Map(merged.map(item => [item.inventoryIssueEntryId, item])).values());
      } else {
        // Nhánh khoảng thời gian: gọi KHÔNG kèm pageNumber/pageSize -> backend trả full
        const { fromDate, toDate } = getDateRange(period);
        const response = await inventoryIssueEntryApi.getIssueEntriesNotPendingByDate(
          fromDate.toISOString(), toDate.toISOString(), warehouseFilter || undefined, undefined, undefined
        );
        rows = response.results || [];
        // Phòng hờ: nếu backend vẫn cắt trang -> gom nốt các trang còn lại
        if (rows.length < (response.totalItems || 0)) {
          const totalPages = Math.ceil((response.totalItems || 0) / PAGE_SIZE);
          const pages = await Promise.all(
            Array.from({ length: totalPages }, (_, i) =>
              inventoryIssueEntryApi.getIssueEntriesNotPendingByDate(
                fromDate.toISOString(), toDate.toISOString(), warehouseFilter || undefined, i + 1, PAGE_SIZE
              )
            )
          );
          rows = pages.flatMap(r => r.results || []);
        }
      }

      if (!rows.length) {
        toast.info(t('issue.noLotToExport'), { position: 'top-right', autoClose: 3000 });
        return;
      }

      const p2 = (x) => String(x).padStart(2, '0');
      const n = new Date();
      const stamp = `${n.getFullYear()}${p2(n.getMonth() + 1)}${p2(n.getDate())}_${p2(n.getHours())}${p2(n.getMinutes())}`;
      const periodOpt = PERIOD_OPTIONS.find(o => o.value === period);
      const scope = appliedSearchTerm
        ? t('issue.exportScopeSearch')
        : (periodOpt ? t(periodOpt.labelKey) : period);
      const whPart = warehouseFilter ? `_${warehouseFilter}` : '';
      const filename = `Lo_xuat_kho_${scope}${whPart}_${stamp}.xlsx`.replace(/\s+/g, '_');

      await exportIssueEntriesToExcel(rows, filename, lang);
      toast.success(t('issue.exportedLots', { count: rows.length }), { position: 'top-right', autoClose: 3000 });
    } catch (error) {
      console.error('Export excel error:', error);
      toast.error(t('issue.exportFailRetry'), { position: 'top-right', autoClose: 3000 });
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
          // 2 API GetIssueEntriesByLotNumber không có fromDate/toDate, và lotNumber/materialName
          // kết hợp là AND — nên gọi song song 2 lượt (khớp lotNumber HOẶC materialName) rồi gộp lại
          // để giữ đúng hành vi "Tìm mã lô / tên sản phẩm" (khớp 1 trong 2 trường) như trước đây.
          // Vì không có pageNumber/pageSize ở đây, tải toàn bộ 2 tập kết quả rồi tự phân trang ở client.
          const [byLotNumber, byMaterialName] = await Promise.all([
            inventoryIssueEntryApi.getIssueEntriesByLotNumber(appliedSearchTerm, undefined, warehouseFilter || undefined),
            inventoryIssueEntryApi.getIssueEntriesByLotNumber(undefined, appliedSearchTerm, warehouseFilter || undefined),
          ]);
          const merged = [...(byLotNumber.results || []), ...(byMaterialName.results || [])];
          const deduped = Array.from(new Map(merged.map(item => [item.inventoryIssueEntryId, item])).values());
          setTotalItems(deduped.length);
          setIssueEntries(deduped.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE));
        } else {
          const { fromDate, toDate } = getDateRange(period);
          const response = await inventoryIssueEntryApi.getIssueEntriesNotPendingByDate(
            fromDate.toISOString(), toDate.toISOString(), warehouseFilter || undefined, page, PAGE_SIZE
          );
          setTotalItems(response.totalItems || 0);
          setIssueEntries(response.results || []);
        }
      } catch (error) {
        console.error("Error fetching issue entries:", error);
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
      <div>{t('issue.loadingData')}</div>
    </div>
  );

  const handleStatusChange = async (itemId, newStatus) => {
    try {

      // Find the reverse mapping for the new status (from UI display status to backend status)
      const reversedStatus = Object.keys(lotStatusChangeData).find(
          key => lotStatusChangeData[key] === newStatus
      );

      if (!reversedStatus) {
            console.error("Invalid status mapping");
      return false;
      }
      // Find the issue entry to check its current status
      const entryToUpdate = issueEntries.find(entry => entry.issueLot?.issueLotId === itemId);
      // If the status is already Done, don't allow changing it
      if (entryToUpdate && entryToUpdate.issueLot.issueLotStatus === "Done") {
        console.log("Cannot modify completed issue lots");
        return false;
      }

      const updateIssueLotStatus = {
        issueLotId: itemId,
        issueLotStatus: reversedStatus
      }
      // Make API call to update the status
      const success = await issueLotApi.updateIssueLotStatus(updateIssueLotStatus);

      // Backend có thể trả về false (từ chối do vi phạm điều kiện nghiệp vụ) mà không ném lỗi HTTP,
      // nên phải kiểm tra giá trị trả về trước khi coi là thành công.
      if (success === false) {
        toast.error(t('issue.statusUpdateRejected'), {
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
      setIssueEntries(entries => entries.map(entry => {
        if (entry.issueLot?.issueLotId === itemId) {
          return {
            ...entry,
            issueLot: {
              ...entry.issueLot,
              issueLotStatus: reversedStatus
            }
          };
        }
        return entry;
      }));
      toast.success(t('issue.statusUpdateOk'), {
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
      console.error("Error updating issue lot status:", error);
      toast.error(t('issue.statusUpdateFail'), {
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
          <h2 className={styles.title}>{t('issue.lotInfoTitle')}</h2>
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
            <span className={styles.count}>{t('issue.lotCount', { count: totalItems })}</span>
            <button
              type="button"
              className={styles.ghostBtn}
              onClick={handleExportExcel}
              disabled={exporting || loading || totalItems === 0}
            >
              <AiOutlineDownload size={16} /> {exporting ? t('issue.exporting') : t('issue.exportExcel')}
            </button>
          </div>
        </div>

        <div className={styles.toolbar}>
          <div className={styles.selectWrap}>
            <SelectContainer>
              <Select
                value={warehouseFilter}
                onChange={(e) => setWarehouseFilter(e.target.value)}
                placeholder={t('issue.allWarehouses')}
              >
                <option value="">{t('issue.allWarehouses')}</option>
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
              placeholder={t('issue.searchLotOrProduct')}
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
          ) : issueEntries.length > 0 ? (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={styles.colNo}>{t('issue.colNo')}</th>
                  <th>{t('issue.colProductName')}</th>
                  <th>{t('issue.colProductId')}</th>
                  <th>{t('issue.colLotOrPo')}</th>
                  <th className={styles.num}>{t('issue.colIssueQtyManage')}</th>
                  <th>{t('issue.colIssueDate')}</th>
                  <th>{t('issue.colWarehouse')}</th>
                  <th>{t('issue.colProgress')}</th>
                </tr>
              </thead>
              <tbody>
                {issueEntries.map((item, index) => (
                  <tr key={item.inventoryIssueEntryId || index}>
                    <td data-label={t('issue.colNo')} className={styles.colNo}>{(page - 1) * PAGE_SIZE + index + 1}</td>
                    <td data-label={t('issue.colProductName')}>{item.materialName}</td>
                    <td data-label={t('issue.colProductId')}>{item.materialId}</td>
                    <td data-label={t('issue.colLotOrPo')}>{item.lotNumber}</td>
                    <td data-label={t('issue.colIssueQtyManage')} className={styles.num}>{item.issueLot?.requestedQuantity}</td>
                    <td data-label={t('issue.colIssueDate')}>{formatDate(item.issueDate, lang)}</td>
                    <td data-label={t('issue.colWarehouse')}>{item.warehouseName}</td>
                    <td data-label={t('issue.colProgress')}>
                      {item.issueLot && (
                        <IssueProgress
                          item={{
                            id: item.issueLot.issueLotId,
                            status: lotStatusChangeData[item.issueLot.issueLotStatus]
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
              {warehouseFilter || appliedSearchTerm ? t('issue.noMatchingLot') : t('issue.noDataInPeriod')}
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
              itemLabel={t('issue.itemLabelLot')}
            />
          </div>
        )}
      </section>
    </div>
  );
};

export default ManageGoodIssue;
