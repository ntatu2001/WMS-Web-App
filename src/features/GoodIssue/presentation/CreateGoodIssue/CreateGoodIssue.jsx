import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { clearDraft } from '../../../../store/slices/aiDraftSlice';
import { AiOutlinePlus, AiOutlineUpload, AiOutlineDownload, AiOutlineDelete } from 'react-icons/ai';
import SelectContainer from '../../../../common/components/Selection/SelectContainer.jsx';
import Select from '../../../../common/components/Selection/Select.jsx';
import DateInput from '../../../../common/components/DateInput/DateInput.jsx';
import inventoryIssueApi from '../../../../api/inventoryIssueApi.js';
import wareHouseApi from '../../../../api/wareHouseApi.js';
import customerApi from '../../../../api/customerApi.js';
import employeeApi from '../../../../api/employeeApi.js';
import materialApi from '../../../../api/materialApi.js';
import materiaLotApi from '../../../../api/materiaLotApi.js';
import { parseIssueExcel, parseDmY } from '../../utils/parseIssueExcel.js';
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
  lotNumberList: [],
  purchaseOrderNumber: '',
  existingQuantity: null,
  requestedQuantity: '',
});

const CreateGoodIssue = () => {
  const { t } = useTranslation();
  const [isLoading, setIsLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(null);
  const [selectedWarehouse, setSelectedWarehouse] = useState(null);
  const [selectedZone, setSelectedZone] = useState(null);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [selectedPerson, setSelectedPerson] = useState(null);
  const [wareHouses, setWareHouses] = useState([]);
  // Một số kho hàng trùng tên (do mở rộng thêm kho mới), nên chỉ hiển thị mỗi tên 1 lần
  // trên Select "Kho hàng"; việc phân biệt các kho trùng tên do người dùng chọn tiếp ở "Mã kho hàng"
  const uniqueWarehouseNames = useMemo(
    () => Array.from(new Set(wareHouses.map(w => w.warehouseName))),
    [wareHouses]
  );
  const [customers, setCustomers] = useState([]);
  const [people, setPeople] = useState([]);
  const [materialsList, setMaterialsList] = useState([]);
  const [materialOptionNames, setMaterialOptionNames] = useState([]);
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
        const customerList = await customerApi.getAllCustomerNameId();
        const employeeList = await employeeApi.getAllEmployeeNameId();
        setPeople(employeeList);
        setWareHouses(wareHouseList);
        setCustomers(customerList);
      } catch (error) {
        console.error('Error fetching data:', error);
        toast.error(t('toast.loadError'));
      } finally {
        setIsLoading(false);
      }
    };

    GetApi();
  }, []);

  // Draft prepared by the AI assistant (prefill_issue): fill the form once the lists have loaded.
  // Nothing is saved; the user reviews the form and submits it.
  const draft = useSelector((state) => state.aiDraft?.draft);
  const dispatch = useDispatch();
  useEffect(() => {
    if (draft?.kind !== 'issue' || !wareHouses.length) return;
    dispatch(clearDraft());
    const warehouse = wareHouses.find(w => w.warehouseId === draft.warehouseId);
    if (!warehouse) {
      setImportErrors([t('assistant.draft.warehouseMissing')]);
      return;
    }
    const customer = customers.find(c => c.customerId === draft.partnerId);
    (async () => {
      let materials = [];
      try {
        materials = await materialApi.getMaterialsByWarehouseIdAndMaterialLot(warehouse.warehouseId);
      } catch (error) {
        console.error('Error fetching materials:', error);
      }
      const skipped = [];
      const filled = [];
      const noLot = [];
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
        let lotNumberList = [];
        try {
          lotNumberList = await materiaLotApi.GetLotNumbersByMaterialId(material.materialId);
        } catch (error) {
          console.error('Error fetching lots:', error);
        }
        // Quantity only makes sense against a lot that exists and has stock
        let lotNumber = '';
        let existingQuantity = null;
        if (line.lotNumber && lotNumberList.includes(line.lotNumber)) {
          try {
            existingQuantity = (await materiaLotApi.GetQuantityByMaterialLotId(line.lotNumber)).availableQuantity;
            lotNumber = line.lotNumber;
          } catch (error) {
            console.error('Error fetching lot quantity:', error);
          }
        }
        if (!lotNumber) {
          noLot.push(material.materialName);
        }
        filled.push({
          id: `row-${++rowIdCounter}`,
          materialName: material.materialName,
          materialId: material.materialId,
          unit,
          lotNumberList,
          purchaseOrderNumber: lotNumber,
          existingQuantity,
          requestedQuantity: lotNumber ? String(line.quantity) : '',
        });
      }
      setSelectedWarehouse(warehouse.warehouseName);
      setSelectedZone(warehouse.warehouseId);
      setMaterialsList(materials);
      setSelectedCustomer(customer ? customer.customerName : null);
      setRows(filled.length ? filled : [createEmptyRow()]);
      setFieldErrors({});
      setRowErrors({});
      setHasSubmitted(false);
      const problems = [];
      if (skipped.length) problems.push(t('assistant.draft.skipped', { names: skipped.join(', ') }));
      if (noLot.length) problems.push(t('assistant.draft.noLot', { names: noLot.join(', ') }));
      setImportErrors(problems.length ? problems : null);
      setImportNotice(filled.length ? t('assistant.draft.applied', { count: filled.length }) : null);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, wareHouses, customers]);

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
        const materialList = await materialApi.getMaterialsByWarehouseIdAndMaterialLot(selectedZone);
        setMaterialsList(materialList);

        // Lấy sẵn danh sách Lot Number đang chứa từng sản phẩm để hiển thị ngay trong
        // tên ở combo box, ví dụ "[ML_08, RL_15] Tên sản phẩm". Dùng allSettled để một
        // material lỗi không làm hỏng cả danh sách hiển thị.
        const lotResults = await Promise.allSettled(
          materialList.map(material => materiaLotApi.GetLotNumbersByMaterialId(material.materialId))
        );
        const options = materialList.map((material, index) => {
          const lotNumbers = lotResults[index].status === 'fulfilled' ? lotResults[index].value : [];
          const prefix = lotNumbers.length > 0 ? `[${lotNumbers.join(', ')}] ` : '';
          return { name: material.materialName, label: `${prefix}${material.materialName}` };
        });
        setMaterialOptionNames(options);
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
  }, [selectedWarehouse, selectedZone, selectedCustomer, selectedPerson, selectedDate]);

  const updateRow = (index, field, value) => {
    setRows(prev => prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  };

  const handleMaterialNameChange = async (index, materialName) => {
    updateRow(index, 'materialName', materialName);
    updateRow(index, 'purchaseOrderNumber', '');
    updateRow(index, 'existingQuantity', null);
    updateRow(index, 'requestedQuantity', '');
    updateRow(index, 'lotNumberList', []);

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
    try {
      const lotNumberList = await materiaLotApi.GetLotNumbersByMaterialId(material.materialId);
      updateRow(index, 'lotNumberList', lotNumberList);
    } catch (error) {
      updateRow(index, 'lotNumberList', []);
    }
  };

  const handleLotNumberChange = async (index, lotNumber) => {
    updateRow(index, 'purchaseOrderNumber', lotNumber);
    updateRow(index, 'requestedQuantity', '');
    if (!lotNumber) {
      updateRow(index, 'existingQuantity', null);
      return;
    }
    try {
      const materialLot = await materiaLotApi.GetQuantityByMaterialLotId(lotNumber);
      updateRow(index, 'existingQuantity', materialLot.availableQuantity);
    } catch (error) {
      console.error('Error fetching lot quantity:', error);
    }
  };

  const addRow = () => {
    setRows(prev => [...prev, createEmptyRow()]);
  };

  const removeRow = (index) => {
    setRows(prev => prev.filter((_, i) => i !== index));
  };

  const totalQuantity = rows.reduce((sum, row) => sum + (Number(row.requestedQuantity) || 0), 0);

  const downloadTemplate = () => {
    const a = document.createElement('a');
    a.href = '/Template_Xuat_Kho.xlsx';
    a.download = 'Template_Xuat_Kho.xlsx';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  // Nhập phiếu + danh sách sản phẩm xuất kho từ file Excel theo mẫu Template_Xuat_Kho.xlsx.
  // Toàn bộ hoặc không: chỉ khi file hợp lệ 100% mới điền form; có bất kỳ lỗi nào thì
  // không đổi state form và hiện banner đỏ liệt kê lỗi.
  const handleImportFile = async (file) => {
    if (!/\.(xlsx|xls)$/i.test(file.name)) {
      setImportNotice(null);
      setImportErrors([t('issue.impUseXlsx')]);
      toast.error(t('issue.impUseXlsx'), { position: 'top-right', autoClose: 3000 });
      return;
    }

    setImporting(true);
    setImportErrors(null);
    setImportNotice(null);
    try {
      const parsed = await parseIssueExcel(file);
      if (parsed.errors) {
        setImportErrors(parsed.errors);
        return;
      }
      const { header, items } = parsed;

      if (!wareHouses.length || !customers.length || !people.length) {
        toast.error(t('issue.impDataLoading'), { position: 'top-right', autoClose: 3000 });
        return;
      }

      const errors = [];

      const nameMatches = wareHouses.filter(w => w.warehouseName === header.warehouseName);
      if (nameMatches.length === 0) {
        errors.push(t('issue.impWarehouseNotExist', { name: header.warehouseName }));
      }
      const codeMatch = wareHouses.find(w => w.warehouseId === header.warehouseCode);
      if (!codeMatch) {
        errors.push(t('issue.impWarehouseCodeNotExist', { code: header.warehouseCode }));
      } else if (codeMatch.warehouseName !== header.warehouseName) {
        errors.push(t('issue.impWarehouseCodeMismatch', { code: header.warehouseCode, name: header.warehouseName }));
      }

      const customer = customers.find(c => c.customerName === header.customerName);
      if (!customer) {
        errors.push(t('issue.impCustomerNotExist', { name: header.customerName }));
      }

      const employee = people.find(p => p.employeeName === header.employeeName);
      if (!employee) {
        errors.push(t('issue.impEmployeeNotExist', { name: header.employeeName }));
      }

      const issueDate = parseDmY(header.dateText);
      if (!issueDate) {
        errors.push(t('issue.impDateInvalid', { value: header.dateText }));
      }

      if (items.length === 0) {
        errors.push(t('issue.impNoItems'));
      }

      // Danh sách vật tư lấy trực tiếp theo mã kho trong file (không dựa vào state hiện tại)
      let materialsForZone = [];
      if (codeMatch) {
        try {
          materialsForZone = await materialApi.getMaterialsByWarehouseIdAndMaterialLot(header.warehouseCode);
        } catch {
          errors.push(t('issue.impMaterialsLoadFail'));
        }
      }

      // Cache danh sách lô theo materialId + tồn kho theo lotNumber để tránh gọi lặp
      const lotListByMat = {};
      const availByLot = {};
      const distinctMatIds = [
        ...new Set(
          items
            .map(it => materialsForZone.find(m => m.materialName === it.productName)?.materialId)
            .filter(Boolean)
        ),
      ];
      await Promise.all(
        distinctMatIds.map(async (mid) => {
          try {
            lotListByMat[mid] = await materiaLotApi.GetLotNumbersByMaterialId(mid);
          } catch {
            lotListByMat[mid] = [];
            errors.push(t('issue.impLotsLoadFail'));
          }
        })
      );

      const resolved = [];
      for (const it of items) {
        const prefix = t('issue.impRowPrefix', { row: it.rowNumber });
        const mat = materialsForZone.find(m => m.materialName === it.productName);
        if (codeMatch && !mat) {
          errors.push(`${prefix}${t('issue.impRowProductNotInWarehouse', { name: it.productName })}`);
        }

        if (!it.lotNumber) {
          errors.push(`${prefix}${t('issue.impRowMissingLot')}`);
        } else if (mat && !(lotListByMat[mat.materialId] || []).includes(it.lotNumber)) {
          errors.push(`${prefix}${t('issue.impRowLotNotForProduct', { lot: it.lotNumber, name: it.productName })}`);
        }

        let q = NaN;
        if (it.quantity === '') {
          errors.push(`${prefix}${t('issue.impRowMissingQty')}`);
        } else {
          q = Number(it.quantity);
          if (!Number.isFinite(q)) {
            errors.push(`${prefix}${t('issue.impRowQtyNotNumber')}`);
          } else if (!(q > 0)) {
            errors.push(`${prefix}${t('issue.impRowQtyNotPositive')}`);
          }
        }

        const lotOk = mat && it.lotNumber && (lotListByMat[mat.materialId] || []).includes(it.lotNumber);
        let avail = null;
        if (lotOk && Number.isFinite(q) && q > 0) {
          if (availByLot[it.lotNumber] === undefined) {
            try {
              const info = await materiaLotApi.GetQuantityByMaterialLotId(it.lotNumber);
              availByLot[it.lotNumber] = info.availableQuantity;
            } catch {
              availByLot[it.lotNumber] = null;
              errors.push(`${prefix}${t('issue.impRowStockFetchFail', { lot: it.lotNumber })}`);
            }
          }
          avail = availByLot[it.lotNumber];
          if (avail !== null && avail !== undefined && q > avail) {
            errors.push(`${prefix}${t('issue.impRowQtyOverStock', { avail })}`);
          }
        }

        if (lotOk && Number.isFinite(q) && q > 0 && avail !== null && avail !== undefined && q <= avail) {
          resolved.push({ mat, it, q, avail, lotList: lotListByMat[mat.materialId] || [] });
        }
      }

      if (errors.length) {
        setImportErrors(errors);
        return;
      }

      // ĐVT: dùng giá trị trong file nếu có, thiếu thì gọi API (giống luồng chọn tay)
      const finalRows = await Promise.all(
        resolved.map(async ({ mat, it, q, avail, lotList }) => {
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
            lotNumberList: lotList,
            purchaseOrderNumber: it.lotNumber,
            existingQuantity: avail,
            requestedQuantity: String(q),
          };
        })
      );

      setSelectedWarehouse(header.warehouseName);
      setSelectedZone(header.warehouseCode);
      setMaterialsList(materialsForZone);
      setMaterialOptionNames(materialsForZone.map(m => ({ name: m.materialName, label: m.materialName })));
      setSelectedCustomer(header.customerName);
      setSelectedPerson(header.employeeName);
      setSelectedDate(issueDate);
      setRows(finalRows);
      setFieldErrors({});
      setRowErrors({});
      setHasSubmitted(false);
      setImportErrors(null);
      setImportNotice(
        t('issue.importedRows', { count: finalRows.length, file: file.name })
      );
    } finally {
      setImporting(false);
    }
  };

  const validate = () => {
    const nextFieldErrors = {};
    if (!selectedWarehouse) nextFieldErrors.warehouse = t('validation.selectWarehouse');
    if (!selectedZone) nextFieldErrors.zone = t('validation.selectWarehouseCode');
    if (!selectedCustomer) nextFieldErrors.customer = t('validation.selectCustomer');
    if (!selectedPerson) nextFieldErrors.person = t('validation.selectEmployee');
    if (!selectedDate) nextFieldErrors.date = t('validation.selectIssueDate');

    const nextRowErrors = {};
    rows.forEach((row, index) => {
      const errors = {};
      if (!row.materialName) errors.materialName = t('issue.rowSelectProduct');
      if (!row.purchaseOrderNumber) errors.purchaseOrderNumber = t('issue.rowSelectLot');
      if (!(Number(row.requestedQuantity) > 0)) {
        errors.requestedQuantity = t('issue.rowQtyGtZero');
      } else if (row.existingQuantity !== null && Number(row.requestedQuantity) > row.existingQuantity) {
        errors.requestedQuantity = t('issue.rowQtyOverStock', { avail: row.existingQuantity });
      }
      if (Object.keys(errors).length > 0) nextRowErrors[index] = errors;
    });

    setFieldErrors(nextFieldErrors);
    setRowErrors(nextRowErrors);
    return Object.keys(nextFieldErrors).length === 0 && Object.keys(nextRowErrors).length === 0;
  };

  const createIssue = async () => {
    setHasSubmitted(true);
    if (!validate()) {
      toast.error(t('toast.checkMissingRows'), {
        position: "top-right",
        autoClose: 3000,
      });
      return;
    }

    try {
      const customerId = customers.find(x => x.customerName === selectedCustomer).customerId;
      const employeeId = people.find(x => x.employeeName === selectedPerson).employeeId;
      const newIssue = {
        warehouseId: selectedZone,
        customerId: customerId,
        employeeId: employeeId,
        issueDate: selectedDate,
        entries: rows.map(({ materialName, materialId, unit, purchaseOrderNumber, requestedQuantity }) => ({
          materialName, materialId, unit, purchaseOrderNumber, requestedQuantity,
        })),
      };
      await inventoryIssueApi.createIssue(newIssue);
      toast.success(t('toast.createIssueOk'), {
        position: "top-right",
        autoClose: 3000,
      });

      setSelectedWarehouse(null);
      setSelectedZone(null);
      setSelectedCustomer(null);
      setSelectedPerson(null);
      setSelectedDate(null);
      setRows([createEmptyRow()]);
      setFieldErrors({});
      setRowErrors({});
      setHasSubmitted(false);
      setImportErrors(null);
      setImportNotice(null);
    } catch (err) {
      toast.error(getApiErrorMessage(err, t('toast.createIssueFail')), {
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
        <h1 className={styles.title}>{t('issue.slipTitle')}</h1>
        <div className={styles.actions}>
          <button type="button" className={styles.button} disabled={importing} onClick={() => fileInputRef.current?.click()}>
            <AiOutlineUpload size={16} /> {importing ? t('issue.importExcelReading') : t('issue.importExcel')}
          </button>
          <button type="button" className={styles.button} onClick={downloadTemplate}>
            <AiOutlineDownload size={16} /> {t('issue.downloadTemplate')}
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
          <strong>{t('issue.importErrorTitle')}</strong>
          <ul>
            {importErrors.map((msg, i) => <li key={i}>{msg}</li>)}
          </ul>
        </div>
      )}

      {importNotice && (
        <div className={`${styles.banner} ${styles.bannerSuccess}`} role="status">{importNotice}</div>
      )}

      <div className={styles.fields}>
        <SlipField label={t('issue.warehouse')} error={fieldErrors.warehouse}>
          <Select
            value={selectedWarehouse}
            onChange={(e) => setSelectedWarehouse(e.target.value)}
            placeholder={t('issue.selectWarehouseType')}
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
        <SlipField label={t('issue.warehouseCode')} error={fieldErrors.zone}>
          <Select
            value={selectedZone}
            onChange={(e) => setSelectedZone(e.target.value)}
            placeholder={t('issue.selectWarehouseCode')}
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
        <SlipField label={t('issue.issueDate')} error={fieldErrors.date} className={styles.fieldDate}>
          <DateInput selectedDate={selectedDate} onChange={setSelectedDate} />
        </SlipField>
        <SlipField label={t('issue.customer')} error={fieldErrors.customer} className={styles.fieldWide}>
          <Select
            value={selectedCustomer}
            onChange={(e) => setSelectedCustomer(e.target.value)}
            placeholder={t('issue.selectCustomer')}
            style={cellSelectStyle}
            components={selectParts}
          >
            {customers.map((customer, index) => (
              <option key={`customer-${index}`} value={customer.customerName}>
                {customer.customerName}
              </option>
            ))}
          </Select>
        </SlipField>
        <SlipField label={t('issue.employee')} error={fieldErrors.person} className={styles.fieldWide}>
          <Select
            value={selectedPerson}
            onChange={(e) => setSelectedPerson(e.target.value)}
            placeholder={t('issue.selectEmployee')}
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
        <div className={`${styles.error} ${styles.rowsError}`}>{t('issue.checkMissingRows')}</div>
      )}

      <div className={styles.tableScroll}>
        <table className={styles.table} aria-label={t('issue.productListTitle')}>
          <thead>
            <tr>
              <th style={{ width: 56 }}>{t('issue.colNo')}</th>
              <th>{t('issue.colProductName')}</th>
              <th className={styles.codeCol} style={{ width: '14%' }}>{t('issue.colProductId')}</th>
              <th style={{ width: '27%' }}>{t('issue.colLotOrPo')}</th>
              <th style={{ width: 64 }}>{t('issue.colUom')}</th>
              <th className={styles.num} style={{ width: '14%' }}>{t('issue.colIssueQty')}</th>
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
                      placeholder={t('issue.phProductName')}
                      aria-label={t('issue.colProductName')}
                      valueStyle={wrapValue}
                      components={selectParts}
                      // Danh sách mở ra vẫn hiển thị "[Lot Number] Tên sản phẩm" để dễ phân
                      // biệt, nhưng sau khi chọn xong ô đóng chỉ hiển thị tên sản phẩm cho gọn.
                      formatOptionLabel={(option, { context }) => context === 'menu' ? option.label : option.value}
                    >
                      {materialOptionNames.map((opt, i) => (
                        <option key={`material-${index}-${i}`} value={opt.name}>
                          {opt.label}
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
                  <SelectContainer>
                    <Select
                      value={row.purchaseOrderNumber}
                      onChange={(e) => handleLotNumberChange(index, e.target.value)}
                      placeholder={t('issue.colLotOrPo')}
                      aria-label={t('issue.colLotOrPo')}
                      components={selectParts}
                    >
                      {row.lotNumberList.map((lotNumber, i) => (
                        <option key={`lotNumber-${index}-${i}`} value={lotNumber}>
                          {lotNumber}
                        </option>
                      ))}
                    </Select>
                  </SelectContainer>
                  {rowErrors[index]?.purchaseOrderNumber && (
                    <div className={styles.error}>{rowErrors[index].purchaseOrderNumber}</div>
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
                    placeholder={t('issue.phIssueQty')}
                    aria-label={t('issue.colIssueQty')}
                    value={row.requestedQuantity}
                    onChange={(e) => updateRow(index, 'requestedQuantity', e.target.value)}
                  />
                  {row.existingQuantity !== null && (
                    <div className={styles.hint}>{t('issue.onHand', { qty: row.existingQuantity })}</div>
                  )}
                  {rowErrors[index]?.requestedQuantity && (
                    <div className={styles.error}>{rowErrors[index].requestedQuantity}</div>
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
        <AiOutlinePlus size={16} /> {t('issue.addRow')}
      </button>

      <div className={styles.summary}>
        <span className={styles.stat}>{t('issue.rows', { count: '' })}<strong>{rows.length}</strong></span>
        <span className={styles.stat}>{t('issue.totalQty', { count: '' })}<strong>{totalQuantity}</strong></span>
        <button type="button" className={styles.submit} onClick={createIssue}>
          {t('issue.submit')}
        </button>
      </div>
    </div>
  );
};

export default CreateGoodIssue;
