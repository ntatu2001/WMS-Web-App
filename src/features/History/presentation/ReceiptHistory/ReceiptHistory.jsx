import React, { useState, useEffect } from 'react';
import Select from '../../../../common/components/Selection/Select.jsx';
import SelectContainer from '../../../../common/components/Selection/SelectContainer.jsx';
import DateInput from '../../../../common/components/DateInput/DateInput.jsx';
import clsx from 'clsx';
import styles from '../History/HistoryShared.module.scss';
import StatusPill from '../History/StatusPill.jsx';
import ReceiptApi from '../../../../api/ReceiptApi.js';
import supplierApi from '../../../../api/supplierApi.js';
import { ClipLoader } from 'react-spinners';
import { AiOutlineFilePdf, AiOutlineSearch } from 'react-icons/ai';
import { SPINNER_COLOR, SPINNER_ON_ACCENT } from '../../../../common/constants/statusColors.js';
import useTranslation from '../../../../common/hooks/useTranslation';
import PdfExportFieldsModal from '../../../../common/components/Modal/PdfExportFieldsModal/PdfExportFieldsModal.jsx';
import { exportReceiptToPdf } from '../../../GoodReceipt/utils/exportReceiptPdf.js';
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

const noColon = (text) => text.replace(/:$/, '');

