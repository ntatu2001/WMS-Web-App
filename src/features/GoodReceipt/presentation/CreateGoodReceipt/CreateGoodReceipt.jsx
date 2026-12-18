import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { clearDraft } from '../../../../store/slices/aiDraftSlice';
import { AiOutlinePlus, AiOutlineUpload, AiOutlineDownload, AiOutlineDelete } from 'react-icons/ai';
import SelectContainer from '../../../../common/components/Selection/SelectContainer.jsx';
import Select from '../../../../common/components/Selection/Select.jsx';
import DateInput from '../../../../common/components/DateInput/DateInput.jsx';
import inventoryReceiptApi from '../../../../api/inventoryReceiptApi.js';
import wareHouseApi from '../../../../api/wareHouseApi.js';
import supplierApi from '../../../../api/supplierApi.js';
import employeeApi from '../../../../api/employeeApi.js';
import materialApi from '../../../../api/materialApi.js';
import receiptLotApi from '../../../../api/receiptLotApi.js';
import { parseReceiptExcel, parseDmY } from '../../utils/parseReceiptExcel.js';
import { getApiErrorMessage } from '../../../../api/apiError.js';
import { toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { ClipLoader } from 'react-spinners';
import useTranslation from '../../../../common/hooks/useTranslation';
import SlipField from '../../../../common/components/SlipSheet/SlipField.jsx';
import { cellSelectStyle, selectParts, wrapValue } from '../../../../common/components/SlipSheet/slipSelectProps.js';
import styles from '../../../../common/components/SlipSheet/SlipSheet.module.scss';

let rowIdCounter = 0;
const createEmptyRow = () => ({
  id: `row-${++rowIdCounter}`,
  materialName: '',
  materialId: '',
  unit: '',
  lotNumber: '',
  importedQuantity: '',
});

const CreateGoodReceipt = () => {
  const { t } = useTranslation();
  const [isLoading, setIsLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(null);
  const [selectedWarehouse, setSelectedWarehouse] = useState(null);
  const [selectedZone, setSelectedZone] = useState(null);
  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [selectedPerson, setSelectedPerson] = useState(null);
  const [wareHouses, setWareHouses] = useState([]);
  // Một số kho hàng trùng tên (do mở rộng thêm kho mới), nên chỉ hiển thị mỗi tên 1 lần
  // trên Select "Kho hàng"; việc phân biệt các kho trùng tên do người dùng chọn tiếp ở "Mã kho hàng"
  const uniqueWarehouseNames = useMemo(
    () => Array.from(new Set(wareHouses.map(w => w.warehouseName))),
    [wareHouses]
  );
  const [suppliers, setSuppliers] = useState([]);
  const [people, setPeople] = useState([]);
  const [materialsList, setMaterialsList] = useState([]);
  const [materialOptionNames, setMaterialOptionNames] = useState([]);
  const [receiptLotIdList, setReceiptLotIdList] = useState([]);
  const [rows, setRows] = useState([createEmptyRow()]);
  const [fieldErrors, setFieldErrors] = useState({});
  const [rowErrors, setRowErrors] = useState({});
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const fileInputRef = useRef(null);
  const [importing, setImporting] = useState(false);
  const [importErrors, setImportErrors] = useState(null); // string[] | null -> banner đỏ
  const [importNotice, setImportNotice] = useState(null); // string | null -> banner xanh

  useEffect(() => {
    const GetApi = async () => {
      try {
        setIsLoading(true);
        const wareHouseList = await wareHouseApi.getAllWarehouseNameId();
        const supplierList = await supplierApi.getAllSupplierNameId();
        const employeeList = await employeeApi.getAllEmployeeNameId();
        const receiptLotIdList = await receiptLotApi.getAllReceiptLotIds();
        setPeople(employeeList);
        setWareHouses(wareHouseList);
        setSuppliers(supplierList);
        setReceiptLotIdList(receiptLotIdList);
      } catch (error) {
        console.error('Error fetching data:', error);
        toast.error(t('toast.loadError'));
      } finally {
        setIsLoading(false);
      }
    };

    GetApi();
  }, []);

  // Draft prepared by the AI assistant (prefill_receipt): fill the form once the lists have loaded.
  // Nothing is saved; the user reviews the form and submits it.
  const draft = useSelector((state) => state.aiDraft?.draft);
  const dispatch = useDispatch();
  useEffect(() => {
    if (draft?.kind !== 'receipt' || !wareHouses.length) return;
    dispatch(clearDraft());
    const warehouse = wareHouses.find(w => w.warehouseId === draft.warehouseId);
    if (!warehouse) {
      setImportErrors([t('assistant.draft.warehouseMissing')]);
      return;
    }
    const supplier = suppliers.find(s => s.supplierId === draft.partnerId);
    (async () => {
      let materials = [];
      try {
        materials = await materialApi.getMaterialsByWarehouseId(warehouse.warehouseId);
      } catch (error) {
        console.error('Error fetching materials:', error);
      }
      const skipped = [];
      const filled = [];
      for (const line of draft.lines) {
        const material = materials.find(m => m.materialId === line.materialId);
        if (!material) {
          skipped.push(line.materialName);
          continue;
        }
        let unit = '';
        try {
          unit = await materialApi.getUnitByMaterialId(material.materialId);
        } catch (error) {
          console.error('Error fetching unit:', error);
        }
        filled.push({
          id: `row-${++rowIdCounter}`,
          materialName: material.materialName,
          materialId: material.materialId,
          unit,
          lotNumber: line.lotNumber,
          importedQuantity: String(line.quantity),
        });
      }
      setSelectedWarehouse(warehouse.warehouseName);
      setSelectedZone(warehouse.warehouseId);
      setMaterialsList(materials);
      setMaterialOptionNames(materials.map(m => m.materialName));
      setSelectedSupplier(supplier ? supplier.supplierName : null);
      setRows(filled.length ? filled : [createEmptyRow()]);
      setFieldErrors({});
      setRowErrors({});
      setHasSubmitted(false);
      setImportErrors(skipped.length ? [t('assistant.draft.skipped', { names: skipped.join(', ') })] : null);
      setImportNotice(filled.length ? t('assistant.draft.applied', { count: filled.length }) : null);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, wareHouses, suppliers]);

  // Khi đổi Kho hàng, tự động chọn Mã kho hàng đầu tiên thuộc kho đó và loại bỏ
  // các mã thuộc kho khác khỏi combo box Mã kho hàng (xem renderOptions bên dưới).
  useEffect(() => {
    if (!selectedWarehouse) {
      setSelectedZone(null);
      return;
    }
    const codesForSelectedWarehouse = wareHouses
      .filter(w => w.warehouseName === selectedWarehouse)
      .map(w => w.warehouseId);
    // Giữ nguyên mã kho hiện tại nếu nó vẫn thuộc kho vừa chọn (cần cho luồng import
    // khi mã kho lấy từ file không phải mã đầu tiên trùng tên); nếu không thì chọn mã đầu.
    setSelectedZone(prev =>
      prev && codesForSelectedWarehouse.includes(prev)
        ? prev
        : (codesForSelectedWarehouse[0] || null)
    );
  }, [selectedWarehouse, wareHouses]);

  useEffect(() => {
    const fetchMaterials = async () => {
      if (!selectedZone) return;
      try {
        const materialList = await materialApi.getMaterialsByWarehouseId(selectedZone);
        setMaterialsList(materialList);
        setMaterialOptionNames(materialList.map(material => material.materialName));
      } catch (error) {
        console.error('Error fetching materials:', error);
      }
    };

    fetchMaterials();
  }, [selectedZone]);

  useEffect(() => {
    if (hasSubmitted) {
      setFieldErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedWarehouse, selectedZone, selectedSupplier, selectedPerson, selectedDate]);

  const updateRow = (index, field, value) => {
    setRows(prev => prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  };

  const handleMaterialNameChange = async (index, materialName) => {
    updateRow(index, 'materialName', materialName);
    const material = materialsList.find(m => m.materialName === materialName);
    if (!material) {
      updateRow(index, 'materialId', '');
      updateRow(index, 'unit', '');
      return;
    }
    updateRow(index, 'materialId', material.materialId);
    try {
      const unit = await materialApi.getUnitByMaterialId(material.materialId);
      updateRow(index, 'unit', unit);
    } catch (error) {
      console.error('Error fetching unit:', error);
    }
  };

  const handleLotNumberChange = (index, value) => {
    updateRow(index, 'lotNumber', value);
  };

  const addRow = () => {
    setRows(prev => [...prev, createEmptyRow()]);
  };

  const removeRow = (index) => {
    setRows(prev => prev.filter((_, i) => i !== index));
  };

  const totalQuantity = rows.reduce((sum, row) => sum + (Number(row.importedQuantity) || 0), 0);

  // Nhập phiếu + danh sách lô hàng từ file Excel theo mẫu Template_Nhap_Kho.xlsx.
  // Toàn bộ hoặc không: chỉ khi file hợp lệ 100% mới điền form; có bất kỳ lỗi nào thì
  // không đổi state form và hiện banner đỏ liệt kê lỗi.
  const downloadTemplate = () => {
    const a = document.createElement('a');
    a.href = '/Template_Nhap_Kho.xlsx';
    a.download = 'Template_Nhap_Kho.xlsx';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleImportFile = async (file) => {
    if (!/\.(xlsx|xls)$/i.test(file.name)) {
      setImportNotice(null);
      setImportErrors([t('receipt.impUseXlsx')]);
      toast.error(t('receipt.impUseXlsx'), { position: 'top-right', autoClose: 3000 });
      return;
    }

    setImporting(true);
    setImportErrors(null);
    setImportNotice(null);
    try {
      const parsed = await parseReceiptExcel(file);
      if (parsed.errors) {
        setImportErrors(parsed.errors);
        return;
      }
      const { header, items } = parsed;

      if (!wareHouses.length || !suppliers.length || !people.length) {
        toast.error(t('receipt.impDataLoading'), { position: 'top-right', autoClose: 3000 });
        return;
      }

      const errors = [];

      const nameMatches = wareHouses.filter(w => w.warehouseName === header.warehouseName);
      if (nameMatches.length === 0) {
        errors.push(t('receipt.impWarehouseNotExist', { name: header.warehouseName }));
      }
      const codeMatch = wareHouses.find(w => w.warehouseId === header.warehouseCode);
      if (!codeMatch) {
        errors.push(t('receipt.impWarehouseCodeNotExist', { code: header.warehouseCode }));
      } else if (codeMatch.warehouseName !== header.warehouseName) {
        errors.push(t('receipt.impWarehouseCodeMismatch', { code: header.warehouseCode, name: header.warehouseName }));
      }

      const supplier = suppliers.find(s => s.supplierName === header.supplierName);
      if (!supplier) {
        errors.push(t('receipt.impSupplierNotExist', { name: header.supplierName }));
      }

      const employee = people.find(p => p.employeeName === header.employeeName);
      if (!employee) {
        errors.push(t('receipt.impEmployeeNotExist', { name: header.employeeName }));
      }

      const receiptDate = parseDmY(header.dateText);
      if (!receiptDate) {
        errors.push(t('receipt.impDateInvalid', { value: header.dateText }));
      }

      if (items.length === 0) {
        errors.push(t('receipt.impNoItems'));
      }

      // Danh sách vật tư lấy trực tiếp theo mã kho trong file (không dựa vào state hiện tại)
      let materialsForZone = [];
      if (codeMatch) {
        try {
          materialsForZone = await materialApi.getMaterialsByWarehouseId(header.warehouseCode);
        } catch {
          errors.push(t('receipt.impMaterialsLoadFail'));
        }
      }

      const resolved = [];
      const seenLots = new Set();
      items.forEach((it) => {
        const prefix = t('receipt.impRowPrefix', { row: it.rowNumber });
        const mat = materialsForZone.find(m => m.materialName === it.productName);
        if (codeMatch && !mat) {
          errors.push(`${prefix}${t('receipt.impRowProductNotInWarehouse', { name: it.productName })}`);
        }

        let q = NaN;
        if (it.quantity === '') {
          errors.push(`${prefix}${t('receipt.impRowMissingQty')}`);
        } else {
          q = Number(it.quantity);
          if (!Number.isFinite(q)) {
            errors.push(`${prefix}${t('receipt.impRowQtyNotNumber')}`);
          } else if (!(q > 0)) {
            errors.push(`${prefix}${t('receipt.impRowQtyNotPositive')}`);
          }
        }

        if (it.lotNumber && receiptLotIdList.includes(it.lotNumber)) {
          errors.push(`${prefix}${t('receipt.impRowLotExists', { lot: it.lotNumber })}`);
        }
        if (it.lotNumber) {
          if (seenLots.has(it.lotNumber)) {
            errors.push(`${prefix}${t('receipt.impRowLotDup', { lot: it.lotNumber })}`);
          } else {
            seenLots.add(it.lotNumber);
          }
        }

        if (mat && Number.isFinite(q) && q > 0) {
          resolved.push({ mat, it, q });
        }
      });

      if (errors.length) {
        setImportErrors(errors);
        return;
      }

      // ĐVT: dùng giá trị trong file nếu có, thiếu thì gọi API (giống luồng chọn tay)
      const finalRows = await Promise.all(
        resolved.map(async ({ mat, it, q }) => {
          let unit = it.unit;
          if (!unit) {
            try {
              unit = await materialApi.getUnitByMaterialId(mat.materialId);
            } catch {
              unit = '';
            }
          }
          return {
            id: `row-${++rowIdCounter}`,
            materialName: mat.materialName,
            materialId: mat.materialId,
            unit,
            lotNumber: it.lotNumber,
            importedQuantity: String(q),
          };
        })
      );

      setSelectedWarehouse(header.warehouseName);
      setSelectedZone(header.warehouseCode);
      setMaterialsList(materialsForZone);
      setMaterialOptionNames(materialsForZone.map(m => m.materialName));
      setSelectedSupplier(header.supplierName);
      setSelectedPerson(header.employeeName);
      setSelectedDate(receiptDate);
      setRows(finalRows);
      setFieldErrors({});
      setRowErrors({});
      setHasSubmitted(false);
      setImportErrors(null);
      setImportNotice(
        t('receipt.importedRows', { count: finalRows.length, file: file.name })
      );
    } finally {
      setImporting(false);
    }
  };

  const validate = () => {
    const nextFieldErrors = {};
    if (!selectedWarehouse) nextFieldErrors.warehouse = t('validation.selectWarehouse');
    if (!selectedZone) nextFieldErrors.zone = t('validation.selectWarehouseCode');
    if (!selectedSupplier) nextFieldErrors.supplier = t('validation.selectSupplier');
    if (!selectedPerson) nextFieldErrors.person = t('validation.selectEmployee');
    if (!selectedDate) nextFieldErrors.date = t('validation.selectReceiptDate');

    const nextRowErrors = {};
    rows.forEach((row, index) => {
      const errors = {};
      if (!row.materialName) errors.materialName = t('receipt.rowSelectProduct');
      if (row.lotNumber && receiptLotIdList.includes(row.lotNumber)) errors.lotNumber = t('receipt.rowLotExists');
      if (!(Number(row.importedQuantity) > 0)) errors.importedQuantity = t('receipt.rowQtyGtZero');
      if (Object.keys(errors).length > 0) nextRowErrors[index] = errors;
    });

    setFieldErrors(nextFieldErrors);
    setRowErrors(nextRowErrors);
    return Object.keys(nextFieldErrors).length === 0 && Object.keys(nextRowErrors).length === 0;
  };

  const createReceipt = async () => {
    setHasSubmitted(true);
    if (!validate()) {
      toast.error(t('toast.checkMissingRows'), {
        position: "top-right",
        autoClose: 3000,
      });
      return;
    }

    try {
      const supplierId = suppliers.find(x => x.supplierName === selectedSupplier).supplierId;
      const employeeId = people.find(x => x.employeeName === selectedPerson).employeeId;
      const newReceipt = {
        warehouseId: selectedZone,
        supplierId: supplierId,
        employeeId: employeeId,
        receiptDate: selectedDate,
        entries: rows.map(({ materialName, materialId, unit, lotNumber, importedQuantity }) => ({
          materialName, materialId, unit, lotNumber, importedQuantity,
        })),
      };
      await inventoryReceiptApi.createReceipt(newReceipt);
      toast.success(t('toast.createReceiptOk'), {
        position: "top-right",
        autoClose: 3000,
      });

      setSelectedWarehouse(null);
      setSelectedZone(null);
      setSelectedSupplier(null);
      setSelectedPerson(null);
      setSelectedDate(null);
      setRows([createEmptyRow()]);
      setFieldErrors({});
      setRowErrors({});
      setHasSubmitted(false);
      setImportErrors(null);
      setImportNotice(null);
    } catch (err) {
      toast.error(getApiErrorMessage(err, t('toast.createReceiptFail')), {
        position: "top-right",
        autoClose: 3000,
      });
    }
  };

  if (isLoading) {
    return (
      <div className={styles.loading}>
        <ClipLoader color="var(--color-teal-dark)" loading={isLoading} size={50} />
      </div>
    );
  }

  return (
    <div className={styles.sheet}>
      <div className={styles.top}>
        <h1 className={styles.title}>{t('receipt.slipTitle')}</h1>
        <div className={styles.actions}>
          <button type="button" className={styles.button} disabled={importing} onClick={() => fileInputRef.current?.click()}>
            <AiOutlineUpload size={16} /> {importing ? t('receipt.importExcelReading') : t('receipt.importExcel')}
          </button>
          <button type="button" className={styles.button} onClick={downloadTemplate}>
            <AiOutlineDownload size={16} /> {t('receipt.downloadTemplate')}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) handleImportFile(f);
            }}
          />
        </div>
      </div>

      {importErrors && (
        <div className={`${styles.banner} ${styles.bannerError}`} role="alert">
          <strong>{t('receipt.importErrorTitle')}</strong>
          <ul>
            {importErrors.map((msg, i) => <li key={i}>{msg}</li>)}
          </ul>
        </div>
      )}

      {importNotice && (
        <div className={`${styles.banner} ${styles.bannerSuccess}`} role="status">{importNotice}</div>
      )}

      <div className={styles.fields}>
        <SlipField label={t('receipt.warehouse')} error={fieldErrors.warehouse}>
          <Select
            value={selectedWarehouse}
            onChange={(e) => setSelectedWarehouse(e.target.value)}
            placeholder={t('receipt.selectWarehouseType')}
            style={cellSelectStyle}
            components={selectParts}
          >
            {uniqueWarehouseNames.map((warehouseName, index) => (
              <option key={`warehouse-${index}`} value={warehouseName}>
                {warehouseName}
              </option>
            ))}
          </Select>
        </SlipField>
        <SlipField label={t('receipt.warehouseCode')} error={fieldErrors.zone}>
          <Select
            value={selectedZone}
            onChange={(e) => setSelectedZone(e.target.value)}
            placeholder={t('receipt.selectWarehouseCode')}
            style={cellSelectStyle}
            components={selectParts}
          >
            {wareHouses
              .filter((warehouse) => warehouse.warehouseName === selectedWarehouse)
              .map((warehouse, index) => (
                <option key={`wareHouseId-${index}`} value={warehouse.warehouseId}>
                  {warehouse.warehouseId}
                </option>
              ))}
          </Select>
        </SlipField>
        <SlipField label={t('receipt.receiptDate')} error={fieldErrors.date} className={styles.fieldDate}>
          <DateInput selectedDate={selectedDate} onChange={setSelectedDate} />
        </SlipField>
        <SlipField label={t('receipt.supplier')} error={fieldErrors.supplier} className={styles.fieldWide}>
          <Select
            value={selectedSupplier}
            onChange={(e) => setSelectedSupplier(e.target.value)}
            placeholder={t('receipt.selectSupplier')}
            style={cellSelectStyle}
            components={selectParts}
          >
            {suppliers.map((supplier, index) => (
              <option key={`supplier-${index}`} value={supplier.supplierName}>
                {supplier.supplierName}
              </option>
            ))}
          </Select>
        </SlipField>
        <SlipField label={t('receipt.employee')} error={fieldErrors.person} className={styles.fieldWide}>
          <Select
            value={selectedPerson}
            onChange={(e) => setSelectedPerson(e.target.value)}
            placeholder={t('receipt.selectEmployee')}
            style={cellSelectStyle}
            components={selectParts}
          >
            {people.map((person, index) => (
              <option key={`person-${index}`} value={person.employeeName}>
                {person.employeeName}
              </option>
            ))}
          </Select>
        </SlipField>
      </div>

      {Object.keys(rowErrors).length > 0 && (
        <div className={`${styles.error} ${styles.rowsError}`}>{t('receipt.checkMissingRows')}</div>
      )}

      <div className={styles.tableScroll}>
        <table className={styles.table} aria-label={t('receipt.productListTitle')}>
          <thead>
            <tr>
              <th style={{ width: 56 }}>{t('receipt.colNo')}</th>
              <th>{t('receipt.colProductName')}</th>
              <th className={styles.codeCol} style={{ width: '15%' }}>{t('receipt.colProductId')}</th>
              <th style={{ width: '19%' }}>{t('receipt.colLotOrPo')}</th>
              <th style={{ width: 64 }}>{t('receipt.colUom')}</th>
              <th className={styles.num} style={{ width: '16%' }}>{t('receipt.colReceiptQty')}</th>
              <th style={{ width: 68 }} />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.id}>
                <td><span className={styles.cellText}>{index + 1}</span></td>
                <td>
                  <SelectContainer>
                    <Select
                      value={row.materialName}
                      onChange={(e) => handleMaterialNameChange(index, e.target.value)}
                      placeholder={t('receipt.phProductName')}
                      aria-label={t('receipt.colProductName')}
                      valueStyle={wrapValue}
                      components={selectParts}
                    >
                      {materialOptionNames.map((name, i) => (
                        <option key={`material-${index}-${i}`} value={name}>
                          {name}
                        </option>
                      ))}
                    </Select>
                  </SelectContainer>
                  {row.materialId && <div className={styles.codeUnder}>{row.materialId}</div>}
                  {rowErrors[index]?.materialName && (
                    <div className={styles.error}>{rowErrors[index].materialName}</div>
                  )}
                </td>
                <td className={styles.codeCol}>
                  <span className={`${styles.cellText} ${row.materialId ? styles.auto : styles.autoEmpty}`}>
                    {row.materialId || '—'}
                  </span>
                </td>
                <td>
                  <input
                    className={styles.input}
                    type="text"
                    placeholder={t('receipt.phLotOrPo')}
                    aria-label={t('receipt.colLotOrPo')}
                    value={row.lotNumber}
                    onChange={(e) => handleLotNumberChange(index, e.target.value)}
                  />
                  {rowErrors[index]?.lotNumber && (
                    <div className={styles.error}>{rowErrors[index].lotNumber}</div>
                  )}
                </td>
                <td>
                  <span className={`${styles.cellText} ${row.unit ? styles.auto : styles.autoEmpty}`}>
                    {row.unit || '—'}
                  </span>
                </td>
                <td className={styles.num}>
                  <input
                    className={`${styles.input} ${styles.quantity}`}
                    type="number"
                    min="0"
                    step="1"
                    placeholder={t('receipt.phReceiptQty')}
                    aria-label={t('receipt.colReceiptQty')}
                    value={row.importedQuantity}
                    onChange={(e) => updateRow(index, 'importedQuantity', e.target.value)}
                  />
                  {rowErrors[index]?.importedQuantity && (
                    <div className={styles.error}>{rowErrors[index].importedQuantity}</div>
                  )}
                </td>
                <td>
                  <button
                    type="button"
                    className={styles.delete}
                    onClick={() => removeRow(index)}
                    disabled={rows.length === 1}
                    aria-label={t('common.delete')}
                    title={t('common.delete')}
                  >
                    <AiOutlineDelete size={18} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <button type="button" className={`${styles.button} ${styles.addRow}`} onClick={addRow}>
        <AiOutlinePlus size={16} /> {t('receipt.addRow')}
      </button>

      <div className={styles.summary}>
        <span className={styles.stat}>{t('receipt.rows', { count: '' })}<strong>{rows.length}</strong></span>
        <span className={styles.stat}>{t('receipt.totalQty', { count: '' })}<strong>{totalQuantity}</strong></span>
        <button type="button" className={styles.submit} onClick={createReceipt}>
          {t('receipt.submit')}
        </button>
      </div>
    </div>
  );
};

export default CreateGoodReceipt;
