import React, { useEffect, useState, useRef, useMemo } from 'react';
import { FaTrash } from 'react-icons/fa';
import 'react-datepicker/dist/react-datepicker.css';
import ResultDistribution from './ReceiptDistribution/ReceiptDistribution.jsx';
import SelectContainer from '../../../../common/components/Selection/SelectContainer.jsx';
import Select from '../../../../common/components/Selection/Select.jsx';
import Tag from '../../../../common/components/Tag/Tag.jsx';
import clsx from 'clsx';
import styles from './InCompleteReceipt.module.scss'
import receiptLotApi from '../../../../api/receiptLotApi.js';
import { storageLevel } from '../../../../app/mockData/StorageLevelData.js';
import wareHouseApi from '../../../../api/wareHouseApi.js';
import { ClipLoader} from 'react-spinners';
import schedulingApi from '../../../../api/schedulingApi.js';
import { toast } from "react-toastify"; // Import toast for notifications
import "react-toastify/dist/ReactToastify.css";
import receiptSubLotApi from '../../../../api/receiptSubLotApi.js';
import useTranslation from '../../../../common/hooks/useTranslation';

// import {receiptDetailScheduling as receiptDetailSchedulingData} from '../../../../app/mockData/LocationData.js';

const InCompleteReceipt = ({ onButtonClick, onWarehouseChange, isComingFromViewResult, onApproveButtonClick, onUpdatingChange }) => {
    const { t } = useTranslation();

    const [receiptLots, setReceiptLots] = useState([]);
    const [selectedWarehouse, setSelectedWarehouse] = useState(null);
    const [warehouses, setWarehouses] = useState([]);
    const [warehouseId, setWarehouseId] = useState(null);
    const [receiptDetailScheduling, setReceiptDetailScheduling] = useState([]);
    const [loadingScheduling, setLoadingScheduling] = useState(false);
    const [loadingReceiptLot, setLoadingReceiptLot] = useState(false);
    const [updatedItems, setUpdatedItems] = useState([]);
    const [isUpdating, setIsUpdating] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [deleteIndex, setDeleteIndex] = useState(null);
    const [prevWarehouseId, setPrevWarehouseId] = useState(null);
    const [checkedLotIds, setCheckedLotIds] = useState(new Set());

    // Default: chọn tất cả các lô mỗi khi danh sách lô pending thay đổi (đổi kho / reload / reset sau khi duyệt)
    useEffect(() => {
        setCheckedLotIds(new Set(receiptLots.map(lot => lot.receiptLotId)));
    }, [receiptLots]);

    const toggleLotChecked = (lotId) => {
        setCheckedLotIds(prev => {
            const next = new Set(prev);
            if (next.has(lotId)) {
                next.delete(lotId);
            } else {
                next.add(lotId);
            }
            return next;
        });
    };

    const locationColorPalette = ['#2dd4bf', '#0a1830', '#5980a6', '#dc7010'];
    const locationOrder = useMemo(() => {
        const map = new Map();
        updatedItems.forEach((item) => {
            if (item.locationId && !map.has(item.locationId)) {
                map.set(item.locationId, map.size);
            }
        });
        return map;
    }, [updatedItems]);
    const getLocationColor = (locationId) => {
        if (!locationId || !locationOrder.has(locationId)) return 'transparent';
        return locationColorPalette[locationOrder.get(locationId) % locationColorPalette.length];
    };
    console.log("receiptDetailScheduling", receiptDetailScheduling);
    console.log("updatedItems", updatedItems);
    // Remove dataFetchedRef since we want to fetch data every time warehouse changes
    const schedulingFetchedRef = useRef({});
    
    // Update the parent component when selected warehouse changes
    useEffect(() => {
        if (selectedWarehouse && onWarehouseChange) {
            setWarehouseId(selectedWarehouse);
            onWarehouseChange(selectedWarehouse);
            // Save previous warehouse ID
            setPrevWarehouseId(selectedWarehouse);
        }
    }, [selectedWarehouse, onWarehouseChange]);

    // Function to fetch receipt detail scheduling
    const fetchReceiptDetailScheduling = async() => {
        if (!selectedWarehouse) return;

        const warehouseId = selectedWarehouse;

        // Skip API call if:
        // 1. Coming from viewResult AND
        // 2. We have data for this warehouse AND
        // 3. The warehouse hasn't changed
        if (isComingFromViewResult && 
            schedulingFetchedRef.current[warehouseId] && 
            warehouseId === prevWarehouseId) {
            return;
        }
        
        setLoadingScheduling(true);
        try {
            const receiptDetailScheduling = await schedulingApi.getReceiptDetailScheduling(warehouseId);
            // Chỉ giữ lại kết quả phân bổ của các lô đang được tick chọn ở panel trái
            const filteredScheduling = receiptDetailScheduling.filter(item => checkedLotIds.has(item.lotNumber));
            setReceiptDetailScheduling(filteredScheduling);
            // Initialize updated items with the fetched data
            const initialUpdatedItems = filteredScheduling.map(item => ({
                receiptSubLotId: item.receiptSublotId || "",
                materialId: item.materialId || "",
                materialName: item.materialName || "",
                importedQuantity: item.importedQuantity || 0,
                locationId: item.locationId || "",
                lotNumber: item.lotNumber || ""
            }));
            setUpdatedItems(initialUpdatedItems);
            toast.success(t('receipt.algoOk'), {
                position: "top-right",
                autoClose: 3000,
                hideProgressBar: false,
                closeOnClick: true,
                pauseOnHover: true,
                draggable: true,
                progress: undefined,
            });
            // Mark this warehouse's data as fetched
            schedulingFetchedRef.current[warehouseId] = true;
        } catch {
            toast.error(t('receipt.algoFail'), {
                position: "top-right",
                autoClose: 3000,
                hideProgressBar: false,
                closeOnClick: true,
                pauseOnHover: true,
                draggable: true,
                progress: undefined,
            });
        } finally {
            setLoadingScheduling(false);
        }
    };
    
   
    

    // Make the function available to parent component via prop
    useEffect(() => {
        if (onButtonClick) {
            onButtonClick(fetchReceiptDetailScheduling);
        }
    }, [onButtonClick, selectedWarehouse, checkedLotIds]);

    // Make the approve action available to parent component via prop
    useEffect(() => {
        if (onApproveButtonClick) {
            onApproveButtonClick(updateReceiptSublots);
        }
    }, [onApproveButtonClick, updatedItems]);

    // Let parent know when the approve action is in flight (to disable its button)
    useEffect(() => {
        if (onUpdatingChange) {
            onUpdatingChange(isUpdating);
        }
    }, [onUpdatingChange, isUpdating]);

    useEffect(() => {
        const fetchReceiptLot = async() => {
            if (!selectedWarehouse) return;
            
            setLoadingReceiptLot(true);
            try {
                const receiptLotList = await receiptLotApi.getReceiptLotsPending(warehouseId);
                setReceiptLots(receiptLotList);
            } catch (error) {
                console.error("Error fetching receipt lot data:", error);
            } finally {
                setLoadingReceiptLot(false);
            }
        };

        fetchReceiptLot();
    }, [warehouseId]); // Add selectedWarehouse as dependency

    // Separate useEffect for initial warehouse list fetch
    useEffect(() => {
        const fetchWarehouses = async() => {
            try {
                const wareHouseList = await wareHouseApi.getAllWarehouseNameId();
                setWarehouses(wareHouseList);
            } catch (error) {
                console.error("Error fetching warehouse data:", error);
            }
        };

        fetchWarehouses();
    }, []); // Only fetch warehouses once on component mount
    
    
    // Handle warehouse selection change
    const handleWarehouseChange = (e) => {
        setSelectedWarehouse(e.target.value);
    };

    // Một số kho hàng có thể trùng tên (do mở rộng thêm kho mới), nên cần bổ sung
    // mã kho vào nhãn hiển thị để phân biệt các lựa chọn trùng tên trên Selection Box
    const warehouseNameCounts = useMemo(() => {
        const counts = new Map();
        warehouses.forEach(w => counts.set(w.warehouseName, (counts.get(w.warehouseName) || 0) + 1));
        return counts;
    }, [warehouses]);
    const getWarehouseLabel = (warehouse) =>
        warehouseNameCounts.get(warehouse.warehouseName) > 1
            ? `${warehouse.warehouseName} (${warehouse.warehouseId})`
            : warehouse.warehouseName;
    
    // Handle changes to editable fields
    const handleItemChange = (index, field, value) => {
        // Update the data for API submission
        const updatedItemsList = [...updatedItems];
        updatedItemsList[index][field] = value;
        setUpdatedItems(updatedItemsList);
    };
    
    // Function to delete an item from the list
    const deleteItem = (index) => {
        setDeleteIndex(index);
        setShowDeleteModal(true);
    };
    
    // Confirm deletion
    const confirmDelete = () => {
        if (deleteIndex !== null) {
            const updatedItemsList = [...updatedItems];
            updatedItemsList.splice(deleteIndex, 1);
            setUpdatedItems(updatedItemsList);
            setShowDeleteModal(false);
            setDeleteIndex(null);
        }
    };
    
    // Cancel deletion
    const cancelDelete = () => {
        setShowDeleteModal(false);
        setDeleteIndex(null);
    };
    
    // Function to update receipt sublots
    const updateReceiptSublots = async () => {
        setIsUpdating(true);
        
        try {
            const updatedReceiptSubLot = {
                receiptSubLots: updatedItems.map(item => ({
                    receiptSubLotId: item.receiptSubLotId,
                    materialId: item.materialId,
                    locationId: item.locationId,
                    importedQuantity: item.importedQuantity,
                    lotNumber: item.lotNumber
                }))
            }
            console.log("updatedReceiptSubLot", updatedReceiptSubLot);
            // Call API to update the material lot adjustment
            await receiptSubLotApi.updateReceiptSubLot(updatedReceiptSubLot);

            // Sau khi phân bổ vị trí xong, chuyển các lô ĐÃ THỰC SỰ được phân bổ trong lượt này
            // (lotNumber xuất hiện trong updatedItems) từ "Pending" sang "InProgress" để chúng
            // hiển thị trong "Quản lý nhập kho". Chỉ xử lý các lô đó, không phải toàn bộ
            // receiptLots đang chờ của kho hàng, vì có thể còn lô chưa được giải thuật phân bổ.
            const approvedLotIds = new Set(updatedItems.map(item => item.lotNumber));
            const lotsToTransition = receiptLots.filter(lot => approvedLotIds.has(lot.receiptLotId));
            const statusResults = await Promise.allSettled(
                lotsToTransition.map(lot =>
                    receiptLotApi.updateReceiptLotStatus({
                        receiptLotId: lot.receiptLotId,
                        receiptLotStatus: "InProgress"
                    })
                )
            );
            statusResults.forEach((result, index) => {
                if (result.status === 'rejected' || result.value === false) {
                    console.error("Failed to update receipt lot status:", lotsToTransition[index]?.receiptLotId, result);
                }
            });

            toast.success(t('receipt.approveListOk'), {
                position: "top-right",
                autoClose: 3000,
                hideProgressBar: false,
                closeOnClick: true,
                pauseOnHover: true,
                draggable: true,
                progress: undefined,
            });
            
            // Reset all form values and data
            setUpdatedItems([]);
            setSelectedWarehouse(null);
            setWarehouseId(null);
            setReceiptLots([]);
            setReceiptDetailScheduling([]);
            setDeleteIndex(null);
            setShowDeleteModal(false);
            // Reset the scheduling fetched reference to trigger new data fetch
            schedulingFetchedRef.current = {};
        }
        catch {
            toast.error(t('receipt.approveFail'), {
                position: "top-right",
                autoClose: 3000,
                hideProgressBar: false,
                closeOnClick: true,
                pauseOnHover: true,
                draggable: true,
                progress: undefined,
            });
        } finally {
            setIsUpdating(false);
        }
    };
        
    return (
        <div>
            <div className={styles.layout}>
                <aside className={styles.panel}>
                    <div className={styles.panelTop}>
                        <label className={styles.warehouseLabel}>{t('receipt.warehouse')}</label>
                        <SelectContainer>
                            <Select
                                value={selectedWarehouse}
                                onChange={handleWarehouseChange}
                                required
                            >
                                <option value="" disabled selected>{t('receipt.selectWarehouseType')}</option>
                                {warehouses.map((warehouse, index) => (
                                    <option key={`warehouse-${index}`} value={warehouse.warehouseId}>
                                        {getWarehouseLabel(warehouse)}
                                    </option>
                                ))}
                            </Select>
                        </SelectContainer>
                    </div>

                    <div className={styles.sectionHead}>
                        <h2 className={styles.sectionTitle}>{t('receipt.lotListTitle')}</h2>
                        <Tag variant="neutral">{t('receipt.lotCountSel', { checked: checkedLotIds.size, total: receiptLots.length })}</Tag>
                    </div>

                    <div className={styles.lotScroll}>
                        {loadingReceiptLot ? (
                            <div className={styles.center}>
                                <ClipLoader size={35} color="var(--color-teal)" />
                            </div>
                        ) : (
                            receiptLots.map((item) => (
                                <div className={styles.lotRow} key={item.receiptLotId}>
                                    <div className={styles.lotHead}>
                                        <input
                                            type="checkbox"
                                            className={styles.lotCheckbox}
                                            checked={checkedLotIds.has(item.receiptLotId)}
                                            onChange={() => toggleLotChecked(item.receiptLotId)}
                                            aria-label={t('receipt.selectLotAria', { id: item.receiptLotId })}
                                        />
                                        <span className={styles.lotCode}>{item.receiptLotId}</span>
                                        <span className={styles.floorTag}>
                                            <span className={styles.floorDot} style={{ backgroundColor: storageLevel[item.storageLevel] }} />
                                            {t('receipt.incFloor', { n: item.storageLevel })}
                                        </span>
                                    </div>
                                    <div className={styles.lotName}>{item.materialName}</div>
                                    <dl className={styles.lotMeta}>
                                        <div><dt>{t('receipt.incProductId')}</dt><dd>{item.materialId}</dd></div>
                                        <div><dt>{t('receipt.incImportQty')}</dt><dd>{item.importedQuantity}</dd></div>
                                    </dl>
                                </div>
                            ))
                        )}
                    </div>
                </aside>

                <section className={styles.panel}>
                    <div className={styles.sectionHead}>
                        <h2 className={styles.sectionTitle}>{t('receipt.allocResultTitle')}</h2>
                        <Tag variant="accent">
                            {t('receipt.totalStorageQty', { count: updatedItems.reduce((sum, item) => sum + (Number(item.importedQuantity) || 0), 0) })}
                        </Tag>
                    </div>
                    {updatedItems.length > 0 && !loadingScheduling && (
                        <p className={styles.hint}>{t('receipt.locationColorHint')}</p>
                    )}

                    <div className={styles.tableScroll}>
                        {loadingScheduling ? (
                            <div className={styles.center}>
                                <ClipLoader size={35} color="var(--color-teal)" />
                            </div>
                        ) : updatedItems.length === 0 ? (
                            <div className={styles.emptyState}>
                                {t('receipt.noAllocResult')}
                            </div>
                        ) : (
                            <table className={styles.table}>
                                <thead>
                                    <tr>
                                        <th className={styles.colNo}>{t('receipt.colNo')}</th>
                                        <th className={styles.colLoc}>{t('receipt.colLocation')}</th>
                                        <th className={styles.colLot}>{t('receipt.colLot')}</th>
                                        <th>{t('receipt.colProductName')}</th>
                                        <th className={styles.colQty}>{t('receipt.colStorageQty')}</th>
                                        <th className={styles.colDel}></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {updatedItems.map((item, index) => (
                                        <tr key={index}>
                                            <td className={styles.num}>{index + 1}</td>
                                            <td className={styles.locCell} style={{ boxShadow: `inset 4px 0 0 ${getLocationColor(item.locationId)}` }}>
                                                <input
                                                    type="text"
                                                    className={styles.cellInput}
                                                    value={item.locationId || ''}
                                                    onChange={(e) => handleItemChange(index, 'locationId', e.target.value)}
                                                />
                                            </td>
                                            <td>{item.lotNumber}</td>
                                            <td>
                                                <div className={styles.prodName}>{item.materialName}</div>
                                                <div className={styles.prodCode}>{item.materialId}</div>
                                            </td>
                                            <td>
                                                <input
                                                    type="number"
                                                    className={clsx(styles.cellInput, styles.qtyInput)}
                                                    value={item.importedQuantity || 0}
                                                    onChange={(e) => handleItemChange(index, 'importedQuantity', parseInt(e.target.value) || 0)}
                                                    min="0"
                                                />
                                            </td>
                                            <td>
                                                <button type="button" className={styles.deleteBtn} onClick={() => deleteItem(index)} aria-label={t('common.delete')}>
                                                    <FaTrash size={14} />
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </section>
            </div>
                    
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
                                <h4 style={{marginTop: 0}}>{t('receipt.confirmDeleteTitle')}</h4>
                                <p>{t('receipt.confirmDeleteBody')}</p>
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
                                        {t('common.cancel')}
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
                                        {t('common.delete')}
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                   </div>



    
    );
};

export default InCompleteReceipt;