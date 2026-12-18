import React, { useState, useEffect, useRef } from 'react';
import { lotStatusData } from '../../../../app/mockData/LotStatusData';
import styles from '../../../../common/components/ManagePage/ManagePage.module.scss';
import useTranslation from '../../../../common/hooks/useTranslation';
import { lotStatusLabelKey, resolveLabel } from '../../../../common/i18n/labels';

const ReceiptProgress = ({ item, handleStatusChange }) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false); // State để kiểm soát hiển thị dropdown
  const [currentStatus, setCurrentStatus] = useState(item.status); // State lưu trữ trạng thái hiện tại
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });
  const dropdownRef = useRef(null); // Ref để tham chiếu đến dropdown

  // Cập nhật lại currentStatus khi prop item.status thay đổi
  useEffect(() => {
    setCurrentStatus(item.status);
  }, [item.status]);

  // Xử lý click bên ngoài dropdown
  useEffect(() => {
    const closeMenu = () => setIsOpen(false);
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }

    // Thêm event listener khi dropdown mở
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      window.addEventListener('scroll', closeMenu, true);
      window.addEventListener('resize', closeMenu);
    }

    // Cleanup event listener
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', closeMenu, true);
      window.removeEventListener('resize', closeMenu);
    };
  }, [isOpen]);

  // Hàm xử lý khi chọn một option
  const handleSelect = async (status) => {
    setIsOpen(false); // Đóng dropdown sau khi chọn

    // Chỉ gọi API khi người dùng chọn trạng thái khác với trạng thái hiện tại
    if (status === currentStatus) return;

    // Chỉ cập nhật UI khi backend xác nhận thành công (trả về true) — tránh hiển thị
    // "lạc quan" một trạng thái mà thực tế chưa được lưu (backend có thể từ chối do
    // vi phạm điều kiện nghiệp vụ mà không ném lỗi HTTP).
    const success = await handleStatusChange(item.id, status);
    if (success) {
      setCurrentStatus(status);
    }
  };

  const isCompleted = currentStatus === 'Hoàn thành';

  // Menu dùng position: fixed để không bị cắt bởi vùng cuộn của bảng
  const toggleMenu = () => {
    if (isCompleted) return;
    if (!isOpen && dropdownRef.current) {
      const rect = dropdownRef.current.getBoundingClientRect();
      // Dòng gần đáy màn hình thì mở lên trên (240 = max-height của .statusMenu)
      const openUp = window.innerHeight - rect.bottom < 248 && rect.top > window.innerHeight - rect.bottom;
      setMenuPos(
        openUp
          ? { bottom: window.innerHeight - rect.top + 4, left: rect.left }
          : { top: rect.bottom + 4, left: rect.left }
      );
    }
    setIsOpen(!isOpen);
  };

  return (
    <div ref={dropdownRef} className={styles.statusWrap}>
      {isCompleted ? (
        <span className={styles.status} style={{ '--tag': lotStatusData[currentStatus] }}>
          {resolveLabel(lotStatusLabelKey, currentStatus, t)}
        </span>
      ) : (
        <button
          type="button"
          className={styles.status}
          style={{ '--tag': lotStatusData[currentStatus] }}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          onClick={toggleMenu}
        >
          {resolveLabel(lotStatusLabelKey, currentStatus, t)}
        </button>
      )}

      {isOpen && !isCompleted && (
        <ul className={styles.statusMenu} style={menuPos}>
          {Object.entries(lotStatusData).map(([status, color]) => (
            <li key={status}>
              <button type="button" style={{ '--tag': color }} onClick={() => handleSelect(status)}>
                {resolveLabel(lotStatusLabelKey, status, t)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default ReceiptProgress;
