import React, { useState } from 'react';
import DateInput from '../../../../common/components/DateInput/DateInput.jsx';
import clsx from 'clsx';
import styles from '../History/HistoryShared.module.scss';
import StatusPill from '../History/StatusPill.jsx';
import InventoryApi from '../../../../api/inventoryApi.js';
import { ClipLoader } from 'react-spinners';
import { AiOutlineFilePdf, AiOutlineSearch } from 'react-icons/ai';
import { SPINNER_COLOR, SPINNER_ON_ACCENT } from '../../../../common/constants/statusColors.js';
import useTranslation from '../../../../common/hooks/useTranslation';
import PdfExportFieldsModal from '../../../../common/components/Modal/PdfExportFieldsModal/PdfExportFieldsModal.jsx';
import { exportStockTakeToPdf } from '../../../LotAdjustment/utils/exportStockTakePdf.js';
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

const noColon = (text) => text.replace(/:$/, '');

const InventoryHistory = () => {
  const { t } = useTranslation();
  const [selectedDate1, setSelectedDate1] = useState(null);
  const [selectedDate2, setSelectedDate2] = useState(null);
  const [searchLotNumber, setSearchLotNumber] = useState('');
  const [listInventoryHistory, setListInventoryHistory] = useState([]);
  const [listInventoryStorage, setListInventoryStorage] = useState([]);
  const [selectedItem, setSelectedItem] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [showPdfModal, setShowPdfModal] = useState(false);

  const mapAdjustmentEntriesToStorageRows = (entries) =>
    entries.flatMap((item, index) => {
      const sublotData = item.stockTakeSubLotDTOs || [];
      if (sublotData.length === 0) {
        return [{
          id: `${index + 1}.1`,
          materialName: item.materialName || "--",
          materialId: item.materialId || "--",
          unitOfMeasure: item.unitOfMeasure || "--",
          locationId: "--",
          previousQuantity: "--",
          realAdjustmentQuantity: "--",
          quantityDifference: "--",
        }];
      }
      return sublotData.map((subItemDetail, subIndex) => ({
        id: `${index + 1}.${subIndex + 1}`,
        materialName: item.materialName || "--",
        materialId: item.materialId || "--",
        unitOfMeasure: item.unitOfMeasure || "--",
        locationId: subItemDetail.locationId || "--",
        previousQuantity: subItemDetail.previousQuantity ?? "--",
        realAdjustmentQuantity: subItemDetail.realAdjustmentQuantity ?? "--",
        quantityDifference: subItemDetail.quantityDifference ?? "--",
      }));
    });

  const handleSearch = async () => {
    const lotNumber = searchLotNumber.trim();

    const toHanoiTime = (date) => {
      const utcDate = new Date(date);
      const hanoiOffset = 7 * 60; // Hanoi is UTC+7
      return new Date(utcDate.getTime() + hanoiOffset * 60 * 1000);
    };

    const startTime =
      selectedDate1 instanceof Date && !isNaN(selectedDate1.getTime())
        ? toHanoiTime(selectedDate1).toISOString()
        : ''; // Convert selectedDate1 to Hanoi timezone
    const endTime =
      selectedDate2 instanceof Date && !isNaN(selectedDate2.getTime())
        ? toHanoiTime(selectedDate2).toISOString()
        : (startTime ? toHanoiTime(new Date()).toISOString() : ''); // Convert current date to Hanoi timezone if needed

    if (!lotNumber && !startTime && !endTime) {
      console.warn('Please enter at least one search criterion.');
      return;
    }

    setIsLoading(true);
    setSelectedItem(null);
    setListInventoryStorage([]);
    try {
      const response = await InventoryApi.getAllAdjustment(lotNumber, startTime, endTime);
      if (Array.isArray(response)) {
        // Chỉ lọc thêm theo adjustmentDate khi người dùng thực sự đã chọn "Từ ngày" —
        // startTime rỗng sẽ tạo ra `new Date('')` (Invalid Date), khiến mọi so sánh
        // đều false và làm mất hết kết quả API trả về.
        const filteredData = startTime
          ? response.filter((item) => toHanoiTime(item.adjustmentDate) >= new Date(startTime))
          : response;
        setListInventoryHistory(filteredData);
      } else {
        setListInventoryHistory([]);
      }
    } catch (error) {
      console.error("Error fetching Issue history:", error.message || error);
      setListInventoryHistory([]);
    } finally {
      setIsLoading(false);
    }
  };

  const selectLot = async (item) => {
    setSelectedItem(item);
    setIsDetailLoading(true);
    try {
      const response = await InventoryApi.getAllAdjustment(item.lotNumber);
      setListInventoryStorage(Array.isArray(response) ? mapAdjustmentEntriesToStorageRows(response) : []);
    } catch (error) {
      console.error("Error fetching adjustment details:", error);
      setListInventoryStorage([]);
    } finally {
      setIsDetailLoading(false);
    }
  };

  const pdfLineItems = listInventoryStorage.map((item) => ({
    id: item.id,
    materialName: item.materialName,
    materialId: item.materialId,
    unitOfMeasure: item.unitOfMeasure,
    quantity: item.realAdjustmentQuantity,
  }));

  const handleExportPdf = async (formValues) => {
    try {
      await exportStockTakeToPdf(selectedItem, listInventoryStorage, formValues);
      toast.success(t('history.pdfExportSuccess'), { position: 'top-right', autoClose: 3000 });
      setShowPdfModal(false);
    } catch (error) {
      console.error('Export stock take PDF error:', error);
      toast.error(t('history.pdfExportFail'), { position: 'top-right', autoClose: 3000 });
    }
  };

  return (
    <div className={styles.layout}>
      {/* Trái: bộ lọc và danh sách lô */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2 className={styles.panelTitle}>{t('history.retrieveInventory')}</h2>
        </div>

        <div className={styles.filters}>
          <div className={clsx(styles.field, styles.fieldWide)}>
            <label className={styles.label}>{t('history.lotOrPo')}</label>
            <div className={styles.searchBox}>
              <AiOutlineSearch size={18} aria-hidden="true" />
              <input
                type="text"
                placeholder={t('history.searchLotOrPo')}
                value={searchLotNumber}
                onChange={(e) => setSearchLotNumber(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              />
            </div>
          </div>

          <div className={clsx(styles.field, styles.fieldWide)}>
            <label className={styles.label}>{t('history.fromDate')}</label>
            <DateInput selectedDate={selectedDate1} onChange={(date) => setSelectedDate1(date || null)} />
          </div>

          <div className={clsx(styles.field, styles.fieldWide)}>
            <label className={styles.label}>{t('history.toDate')}</label>
            <DateInput selectedDate={selectedDate2} onChange={(date) => setSelectedDate2(date || null)} />
          </div>

          <button type="button" className={styles.primary} onClick={handleSearch} disabled={isLoading}>
            {isLoading ? <ClipLoader size={18} color={SPINNER_ON_ACCENT} /> : t('common.search')}
          </button>
        </div>

        <div className={styles.listHead}>
          <h3 className={styles.listTitle}>{t('history.inventoryLotList')}</h3>
          <span className={styles.count}>{listInventoryHistory.length} {t('history.lotUnit')}</span>
        </div>

        <div className={styles.listScroll}>
          {listInventoryHistory.length === 0 ? (
            <div className={styles.emptyState}>{t('history.noInventoryLot')}</div>
          ) : (
            listInventoryHistory.map((item, index) => (
              <button
                type="button"
                key={index}
                className={clsx(styles.lotRow, selectedItem?.lotNumber === item.lotNumber && styles.selected)}
                aria-pressed={selectedItem?.lotNumber === item.lotNumber}
                onClick={() => selectLot(item)}
              >
                <span className={styles.lotTop}>
                  <span className={styles.lotCode}>{item.lotNumber}</span>
                  <StatusPill status={item.lotStatus} t={t} />
                </span>
                <span className={styles.lotMeta}>{[item.adjustmentDate, item.personName].filter(Boolean).join(' · ')}</span>
                <span className={styles.lotMeta}>{item.warehouseName}</span>
              </button>
            ))
          )}
        </div>
      </section>

      {/* Phải: chi tiết lô đã chọn */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2 className={styles.panelTitle}>{t('history.inventoryDetailTitle')}</h2>
          {selectedItem && (
            <div className={styles.headActions}>
              <span className={styles.count}>{t('history.locationsCount', { count: listInventoryStorage.length })}</span>
              <button
                type="button"
                className={styles.pdfBtn}
                onClick={() => setShowPdfModal(true)}
                disabled={isDetailLoading || pdfLineItems.length === 0}
              >
                <AiOutlineFilePdf size={16} /> {t('history.exportPdf')}
              </button>
            </div>
          )}
        </div>

        {!selectedItem ? (
          <div className={styles.emptyDetail}>{t('history.selectLotHint')}</div>
        ) : (
          <>
            <dl className={styles.facts}>
              <div><dt>{noColon(t('history.warehouse'))}</dt><dd>{selectedItem.warehouseName || "--"}</dd></div>
              <div><dt>{noColon(t('history.lotOrPo'))}</dt><dd>{selectedItem.lotNumber || "--"}</dd></div>
              <div><dt>{noColon(t('history.zone'))}</dt><dd>{selectedItem.warehouseID || "--"}</dd></div>
              <div><dt>{noColon(t('history.inventoryEmployee'))}</dt><dd>{selectedItem.personName || "--"}</dd></div>
              <div><dt>{noColon(t('history.performedDate'))}</dt><dd>{selectedItem.adjustmentDate || "--"}</dd></div>
              <div><dt>{noColon(t('history.statusLabel'))}</dt><dd><StatusPill status={selectedItem.lotStatus} t={t} /></dd></div>
            </dl>

            <div className={styles.panelHead}>
              <h3 className={styles.panelTitle}>{t('history.inventoryTable')}</h3>
            </div>

            <div className={styles.tableScroll}>
              {isDetailLoading ? (
                <div className={styles.center}><ClipLoader size={36} color={SPINNER_COLOR} /></div>
              ) : (
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th className={styles.colNo}>{t('history.colNo')}</th>
                      <th>{t('history.colLocation')}</th>
                      <th>{t('history.colProductName')}</th>
                      <th>{t('history.colProductId')}</th>
                      <th>{t('history.colUom')}</th>
                      <th className={styles.num}>{t('history.colOnHand')}</th>
                      <th className={styles.num}>{t('history.colActual')}</th>
                      <th className={styles.num}>{t('history.colDiff')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {listInventoryStorage.map((item, index) => (
                      <tr key={item.id || index}>
                        <td data-label={t('history.colNo')} className={styles.colNo}>{index + 1}</td>
                        <td data-label={t('history.colLocation')}>{item.locationId || "--"}</td>
                        <td data-label={t('history.colProductName')}>{item.materialName || "--"}</td>
                        <td data-label={t('history.colProductId')}>{item.materialId || "--"}</td>
                        <td data-label={t('history.colUom')}>{item.unitOfMeasure || "--"}</td>
                        <td data-label={t('history.colOnHand')} className={styles.num}>{item.previousQuantity ?? "--"}</td>
                        <td data-label={t('history.colActual')} className={styles.num}>{item.realAdjustmentQuantity ?? "--"}</td>
                        <td data-label={t('history.colDiff')} className={styles.num}>{item.quantityDifference ?? "--"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </section>

      <PdfExportFieldsModal
        docType="stocktake"
        isOpen={showPdfModal}
        onClose={() => setShowPdfModal(false)}
        items={pdfLineItems}
        initialPreparerName={selectedItem?.personName}
        onExport={handleExportPdf}
      />
    </div>
  );
};

export default InventoryHistory;
