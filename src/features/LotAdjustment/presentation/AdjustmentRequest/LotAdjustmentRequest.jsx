import React, { useState, useEffect, useMemo } from 'react';
import { FaTrash, FaChevronDown } from 'react-icons/fa';
import clsx from 'clsx';
import SelectContainer from '../../../../common/components/Selection/SelectContainer.jsx';
import Select from '../../../../common/components/Selection/Select.jsx';
import DateInput from '../../../../common/components/DateInput/DateInput.jsx';
import Tag from '../../../../common/components/Tag/Tag.jsx';
import wareHouseApi from '../../../../api/wareHouseApi.js';
import employeeApi from '../../../../api/employeeApi.js';
import materialApi from '../../../../api/materialApi.js';
import materialLotApi from '../../../../api/materiaLotApi.js';
import { reasonData, reasonMapData } from '../../../../app/mockData/reasonData.js';
import lotAdjustmentApi from '../../../../api/lotAdjustmentApi.js';
import { adjustmentTypeMap, AdjustmentType } from '../../../../app/mockData/AdjustmentType.js';
import { stockTakeStatusColor } from '../../../../app/mockData/StockTakeStatusData.js';
import materialSubLotApi from '../../../../api/materialSubLotApi.js';
import { getApiErrorMessage } from '../../../../api/apiError.js';
import useTranslation from '../../../../common/hooks/useTranslation';
import { reasonLabelKey, adjustmentTypeLabelKey, varianceStatusLabelKey, resolveLabel } from '../../../../common/i18n/labels';
import { toast } from "react-toastify"; // Import toast for notifications
import "react-toastify/dist/ReactToastify.css";
import { ClipLoader} from 'react-spinners';
import styles from './LotAdjustmentRequest.module.scss';


const getVariance = (existingQuantity, realQuantity) => (Number(realQuantity) || 0) - (Number(existingQuantity) || 0);
const getVarianceStatus = (variance) => (variance === 0 ? 'Khớp' : variance < 0 ? 'Thiếu' : 'Dư');

// Chuỗi i18n có dấu ':' cuối; nhãn đặt phía trên ô nên không cần
const noColon = (text) => text.replace(/:$/, '');

