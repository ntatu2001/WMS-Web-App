import React, { useEffect, useState, useRef, useMemo } from 'react';
import { FaTrash } from 'react-icons/fa';
import 'react-datepicker/dist/react-datepicker.css';
import SelectContainer from '../../../../common/components/Selection/SelectContainer.jsx';
import Select from '../../../../common/components/Selection/Select.jsx';
import Tag from '../../../../common/components/Tag/Tag.jsx';
import clsx from 'clsx';
import styles from './InCompleteIssue.module.scss'
import issueLotApi from '../../../../api/issueLotApi.js';
import wareHouseApi from '../../../../api/wareHouseApi.js';
import { ClipLoader} from 'react-spinners';
import schedulingApi from '../../../../api/schedulingApi.js';
import { toast } from "react-toastify"; // Import toast for notifications
import "react-toastify/dist/ReactToastify.css";
import issueSubLotApi from '../../../../api/issueSubLotApi.js';
import useTranslation from '../../../../common/hooks/useTranslation';

const InCompleteIssue = ({ onButtonClick, onWarehouseChange, isComingFromViewResult, onApproveButtonClick, onUpdatingChange }) => {
    const { t } = useTranslation();

    const [issueLots, setIssueLots] = useState([]);
    const [selectedWarehouse, setSelectedWarehouse] = useState(null);
    const [warehouses, setWarehouses] = useState([]);
    const [warehouseId, setWarehouseId] = useState(null);
    const [loadingScheduling, setLoadingScheduling] = useState(false);
    const [loadingIssueLot, setLoadingIssueLot] = useState(false);
    const [updatedItems, setUpdatedItems] = useState([]);
    const [isUpdating, setIsUpdating] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [deleteIndex, setDeleteIndex] = useState(null);
    const [prevWarehouseId, setPrevWarehouseId] = useState(null);
    const [checkedLotIds, setCheckedLotIds] = useState(new Set());

    // Remove dataFetchedRef since we want to fetch data every time warehouse changes
    const schedulingFetchedRef = useRef({});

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

    // Update warehouse change effect
    useEffect(() => {
        if (selectedWarehouse && onWarehouseChange) {
            setWarehouseId(selectedWarehouse);
            onWarehouseChange(selectedWarehouse);
            // Save previous warehouse ID
            setPrevWarehouseId(selectedWarehouse);
        }
    }, [selectedWarehouse, onWarehouseChange]);

    // Function to fetch issue detail scheduling
    const fetchIssueDetailScheduling = async() => {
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
            const issueDetailSchedulingData = await schedulingApi.getIssueDetailScheduling(warehouseId);
            // Chỉ giữ lại kết quả phân bổ của các lô đang được tick chọn ở panel trái
            const filteredScheduling = issueDetailSchedulingData.filter(item => checkedLotIds.has(item.issueLotId));

            // Initialize updated items with the fetched data
            const initialUpdatedItems = filteredScheduling.map(item => ({
                issueSublotId: item.issueSublotId || "",
                materialId: item.materialId || "",
                materialName: item.materialName || "",
                requestedQuantity: item.requestedQuantity || 0,
                locationId: item.locationId || "",
                lotNumber: item.lotNumber || "",
                materialSubLotId: item.materialSubLotId || "",
                issueLotId: item.issueLotId || "",
            }));
            setUpdatedItems(initialUpdatedItems);
            toast.success(t('issue.algoOk'), {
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
                       toast.error(t('issue.algoFail'), {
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
            onButtonClick(fetchIssueDetailScheduling);
        }
    }, [onButtonClick, warehouseId, checkedLotIds]);

    // Make the approve action available to parent component via prop
    useEffect(() => {
        if (onApproveButtonClick) {
            onApproveButtonClick(updateIssueSubLots);
        }
    }, [onApproveButtonClick, updatedItems]);

    // Let parent know when the approve action is in flight (to disable its button)
    useEffect(() => {
        if (onUpdatingChange) {
            onUpdatingChange(isUpdating);
        }
    }, [onUpdatingChange, isUpdating]);

    useEffect(() => {
        const fetchIssueLot = async() => {
            if (!warehouseId) return;

            setLoadingIssueLot(true);
            try {
                const issueLotList = await issueLotApi.getIssueLotsPending(warehouseId);
                setIssueLots(issueLotList);
            } catch (error) {
                console.error("Error fetching issue lot data:", error);
            } finally {
                setLoadingIssueLot(false);
            }
        };

        fetchIssueLot();
    }, [warehouseId]); // Add warehouseId as dependency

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

    // issueLots đã được API getIssueLotsPending lọc theo warehouseId sẵn, không cần lọc lại theo tên kho
    const filteredIssueLots = issueLots;

    // Default: chọn tất cả các lô mỗi khi danh sách lô pending thay đổi (đổi kho / reload / reset sau khi duyệt)
    useEffect(() => {
        setCheckedLotIds(new Set(filteredIssueLots.map(lot => lot.issueLotId)));
    }, [filteredIssueLots]);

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

    // Function to update issue sublots
    const updateIssueSubLots = async () => {
        setIsUpdating(true);

        try {
            const updatedIssueSubLot = {
                issueSubLots: updatedItems.map(item => ({
                    issueSublotId: item.issueSublotId,
                    issueLotId: item.issueLotId,
                    requestedQuantity: item.requestedQuantity,
                    materialSubLotId: item.materialSubLotId,
                    lotNumber: item.lotNumber
                }))
            }

            // Call API to update the issue sublots
            await issueSubLotApi.updateIssueSubLot(updatedIssueSubLot);

            // Sau khi phân bổ vị trí xong, chuyển các lô ĐÃ THỰC SỰ được phân bổ trong lượt này
            // (issueLotId xuất hiện trong updatedItems) từ "Pending" sang "InProgress" để chúng
            // hiển thị trong "Quản lý xuất kho". Chỉ xử lý các lô đó, không phải toàn bộ
            // issueLots đang chờ của kho hàng, vì có thể còn lô chưa được giải thuật phân bổ.
            const approvedLotIds = new Set(updatedItems.map(item => item.issueLotId));
            const lotsToTransition = issueLots.filter(lot => approvedLotIds.has(lot.issueLotId));
            const statusResults = await Promise.allSettled(
                lotsToTransition.map(lot =>
                    issueLotApi.updateIssueLotStatus({
                        issueLotId: lot.issueLotId,
                        issueLotStatus: "InProgress"
                    })
                )
            );
            statusResults.forEach((result, index) => {
                if (result.status === 'rejected' || result.value === false) {
                    console.error("Failed to update issue lot status:", lotsToTransition[index]?.issueLotId, result);
                }
            });

            toast.success(t('issue.approveListOk'), {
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
            setIssueLots([]);
            setDeleteIndex(null);
            setShowDeleteModal(false);
            // Reset the scheduling fetched reference to trigger new data fetch
            schedulingFetchedRef.current = {};
        } catch (error) {
            console.error("Error updating issue sublots:", error);
            toast.error(t('issue.approveFail'), {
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
                    <label className={styles.warehouseLabel}>{t('issue.warehouse')}</label>
                    <SelectContainer>
                        <Select
                            value={selectedWarehouse}
                            onChange={handleWarehouseChange}
                            required
                        >
                            <option value="" disabled selected>{t('issue.selectWarehouseType')}</option>
                            {warehouses.map((warehouse, index) => (
                                <option key={`warehouse-${index}`} value={warehouse.warehouseId}>
                                    {getWarehouseLabel(warehouse)}
                                </option>
                            ))}
                        </Select>
                    </SelectContainer>
                </div>

                <div className={styles.sectionHead}>
                    <h2 className={styles.sectionTitle}>{t('issue.lotListTitle')}</h2>
                    <Tag variant="neutral">{t('issue.lotCountSel', { checked: checkedLotIds.size, total: filteredIssueLots.length })}</Tag>
                </div>

                <div className={styles.lotScroll}>
                    {loadingIssueLot ? (
                        <div className={styles.center}>
                            <ClipLoader size={35} color="var(--color-teal)" />
                        </div>
                    ) : (
                        filteredIssueLots.map((item) => (
                            <div className={styles.lotRow} key={item.issueLotId}>
                                <div className={styles.lotHead}>
                                    <input
                                        type="checkbox"
                                        className={styles.lotCheckbox}
                                        checked={checkedLotIds.has(item.issueLotId)}
                                        onChange={() => toggleLotChecked(item.issueLotId)}
                                        aria-label={t('issue.selectLotAria', { id: item.lotNumber })}
                                    />
                                    <span className={styles.lotCode}>{item.lotNumber}</span>
                                </div>
                                <div className={styles.lotName}>{item.materialName}</div>
                                <dl className={styles.lotMeta}>
                                    <div><dt>{t('issue.incProductId')}</dt><dd>{item.materialId}</dd></div>
                                    <div><dt>{t('issue.incIssueQty')}</dt><dd>{item.requestedQuantity}</dd></div>
                                </dl>
                            </div>
                        ))
                    )}
                </div>
            </aside>

            <section className={styles.panel}>
                <div className={styles.sectionHead}>
                    <h2 className={styles.sectionTitle}>{t('issue.allocResultTitle')}</h2>
                    <Tag variant="accent">
                        {t('issue.totalPickQty', { count: updatedItems.reduce((sum, item) => sum + (Number(item.requestedQuantity) || 0), 0) })}
                    </Tag>
                </div>
                {updatedItems.length > 0 && !loadingScheduling && (
                    <p className={styles.hint}>{t('issue.locationColorHint')}</p>
                )}

                <div className={styles.tableScroll}>
                    {loadingScheduling ? (
                        <div className={styles.center}>
                            <ClipLoader size={35} color="var(--color-teal)" />
                        </div>
                    ) : updatedItems.length === 0 ? (
                        <div className={styles.emptyState}>
                            {t('issue.noAllocResult')}
                        </div>
                    ) : (
                        <table className={styles.table}>
                            <thead>
                                <tr>
                                    <th className={styles.colNo}>{t('issue.colNo')}</th>
                                    <th className={styles.colLoc}>{t('issue.colLocation')}</th>
                                    <th className={styles.colLot}>{t('issue.colLot')}</th>
                                    <th>{t('issue.colProductName')}</th>
                                    <th className={styles.colQty}>{t('issue.colPickQty')}</th>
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
                                                value={item.requestedQuantity || 0}
                                                onChange={(e) => handleItemChange(index, 'requestedQuantity', parseInt(e.target.value) || 0)}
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
                        <h4 style={{marginTop: 0}}>{t('issue.confirmDeleteTitle')}</h4>
                        <p>{t('issue.confirmDeleteBody')}</p>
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

export default InCompleteIssue;