const ReceiptHistory = () => {
  const { t } = useTranslation();
  const [selectedDate1, setSelectedDate1] = useState(null);
  const [selectedDate2, setSelectedDate2] = useState(null);
  const [searchLotNumber, setSearchLotNumber] = useState('');
  const [searchSupplierName, setSearchSupplierName] = useState('');
  const [suppliers, setSuppliers] = useState([]);
  const [listReceiptHistory, setListReceiptHistory] = useState([]);
  const [listReceiptStorage, setListReceiptStorage] = useState([]);
  const [selectedItem, setSelectedItem] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [showPdfModal, setShowPdfModal] = useState(false);

  useEffect(() => {
    const fetchSuppliers = async () => {
      try {
        const supplierList = await supplierApi.getAllSupplierNameId();
        setSuppliers(supplierList);
      } catch (error) {
        console.error("Error fetching suppliers:", error);
      }
    };

    fetchSuppliers();
  }, []);

  const mapReceiptEntriesToStorageRows = (entries) =>
    entries.flatMap((item, index) =>
      Array.isArray(item.receiptSubLots)
        ? item.receiptSubLots.map((sub, subIdx) => ({
            id: `${index + 1}.${subIdx + 1}`,
            materialName: item.materialName,
            materialId: item.materialId,
            unitOfMeasure: item.unitOfMeasure,
            warehouseID: item.warehouseID,
            importedQuantity: sub.importedQuantity,
            locationId: sub.locationId,
            lotNumber: item.lotNumber,
          }))
        : []
    );

  const handleSearch = async () => {
    const lotNumber = searchLotNumber.trim();
    const supplierName = searchSupplierName.trim();

    const toHanoiTime = (date) => {
      const utcDate = new Date(date);
      const hanoiOffset = 7 * 60; // Hanoi is UTC+7
      return new Date(utcDate.getTime() + hanoiOffset * 60 * 1000);
    };

    const startTime =
      selectedDate1 instanceof Date && !isNaN(selectedDate1)
        ? toHanoiTime(selectedDate1).toISOString()
        : ''; // Convert selectedDate1 to Hanoi timezone
    const endTime =
      selectedDate2 instanceof Date && !isNaN(selectedDate2)
        ? toHanoiTime(selectedDate2).toISOString()
        : (startTime ? toHanoiTime(new Date()).toISOString() : ''); // Convert current date to Hanoi timezone if needed

    if (!lotNumber && !supplierName && !startTime && !endTime) {
      console.warn('Please enter at least one search criterion.');
      return;
    }

    setIsLoading(true);
    setSelectedItem(null);
    setListReceiptStorage([]);
    try {
      const response = await ReceiptApi.getAllReceipt(lotNumber, supplierName, startTime, endTime);
      setListReceiptHistory(Array.isArray(response) ? response : []);
    } catch (error) {
      console.error("Error fetching receipt history:", error.message || error);
      setListReceiptHistory([]);
    } finally {
      setIsLoading(false);
    }
  };

  const selectLot = async (item) => {
    setSelectedItem(item);
    setIsDetailLoading(true);
    try {
      const response = await ReceiptApi.getAllReceipt(item.lotNumber);
      setListReceiptStorage(Array.isArray(response) ? mapReceiptEntriesToStorageRows(response) : []);
    } catch (error) {
      console.error("Error fetching lot detail:", error);
      setListReceiptStorage([]);
    } finally {
      setIsDetailLoading(false);
    }
  };

  const totalQuantity = listReceiptStorage.reduce((sum, item) => sum + (Number(item.importedQuantity) || 0), 0);

  const pdfLineItems = listReceiptStorage.map((item) => ({
    id: item.id,
    materialName: item.materialName,
    materialId: item.materialId,
    unitOfMeasure: item.unitOfMeasure,
    quantity: item.importedQuantity,
  }));

  const handleExportPdf = async (formValues) => {
    try {
      await exportReceiptToPdf(selectedItem, pdfLineItems, formValues);
      toast.success(t('history.pdfExportSuccess'), { position: 'top-right', autoClose: 3000 });
      setShowPdfModal(false);
    } catch (error) {
      console.error('Export receipt PDF error:', error);
      toast.error(t('history.pdfExportFail'), { position: 'top-right', autoClose: 3000 });
    }
  };

  return (
    <div className={styles.layout}>
      {/* Trái: bộ lọc và danh sách lô */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2 className={styles.panelTitle}>{t('history.retrieveReceipt')}</h2>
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
            <label className={styles.label}>{t('history.supplier')}</label>
            <SelectContainer>
              <Select
                value={searchSupplierName}
                onChange={(e) => setSearchSupplierName(e.target.value)}
                placeholder={t('history.allSuppliers')}
              >
                <option value="">{t('history.allSuppliers')}</option>
                {suppliers.map((opt, index) => (
                  <option key={`opt-${index}`} value={opt.supplierName}>
                    {opt.supplierName}
                  </option>
                ))}
              </Select>
            </SelectContainer>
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
          <h3 className={styles.listTitle}>{t('history.receiptLotList')}</h3>
          <span className={styles.count}>{listReceiptHistory.length} {t('history.lotUnit')}</span>
        </div>

        <div className={styles.listScroll}>
          {listReceiptHistory.length === 0 ? (
            <div className={styles.emptyState}>{t('history.noReceiptLot')}</div>
          ) : (
            listReceiptHistory.map((item, index) => (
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
                <span className={styles.lotMeta}>{[item.receiptDate, item.personName].filter(Boolean).join(' · ')}</span>
                <span className={styles.lotMeta}>{item.supplierName}</span>
              </button>
            ))
          )}
        </div>
      </section>

      {/* Phải: chi tiết lô đã chọn */}
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2 className={styles.panelTitle}>{t('history.receiptDetailTitle')}</h2>
          {selectedItem && (
            <div className={styles.headActions}>
              <span className={styles.count}>{t('history.totalReceived', { count: totalQuantity })}</span>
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
              <div><dt>{noColon(t('history.supplier'))}</dt><dd>{selectedItem.supplierName || "--"}</dd></div>
              <div><dt>{noColon(t('history.receiptEmployee'))}</dt><dd>{selectedItem.personName || "--"}</dd></div>
              <div><dt>{noColon(t('history.receiptDate'))}</dt><dd>{selectedItem.receiptDate || "--"}</dd></div>
              <div><dt>{noColon(t('history.totalProducts'))}</dt><dd>{totalQuantity}</dd></div>
              <div><dt>{noColon(t('history.statusLabel'))}</dt><dd><StatusPill status={selectedItem.lotStatus} t={t} /></dd></div>
            </dl>

            <div className={styles.panelHead}>
              <h3 className={styles.panelTitle}>{t('history.locationTable')}</h3>
            </div>

            <div className={styles.tableScroll}>
              {isDetailLoading ? (
                <div className={styles.center}><ClipLoader size={36} color={SPINNER_COLOR} /></div>
              ) : (
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th className={styles.colNo}>{t('history.colNo')}</th>
                      <th>{t('history.colProductName')}</th>
                      <th>{t('history.colProductId')}</th>
                      <th>{t('history.colUom')}</th>
                      <th>{t('history.colLocation')}</th>
                      <th className={styles.num}>{t('history.colReceivedQty')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {listReceiptStorage.map((item, index) => (
                      <tr key={item.id || index}>
                        <td data-label={t('history.colNo')} className={styles.colNo}>{index + 1}</td>
                        <td data-label={t('history.colProductName')}>{item.materialName || "--"}</td>
                        <td data-label={t('history.colProductId')}>{item.materialId || "--"}</td>
                        <td data-label={t('history.colUom')}>{item.unitOfMeasure || "--"}</td>
                        <td data-label={t('history.colLocation')}>{item.locationId || "--"}</td>
                        <td data-label={t('history.colReceivedQty')} className={styles.num}>{item.importedQuantity || "--"}</td>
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
        docType="receipt"
        isOpen={showPdfModal}
        onClose={() => setShowPdfModal(false)}
        items={pdfLineItems}
        initialPreparerName={selectedItem?.personName}
        onExport={handleExportPdf}
      />
    </div>
  );
};

export default ReceiptHistory;