const RequestLotAdjustment = () => {
    const { t } = useTranslation();
    const [selectedDate, setSelectedDate] = useState(null);
    const [selectedWarehouse, setSelectedWarehouse] = useState(null);
    const [selectedZone, setSelectedZone] = useState(null);
    const [selectedPerson, setSelectedPerson] = useState(null);
    const [selectedLotNumber, setSelectedLotNumber] = useState(null);
    const [selectedReason, setSelectedReason] = useState(null);
    const [selectedLotAdjustmentType, setSelectedLotAdjustmentType] = useState(null);
    const [wareHouses, setWareHouses] = useState([]);
    // Một số kho hàng trùng tên (do mở rộng thêm kho mới), nên chỉ hiển thị mỗi tên 1 lần
    // trên Select "Kho hàng"; việc phân biệt các kho trùng tên do người dùng chọn tiếp ở "Mã kho hàng"
    const uniqueWarehouseNames = useMemo(
        () => Array.from(new Set(wareHouses.map(w => w.warehouseName))),
        [wareHouses]
    );
    const [people, setPeople] = useState([]);
    const [lotNumbers, setLotNumbers] = useState([]);
    const [isDetailsVisible, setIsDetailsVisible] = useState(true);
    const [error, setError] = useState('');
    const [fieldErrors, setFieldErrors] = useState({});
    const [hasSubmitted, setHasSubmitted] = useState(false);
    const [material, setMaterial] = useState(null);
    const [unit, setUnit] = useState(null);
    const [note, setNote] = useState(null);
    const [subLots, setSubLots] = useState([]);
    const [realQuantities, setRealQuantities] = useState([]);
    const [lotAdjustmentId, setLotAdjustmentId] = useState(null);
    // Add loading states for different API operations
    const [isInitialLoading, setIsInitialLoading] = useState(false);
    const [isLotLoading, setIsLotLoading] = useState(false);
    const [isLotDetailsLoading, setIsLotDetailsLoading] = useState(false);
    const [isCreateLoading, setIsCreateLoading] = useState(false);
    const [isUpdateLoading, setIsUpdateLoading] = useState(false);
    // Add state for delete confirmation modal
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [deleteIndex, setDeleteIndex] = useState(null);

    useEffect(() => {
        const GetApi = async() => {
            setIsInitialLoading(true);
            try {
                const wareHouseList = await wareHouseApi.getAllWarehouseNameId();
                const employeeList = await employeeApi.getAllEmployeeNameId();

                setPeople(employeeList);
                setWareHouses(wareHouseList);
            } catch (error) {
                console.error("Error fetching initial data:", error);
                toast.error(t('inventory.initialLoadFail'));
            } finally {
                setIsInitialLoading(false);
            }
        };

        GetApi();
      }, []);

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
        setSelectedZone(codesForSelectedWarehouse[0] || null);
    }, [selectedWarehouse, wareHouses]);

    useEffect(() => {
        const getMaterialLotList = async() => {
            if (!selectedZone) return;

            setIsLotLoading(true);
            try {
                const lotNumberList = await materialLotApi.GetLotNumbersByWarehouseId(selectedZone);

                setLotNumbers(lotNumberList);
            } catch (error) {
                console.error("Error fetching material lots:", error);
                toast.error(t('inventory.lotListLoadFail'));
            } finally {
                setIsLotLoading(false);
            }
        }
        getMaterialLotList();
    }, [selectedZone])

    useEffect(() => {
        const getMaterialLotById = async() => {
            try {
                if (selectedLotNumber) {
                    setIsLotDetailsLoading(true);
                    const materialId = await materialLotApi.getMaterialIdByLotNumber(selectedLotNumber);
                    const materialSubLotsByLotNumber = await materialSubLotApi.getMaterialSubLotsByLotNumber(selectedLotNumber);
                    const materialById = await materialApi.getMaterialById(materialId);
                    const unitByMaterialId = await materialApi.getUnitByMaterialId(materialId);
                    const note = materialById?.properties?.find(prop => prop.propertyName?.trim() === "Note")?.propertyValue || "";

                    // Initialize real quantities array with objects containing realQuantity and locationId
                    const initialRealQuantities = materialSubLotsByLotNumber.map(subLot => ({
                        materialSubLotId: subLot.materialSubLotId,
                        previousQuantity: subLot.existingQuantity,
                        realQuantity: subLot.realTimeQuality || subLot.existingQuantity || 0,
                        locationId: subLot.locationId
                    }));

                    setRealQuantities(initialRealQuantities);
                    setNote(note);
                    setUnit(unitByMaterialId)
                    setSubLots(materialSubLotsByLotNumber);
                    setMaterial(materialById);
                }
            } catch (error) {
                console.error("Error fetching material lot by ID:", error);
                toast.error(t('inventory.lotDetailLoadFail'));
            } finally {
                setIsLotDetailsLoading(false);
            }
        }

        getMaterialLotById();
    }, [selectedLotNumber])

    // Handle change for a specific sublot's real quantity
    const handleRealQuantityChange = (index, value) => {
        setRealQuantities(prev => {
            const newQuantities = [...prev];
            newQuantities[index] = {
                ...newQuantities[index],
                realQuantity: parseInt(value) || 0
            };
            return newQuantities;
        });
    };

    // Function to initiate row deletion by showing confirmation modal
    const deleteItem = (index) => {
        setDeleteIndex(index);
        setShowDeleteModal(true);
    };

    // Confirm deletion
    const confirmDelete = () => {
        if (deleteIndex !== null) {
            // Remove the sublot at the specified index
            setSubLots(prev => prev.filter((_, i) => i !== deleteIndex));
            // Remove the corresponding real quantity
            setRealQuantities(prev => prev.filter((_, i) => i !== deleteIndex));
            // Close modal and reset index
            setShowDeleteModal(false);
            setDeleteIndex(null);
        }
    };

    // Cancel deletion
    const cancelDelete = () => {
        setShowDeleteModal(false);
        setDeleteIndex(null);
    };

    useEffect(() => {
        if (error && (selectedWarehouse || selectedZone || selectedLotNumber || selectedPerson || selectedDate || selectedReason || selectedLotAdjustmentType)) {
          setError('');
        }
        if (hasSubmitted) {
          setFieldErrors({});
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [selectedWarehouse, selectedZone, selectedLotNumber, selectedPerson, selectedDate, selectedReason, selectedLotAdjustmentType]);

      const validateRequestForm = () => {
        const nextFieldErrors = {};
        if (!selectedWarehouse) nextFieldErrors.warehouse = t('inventory.valWarehouse');
        if (!selectedZone) nextFieldErrors.zone = t('inventory.valWarehouseCode');
        if (!selectedLotNumber) nextFieldErrors.lot = t('inventory.valLot');
        if (!selectedLotAdjustmentType) nextFieldErrors.type = t('inventory.valType');
        if (!selectedReason) nextFieldErrors.reason = t('inventory.valReason');
        if (!selectedPerson) nextFieldErrors.person = t('inventory.valEmployee');
        if (!selectedDate) nextFieldErrors.date = t('inventory.valDate');
        setFieldErrors(nextFieldErrors);
        return Object.keys(nextFieldErrors).length === 0;
      };

      const createLotAdjustment = async () => {
        setHasSubmitted(true);
        if (!validateRequestForm()) {
          toast.error(t('inventory.createFail'), {
            position: "top-right",
            autoClose: 3000,
            hideProgressBar: false,
            closeOnClick: true,
            pauseOnHover: true,
            draggable: true,
            progress: undefined,
          });
          return;
        }

        setError('');

        try {
          setIsCreateLoading(true);
          const employeeId = people.find(x => x.employeeName === selectedPerson).employeeId;
          const newLotAdjustment = {
            warehouseId: selectedZone,
            employeeId: employeeId,
            adjustmentDate: selectedDate,
            lotNumber : selectedLotNumber,
            reason : reasonMapData[selectedReason],
            adjustmentType : adjustmentTypeMap[selectedLotAdjustmentType],
            note: '--'
          }
          const lotAdjustmentId = await lotAdjustmentApi.createNewStockTake(newLotAdjustment);
          setLotAdjustmentId(lotAdjustmentId);
          toast.success(t('inventory.createOk'), {
            position: "top-right",
            autoClose: 3000,
            hideProgressBar: false,
            closeOnClick: true,
            pauseOnHover: true,
            draggable: true,
            progress: undefined,
          });
        } catch (err) {
          setError(getApiErrorMessage(err, t('inventory.createError')));
        } finally {
          setIsCreateLoading(false);
        }

      };

      const updateMaterialLotAdjustment = async() => {
        const hasChanges = subLots.some((subLot, index) => {
            const currentRealQuantity = realQuantities[index]?.realQuantity || 0;
            return currentRealQuantity !== (subLot.realTimeQuality || 0);
        });

        if (!hasChanges) {
            toast.info(t('inventory.noChangesToApprove'), {
                position: "top-right",
                autoClose: 3000,
                hideProgressBar: false,
                closeOnClick: true,
                pauseOnHover: true,
                draggable: true,
                progress: undefined,
            });
            return;
        }

        try {
            setIsUpdateLoading(true);
            const updatedMaterialLotAdjustment = {
                lotNumber: selectedLotNumber,
                stockTakeId: lotAdjustmentId,
                materialSubLots: realQuantities.map((item, index) => ({
                    ...item,
                    subLotStatus: subLots[index]?.subLotStatus,
                    unitOfMeasure: subLots[index]?.unitOfMeasure,
                })),
            }
            // Call API to update the stock take with the entered real quantities
            await lotAdjustmentApi.updateStockTake(updatedMaterialLotAdjustment);
            toast.success(t('inventory.approveOk'), {
                position: "top-right",
                autoClose: 3000,
                hideProgressBar: false,
                closeOnClick: true,
                pauseOnHover: true,
                draggable: true,
                progress: undefined,
            });

            // Reset all form values and data
            setSelectedDate(null);
            setSelectedWarehouse(null);
            setSelectedZone(null);
            setSelectedPerson(null);
            setSelectedLotNumber(null);
            setSelectedReason(null);
            setSelectedLotAdjustmentType(null);
            setMaterial(null);
            setUnit(null);
            setNote(null);
            setSubLots([]);
            setRealQuantities([]);
            setLotAdjustmentId(null);
            setIsDetailsVisible(true);
            setError('');
            setFieldErrors({});
            setHasSubmitted(false);
        }
        catch (err) {
            setError(getApiErrorMessage(err, t('inventory.approveError')));
        } finally {
            setIsUpdateLoading(false);
        }
      }

      const totalQuantity = subLots.reduce((sum, item) => sum + (Number(item.existingQuantity) || 0), 0);

    return (
        <div className={styles.layout}>
            {/* Left Section - Request Form */}
            <aside className={styles.panel}>
                <div className={styles.panelHead}>
                    <h2 className={styles.panelTitle}>{t('inventory.formTitle')}</h2>
                </div>

                {isInitialLoading && (
                    <div className={styles.center}>
                        <ClipLoader color="var(--color-teal)" size={35} />
                    </div>
                )}

                {!isInitialLoading && (
                    <>
                        <div className={styles.field}>
                            <label className={clsx(styles.label, styles.required)}>{noColon(t('inventory.warehouse'))}</label>
                            <SelectContainer>
                            <Select
                                value={selectedWarehouse}
                                onChange={(e) => setSelectedWarehouse(e.target.value)}
                                placeholder={t('inventory.selectWarehouseType')}
                                >
                                {uniqueWarehouseNames.map((warehouseName, index) => (
                                    <option key = {`warehouse-${index}`} value= {warehouseName}>
                                    {warehouseName}
                                    </option>
                                ))}
                            </Select>
                            </SelectContainer>
                        </div>
                        {fieldErrors.warehouse && <div className={styles.error}>{fieldErrors.warehouse}</div>}

                        <div className={styles.field}>
                            <label className={clsx(styles.label, styles.required)}>{noColon(t('inventory.warehouseCode'))}</label>
                            <SelectContainer>
                            <Select
                                value={selectedZone}
                                onChange={(e) => setSelectedZone(e.target.value)}
                                placeholder={t('inventory.selectWarehouseCode')}
                                >
                                {wareHouses
                                    .filter((warehouse) => warehouse.warehouseName === selectedWarehouse)
                                    .map((warehouse, index) => (
                                        <option key = {`wareHouses-${index}`} value= {warehouse.warehouseId}>
                                        {warehouse.warehouseId}
                                        </option>
                                    ))}
                            </Select>
                            </SelectContainer>
                        </div>
                        {fieldErrors.zone && <div className={styles.error}>{fieldErrors.zone}</div>}

                        <div className={styles.field}>
                            <label className={clsx(styles.label, styles.required)}>{noColon(t('inventory.lot'))}</label>
                            <SelectContainer>
                                <Select
                                value={selectedLotNumber}
                                onChange={(e) => setSelectedLotNumber(e.target.value)}
                                placeholder={t('inventory.selectLot')}
                                disabled={isLotLoading}
                                >
                                {isLotLoading ? (
                                    <option>{t('common.loading')}</option>
                                ) : (
                                    lotNumbers.map((lotNumber, index) => (
                                        <option key = {`lotNumber-${index}`} value= {lotNumber}>
                                        {lotNumber}
                                        </option>
                                    ))
                                )}
                                </Select>
                                {isLotLoading && (
                                    <div style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)' }}>
                                        <ClipLoader color="var(--color-teal)" size={15} />
                                    </div>
                                )}
                            </SelectContainer>
                        </div>
                        {fieldErrors.lot && <div className={styles.error}>{fieldErrors.lot}</div>}

                        <div className={styles.field}>
                            <label className={clsx(styles.label, styles.required)}>{noColon(t('inventory.type'))}</label>
                            <SelectContainer>
                                <Select placeholder={t('inventory.selectType')}
                                        value={selectedLotAdjustmentType}
                                        onChange={(e) => setSelectedLotAdjustmentType(e.target.value)}
                                >
                                        {AdjustmentType.map((adjustmentType, index) => (
                                        <option key = {`adjustmentType-${index}`} value= {adjustmentType}>
                                        {resolveLabel(adjustmentTypeLabelKey, adjustmentType, t)}
                                        </option>
                                    ))}

                                </Select>
                            </SelectContainer>
                        </div>
                        {fieldErrors.type && <div className={styles.error}>{fieldErrors.type}</div>}

                        <div className={styles.field}>
                            <label className={clsx(styles.label, styles.required)}>{noColon(t('inventory.reason'))}</label>
                            <SelectContainer>
                            <Select
                                value={selectedReason}
                                onChange={(e) => setSelectedReason(e.target.value)}
                                placeholder={t('inventory.selectReason')}
                                >
                                {reasonData.map((reason, index) => (
                                    <option key = {`reason-${index}`} value={reason}>
                                    {resolveLabel(reasonLabelKey, reason, t)}
                                    </option>
                                ))}
                            </Select>
                            </SelectContainer>
                        </div>
                        {fieldErrors.reason && <div className={styles.error}>{fieldErrors.reason}</div>}

                        <div className={styles.field}>
                            <label className={clsx(styles.label, styles.required)}>{noColon(t('inventory.employee'))}</label>
                            <SelectContainer>
                            <Select
                                value={selectedPerson}
                                onChange={(e) => setSelectedPerson(e.target.value)}
                                placeholder={t('inventory.selectEmployee')}
                                >
                                {people.map((person, index) => (
                                    <option key = {`person-${index}`} value={person.employeeName}>
                                    {person.employeeName}
                                    </option>
                                ))}
                            </Select>
                            </SelectContainer>
                        </div>
                        {fieldErrors.person && <div className={styles.error}>{fieldErrors.person}</div>}

                        <div className={styles.field}>
                            <label className={clsx(styles.label, styles.required)}>{noColon(t('inventory.performedDate'))}</label>
                            <SelectContainer>
                                <DateInput
                                    selectedDate={selectedDate}
                                    onChange={setSelectedDate}
                                />
                            </SelectContainer>
                        </div>
                        {fieldErrors.date && <div className={styles.error}>{fieldErrors.date}</div>}

                        {error && <div className={styles.error} role="alert">{error}</div>}

                        <button type="button" className={styles.primary} onClick={createLotAdjustment} disabled={isCreateLoading}>
                            {isCreateLoading ? (
                                <ClipLoader color="#ffffff" size={20} />
                            ) : (
                                t('inventory.createRequest')
                            )}
                        </button>
                    </>
                )}
            </aside>

            {/* Right Section - Check Detail */}
            <section className={styles.panel}>
                <div className={styles.panelHead}>
                    <h2 className={styles.panelTitle}>{t('inventory.detailTitle')}</h2>
                    <button
                        type="button"
                        onClick={() => setIsDetailsVisible(!isDetailsVisible)}
                        className={styles.chevronButton}
                        aria-expanded={isDetailsVisible}
                    >
                        <FaChevronDown size={16} className={clsx(styles.chevronIcon, isDetailsVisible && styles.chevronOpen)} />
                    </button>
                </div>

                {isDetailsVisible && (
                    <>
                    {isLotDetailsLoading ? (
                        <div className={styles.center}>
                            <ClipLoader color="var(--color-teal)" size={40} />
                        </div>
                    ) : (
                        <>
                        <dl className={styles.facts}>
                            <div><dt>{noColon(t('inventory.lotCode'))}</dt><dd>{selectedLotNumber || ''}</dd></div>
                            <div><dt>{noColon(t('inventory.type'))}</dt><dd>{selectedLotAdjustmentType ? resolveLabel(adjustmentTypeLabelKey, selectedLotAdjustmentType, t) : ''}</dd></div>
                            <div><dt>{noColon(t('inventory.totalQuantity'))}</dt><dd>{subLots.length > 0 ? totalQuantity : ''}</dd></div>
                            <div><dt>{noColon(t('inventory.performedDate'))}</dt><dd>{selectedDate ? new Date(selectedDate).toLocaleString() : ''}</dd></div>
                            <div><dt>{noColon(t('inventory.product'))}</dt><dd>{material?.materialName || ''}</dd></div>
                            <div><dt>{noColon(t('inventory.productCode'))}</dt><dd>{material?.materialId || ''}</dd></div>
                            <div><dt>{noColon(t('inventory.uom'))}</dt><dd>{unit || ''}</dd></div>
                            <div><dt>{noColon(t('inventory.note'))}</dt><dd>{note === "None" ? "--" : note}</dd></div>
                        </dl>

                        <div className={styles.panelHead}>
                            <h3 className={styles.panelTitle}>{t('inventory.checkAtLocation')}</h3>
                            <Tag variant="neutral">{t('inventory.locationsCount', { count: subLots.length })}</Tag>
                        </div>

                        <div className={styles.tableScroll}>
                            {subLots.length === 0 ? (
                                <div className={styles.emptyState}>{t('inventory.noLocations')}</div>
                            ) : (
                            <table className={styles.table}>
                                <thead>
                                    <tr>
                                        <th className={styles.colNo}>{t('inventory.colNo')}</th>
                                        <th>{t('inventory.colLocation')}</th>
                                        <th className={styles.num}>{t('inventory.colOnHand')}</th>
                                        <th className={styles.colQty}>{t('inventory.colActual')}</th>
                                        <th className={styles.num}>{t('inventory.colDiff')}</th>
                                        <th>{t('inventory.colNote')}</th>
                                        <th className={styles.colDel}></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {subLots.map((item, index) => {
                                        const realQuantity = realQuantities[index]?.realQuantity || 0;
                                        const variance = getVariance(item.existingQuantity, realQuantity);
                                        const status = getVarianceStatus(variance);
                                        return (
                                        <tr key={index}>
                                            <td className={styles.cellNo}>{index + 1}</td>
                                            <td>{item.locationId}</td>
                                            <td className={styles.num}>{item.existingQuantity}</td>
                                            <td>
                                                <input
                                                    className={styles.cellInput}
                                                    type="number"
                                                    min="0"
                                                    step="1"
                                                    value={realQuantity}
                                                    onChange={(e) => handleRealQuantityChange(index, e.target.value)}
                                                />
                                            </td>
                                            <td className={styles.num}>
                                                <span style={{ color: stockTakeStatusColor[status], fontWeight: 700 }}>
                                                    {variance > 0 ? `+${variance}` : variance}
                                                </span>
                                            </td>
                                            <td>
                                                <span className={styles.statusPill} style={{ '--pill': stockTakeStatusColor[status] }}>
                                                    {resolveLabel(varianceStatusLabelKey, status, t)}
                                                </span>
                                            </td>
                                            <td>
                                                <button type="button" className={styles.deleteBtn} onClick={() => deleteItem(index)} aria-label={`${t('inventory.delete')} ${item.locationId}`}>
                                                    <FaTrash size={14} />
                                                </button>
                                            </td>
                                        </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                            )}
                        </div>

                        <div className={styles.footer}>
                            <button
                                type="button"
                                className={styles.primary}
                                onClick={updateMaterialLotAdjustment}
                                disabled={isUpdateLoading || !lotAdjustmentId}
                            >
                                {isUpdateLoading ? (
                                    <ClipLoader color="#ffffff" size={20} />
                                ) : (
                                    t('inventory.approve')
                                )}
                            </button>
                        </div>
                        </>
                    )}
                    </>
                )}
            </section>

            {/* Delete Confirmation Modal */}
            {showDeleteModal && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    backgroundColor: 'var(--color-overlay)',
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center',
                    zIndex: 1000
                }}>
                    <div style={{
                        backgroundColor: 'var(--color-surface)',
                        padding: '20px',
                        borderRadius: '8px',
                        width: '300px',
                        boxShadow: 'var(--shadow-lg)'
                    }}>
                        <h4 style={{marginTop: 0}}>{t('inventory.confirmDeleteTitle')}</h4>
                        <p>{t('inventory.confirmDeleteBody')}</p>
                        <div style={{display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px'}}>
                            <button
                                onClick={cancelDelete}
                                style={{
                                    padding: '8px 16px',
                                    border: '1px solid var(--color-border)',
                                    borderRadius: '4px',
                                    backgroundColor: 'var(--color-surface-2)',
                                    cursor: 'pointer'
                                }}
                            >
                                {t('inventory.cancel')}
                            </button>
                            <button
                                onClick={confirmDelete}
                                style={{
                                    padding: '8px 16px',
                                    border: 'none',
                                    borderRadius: '4px',
                                    backgroundColor: 'var(--status-error)',
                                    color: 'white',
                                    cursor: 'pointer'
                                }}
                            >
                                {t('inventory.delete')}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default RequestLotAdjustment;
