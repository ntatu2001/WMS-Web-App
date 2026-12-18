import React, { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import SectionTitle from '../../../../common/components/Text/SectionTitle.jsx';
import SelectContainer from '../../../../common/components/Selection/SelectContainer.jsx';
import Select from '../../../../common/components/Selection/Select.jsx';
import ActionButton from '../../../../common/components/Button/ActionButton/ActionButton.jsx';
import Label from '../../../../common/components/Label/Label.jsx';
import Table from '../../../../common/components/Table/Table.jsx';
import TableHeader from '../../../../common/components/Table/TableHeader.jsx';
import TableCell from '../../../../common/components/Table/TableCell.jsx';
import Tag from '../../../../common/components/Tag/Tag.jsx';
import employeeApi from '../../../../api/employeeApi.js';
import employeeClassApi from '../../../../api/employeeClassApi.js';
import { getApiErrorMessage } from '../../../../api/apiError.js';
import { toast } from "react-toastify"; // Import toast for notifications
import "react-toastify/dist/ReactToastify.css";
import { ClipLoader } from 'react-spinners';
import Pagination from '../../../../common/components/Pagination/Pagination.jsx';
import { AiOutlineDownload } from 'react-icons/ai';
import { exportTableToExcel, excelStamp } from '../../../../common/utils/exportTableToExcel.js';
import useTranslation from '../../../../common/hooks/useTranslation';
import styles from '../Catalogue/CatalogueShared.module.scss';

const errorTextStyle = { color: 'var(--status-error)', fontSize: '12px', marginTop: '4px' };

// Employee/GetAllEmployees và Employee/SearchEmployeesByEmployeeId đều hỗ trợ phân trang thật
// (pageNumber/itemsPerPage), nên duyệt danh sách hay tìm kiếm đều chỉ tải đúng 1 trang.
const PAGE_SIZE = 7;

const noColon = (text) => text.replace(/:$/, '');

const fetchEmployees = async ({ pageNumber = 1, itemsPerPage = PAGE_SIZE } = {}) => {
  try {
    const response = await employeeApi.getAllEmployees({ pageNumber, itemsPerPage });
    return { results: (response?.results || []).map(mapEmployee), totalItems: response?.totalItems || 0 };
  } catch (error) {
    console.error('Error fetching employees:', error);
    return { results: [], totalItems: 0 };
  }
};

const searchEmployees = async (employeeId, employeeClassId, { pageNumber = 1, itemsPerPage = PAGE_SIZE } = {}) => {
  try {
    const response = await employeeApi.searchEmployeesByEmployeeId(employeeId || undefined, employeeClassId || undefined, pageNumber, itemsPerPage);
    return { results: (response?.results || []).map(mapEmployee), totalItems: response?.totalItems || 0 };
  } catch (error) {
    console.error('Error searching employees:', error);
    return { results: [], totalItems: 0 };
  }
};

const emptyFormData = {
  employeeName: "",
  employeeId: "",
  employeeClassId: "",
  DateOfBirth: "",
  Email: "",
  startTime: "",
  endTime: "",
};

const mapEmployee = (employee) => {
  const dateOfBirth = employee.employeePropertyDTOs?.find(
    (prop) => prop.propertyName?.trim() === "DateOfBirth"
  )?.propertyValue || "--";

  const email = employee.employeePropertyDTOs?.find(
    (prop) => prop.propertyName?.trim() === "Email"
  )?.propertyValue || "--";

  const dailyWorkingTime = employee.employeePropertyDTOs?.find(
    (prop) => prop.propertyName?.trim() === "DailyWorkingTime"
  )?.propertyValue || "--";

  return {
    ...employee,
    employeeClassId: employee.employeeCLassId ?? employee.employeeClassId, // ⚠️ EmployeeDTO.employeeCLassId (chữ "L" hoa) theo API Guide
    dateOfBirth,
    email,
    dailyWorkingTime,
  };
};

const Employees = () => {
  const { t } = useTranslation();
  const roles = useSelector((state) => state.auth.roles);
  const isAdmin = roles.includes('Admin');
  const [employeeClasses, setEmployeeClasses] = useState([]);
  // Danh sách rút gọn cho Selection box lọc theo Chức vụ (backend GetAllEmployeeClassNameId).
  const [employeeClassFilterOptions, setEmployeeClassFilterOptions] = useState([]);
  const [selectedEmployeeClassFilter, setSelectedEmployeeClassFilter] = useState("");
  const [searchCode, setSearchCode] = useState("");
  // Từ khóa thực sự dùng để gọi API — chỉ cập nhật khi bấm nút "Tìm kiếm"/Enter,
  // tránh gọi lại API theo từng ký tự gõ.
  const [appliedSearchCode, setAppliedSearchCode] = useState("");
  const [filteredData, setFilteredData] = useState([]);
  const [page, setPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  // Tăng mỗi lần tạo mới nhân viên thành công để buộc effect tải lại dữ liệu ngay cả khi
  // appliedSearchCode/page không đổi giá trị.
  const [refreshToken, setRefreshToken] = useState(0);
  const [isCreateSectionHidden, setCreateSectionHidden] = useState(true);
  const [isSearchSectionHidden, setSearchSectionHidden] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [formData, setFormData] = useState(emptyFormData);
  const [fieldErrors, setFieldErrors] = useState({});
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Đổi từ khóa đã áp dụng hoặc đổi bộ lọc Chức vụ -> quay về trang 1
  useEffect(() => {
    setPage(1);
  }, [appliedSearchCode, selectedEmployeeClassFilter]);

  const isFiltering = Boolean(appliedSearchCode || selectedEmployeeClassFilter);

  useEffect(() => {
    const fetchData = async () => {
      const loadingSetter = isFiltering ? setIsSearching : setIsLoading;
      loadingSetter(true);
      try {
        const { results, totalItems: total } = isFiltering
          ? await searchEmployees(appliedSearchCode, selectedEmployeeClassFilter, { pageNumber: page, itemsPerPage: PAGE_SIZE })
          : await fetchEmployees({ pageNumber: page, itemsPerPage: PAGE_SIZE });
        setTotalItems(total);
        setFilteredData(results);
      } catch (error) {
        console.error("Error fetching employees:", error);
      } finally {
        loadingSetter(false);
      }
    };

    fetchData();
  }, [appliedSearchCode, selectedEmployeeClassFilter, isFiltering, page, refreshToken]);

  useEffect(() => {
    const fetchEmployeeClassFilterOptions = async () => {
      try {
        const response = await employeeClassApi.getAllEmployeeClassNameId();
        setEmployeeClassFilterOptions(response || []);
      } catch (error) {
        console.error("Error fetching employee class name/id list:", error);
      }
    };

    fetchEmployeeClassFilterOptions();
  }, []);

  // Chỉ gọi API danh sách Chức vụ (cho dropdown của form Tạo mới) khi người dùng
  // thực sự bấm "Hiện" để mở mục Tạo mới, không tải sẵn lúc vào trang.
  useEffect(() => {
    if (isCreateSectionHidden || employeeClasses.length > 0) return;

    const fetchEmployeeClasses = async () => {
      try {
        const response = await employeeClassApi.getAllEmployeeClasses();
        setEmployeeClasses(response || []);
      } catch (error) {
        console.error("Error fetching employee classes:", error);
      }
    };

    fetchEmployeeClasses();
  }, [isCreateSectionHidden, employeeClasses.length]);

  useEffect(() => {
    if (hasSubmitted) {
      setFieldErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const validateForm = () => {
    const nextFieldErrors = {};
    if (!formData.employeeName.trim()) nextFieldErrors.employeeName = t('catalogue.employees.valName');
    if (!formData.employeeId.trim()) nextFieldErrors.employeeId = t('catalogue.employees.valCode');
    if (!formData.employeeClassId) nextFieldErrors.employeeClassId = t('catalogue.employees.valPosition');
    setFieldErrors(nextFieldErrors);
    return Object.keys(nextFieldErrors).length === 0;
  };

  const handleSave = async () => {
    setHasSubmitted(true);
    if (!validateForm()) {
      toast.error(t('catalogue.employees.checkMissingFields'), {
        position: "top-right",
        autoClose: 3000,
      });
      return;
    }

    const newEmployee = {
      employeeName: formData.employeeName,
      employeeId: formData.employeeId,
      employeeClassId: formData.employeeClassId,
      properties: [
        {
          propertyName: "DateOfBirth",
          propertyValue: formData.DateOfBirth || "--",
          unitOfMeasure: "None",
        },
        {
          propertyName: "Email",
          propertyValue: formData.Email || "--",
          unitOfMeasure: "None",
        },
        {
          propertyName: "DailyWorkingTime",
          propertyValue: `${formData.startTime || "--"} - ${formData.endTime || "--"}`,
          unitOfMeasure: "None",
        },
      ],
    };

    try {
      const response = await employeeApi.createEmployee(newEmployee);
      if (response) {
        toast.success(t('catalogue.employees.createOk'), {
          position: "top-right",
          autoClose: 3000,
          hideProgressBar: false,
          closeOnClick: true,
          pauseOnHover: true,
          draggable: true,
          progress: undefined,
        });

        // Quay về trang 1 chế độ duyệt và tải lại từ server để totalItems/phân trang đúng
        setSearchCode("");
        setAppliedSearchCode("");
        setSelectedEmployeeClassFilter("");
        setPage(1);
        setRefreshToken((prev) => prev + 1);

        setFormData(emptyFormData);
        setFieldErrors({});
        setHasSubmitted(false);
      }
    } catch (error) {
      console.error("Error creating new employee:", error);
      toast.error(getApiErrorMessage(error, t('catalogue.employees.createFail')), {
        position: "top-right",
        autoClose: 3000,
        hideProgressBar: false,
        closeOnClick: true,
        pauseOnHover: true,
        draggable: true,
        progress: undefined,
      });
    }
  };

  const handleSearch = () => {
    setAppliedSearchCode(searchCode.trim());
  };

  const employeeClassLabels = {
    ...employeeClassFilterOptions.reduce(
      (acc, item) => ({ ...acc, [item.employeeClassId]: item.employeeClassName }),
      {}
    ),
    ...employeeClasses.reduce(
      (acc, item) => ({ ...acc, [item.employeeClassId]: item.employeeClassName }),
      {}
    ),
  };

  // Xuất TOÀN BỘ nhân viên khớp bộ lọc hiện tại (không chỉ trang đang xem) ra file .xlsx.
  const handleExportExcel = async () => {
    if (totalItems === 0 || isLoading || isSearching || isExporting) return;
    setIsExporting(true);
    try {
      const fetchPage = isFiltering
        ? (pn, ip) => searchEmployees(appliedSearchCode, selectedEmployeeClassFilter, { pageNumber: pn, itemsPerPage: ip })
        : (pn, ip) => fetchEmployees({ pageNumber: pn, itemsPerPage: ip });

      const first = await fetchPage(1, totalItems || PAGE_SIZE);
      let all = first.results;
      if (all.length < (first.totalItems || 0)) {
        const pages = Math.ceil((first.totalItems || 0) / PAGE_SIZE);
        const rest = await Promise.all(
          Array.from({ length: pages }, (_, i) => fetchPage(i + 1, PAGE_SIZE))
        );
        all = rest.flatMap(r => r.results);
      }
      if (!all.length) {
        toast.info(t('catalogue.employees.noEmployeesToExport'), { position: 'top-right', autoClose: 3000 });
        return;
      }

      const rows = all.map((item, i) => [
        i + 1,
        item.employeeName ?? '',
        item.employeeId ?? '',
        employeeClassLabels[item.employeeClassId] || item.employeeClassId || '',
        item.dateOfBirth ?? '--',
        item.email ?? '--',
        item.dailyWorkingTime ?? '--',
      ]);

      await exportTableToExcel({
        headers: [t('catalogue.employees.colNo'), t('catalogue.employees.colName'), t('catalogue.employees.colCode'),
          t('catalogue.employees.colPosition'), t('catalogue.employees.colDob'), t('catalogue.employees.colEmail'),
          t('catalogue.employees.colWorkingTime')],
        rows,
        columnMeta: [
          { width: 5, align: 'center' }, { width: 28 }, { width: 16 }, { width: 22 },
          { width: 16, align: 'center' }, { width: 28 }, { width: 20, align: 'center' },
        ],
        sheetName: t('catalogue.employees.sheetName'),
        filename: `${t('catalogue.employees.exportFilename')}_${excelStamp()}.xlsx`,
      });
      toast.success(t('catalogue.employees.exportedCount', { count: rows.length }), { position: 'top-right', autoClose: 3000 });
    } catch (error) {
      console.error('Export excel error:', error);
      toast.error(t('catalogue.employees.exportFailRetry'), { position: 'top-right', autoClose: 3000 });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div style={{ padding: '0 0 20px' }}>
      {isAdmin && (
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <SectionTitle className={styles.cardTitle}>{t('catalogue.employees.createTitle')}</SectionTitle>
          <button
            onClick={() => setCreateSectionHidden(!isCreateSectionHidden)}
            className={styles.toggleButton}
          >
            {isCreateSectionHidden ? t('catalogue.show') : t('catalogue.hide')}
          </button>
        </div>
        {!isCreateSectionHidden && (
          <div className={styles.cardBody}>
            <div className={styles.fieldGrid}>
              <div className={styles.field}>
                <Label required>{noColon(t('catalogue.employees.name'))}</Label>
                <input
                  type="text"
                  name="employeeName"
                  value={formData.employeeName}
                  onChange={handleInputChange}
                  className={styles.input}
                />
                {fieldErrors.employeeName && <div style={errorTextStyle}>{fieldErrors.employeeName}</div>}
              </div>

              <div className={styles.field}>
                <Label required>{noColon(t('catalogue.employees.code'))}</Label>
                <input
                  type="text"
                  name="employeeId"
                  value={formData.employeeId}
                  onChange={handleInputChange}
                  className={styles.input}
                />
                {fieldErrors.employeeId && <div style={errorTextStyle}>{fieldErrors.employeeId}</div>}
              </div>

              <div className={styles.field}>
                <Label required>{noColon(t('catalogue.employees.position'))}</Label>
                <SelectContainer>
                  <Select
                    value={formData.employeeClassId}
                    onChange={(e) => setFormData((prev) => ({ ...prev, employeeClassId: e.target.value }))}
                    placeholder={t('catalogue.employees.selectPosition')}
                  >
                    {employeeClasses.map((opt) => (
                      <option key={opt.employeeClassId} value={opt.employeeClassId}>{opt.employeeClassName}</option>
                    ))}
                  </Select>
                </SelectContainer>
                {fieldErrors.employeeClassId && <div style={errorTextStyle}>{fieldErrors.employeeClassId}</div>}
              </div>

              <div className={styles.field}>
                <Label>{noColon(t('catalogue.employees.dob'))}</Label>
                <input
                  type="date"
                  name="DateOfBirth"
                  value={formData.DateOfBirth}
                  onChange={handleInputChange}
                  className={styles.input}
                />
              </div>

              <div className={styles.field}>
                <Label>{noColon(t('catalogue.employees.email'))}</Label>
                <input
                  type="email"
                  name="Email"
                  value={formData.Email}
                  onChange={handleInputChange}
                  className={styles.input}
                />
              </div>

              <div className={styles.field}>
                <Label>{noColon(t('catalogue.employees.workingTime'))}</Label>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <input
                    type="time"
                    name="startTime"
                    value={formData.startTime}
                    onChange={handleInputChange}
                    className={styles.input}
                  />
                  <span>-</span>
                  <input
                    type="time"
                    name="endTime"
                    value={formData.endTime}
                    onChange={handleInputChange}
                    className={styles.input}
                  />
                </div>
              </div>
            </div>
            <div className={styles.formActions}>
              <ActionButton
                onClick={handleSave}
                style={{ width: "auto", minWidth: "200px", padding: "0 24px", fontSize: "14px", margin: 0, minHeight: "var(--control-h)" }}
              >
                {t('catalogue.employees.createBtn')}
              </ActionButton>
            </div>
          </div>
        )}
      </div>
      )}

      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <SectionTitle className={styles.cardTitle}>{t('catalogue.employees.listTitle')}</SectionTitle>
          <button
            onClick={() => setSearchSectionHidden(!isSearchSectionHidden)}
            className={styles.toggleButton}
          >
            {isSearchSectionHidden ? t('catalogue.show') : t('catalogue.hide')}
          </button>
        </div>
        {!isSearchSectionHidden && (
          <div>
            <div className={styles.searchBar}>
              <SelectContainer style={{ maxWidth: "220px" }}>
                <Select
                  value={selectedEmployeeClassFilter}
                  onChange={(e) => setSelectedEmployeeClassFilter(e.target.value)}
                  placeholder={t('catalogue.employees.allPositions')}
                >
                  <option value="">{t('catalogue.employees.allPositions')}</option>
                  {employeeClassFilterOptions.map((item) => (
                    <option key={item.employeeClassId} value={item.employeeClassId}>
                      {item.employeeClassName}
                    </option>
                  ))}
                </Select>
              </SelectContainer>
              <input
                type="text"
                value={searchCode}
                onChange={(e) => setSearchCode(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                placeholder={t('catalogue.employees.searchByCode')}
                aria-label={t('catalogue.employees.searchByCode')}
                className={styles.input}
              />
              <ActionButton
                onClick={handleSearch}
                style={{ width: "auto", minWidth: "110px", padding: "0 20px", fontSize: "14px", margin: 0, minHeight: "var(--control-h)" }}
              >
                {t('common.search')}
              </ActionButton>
              <div className={styles.toolbarEnd}>
              <Tag variant="accent">{t('catalogue.employees.countEmployees', { count: totalItems })}</Tag>
              <ActionButton
                variant="secondary"
                onClick={handleExportExcel}
                disabled={isExporting || isLoading || isSearching || totalItems === 0}
                style={{ margin: 0, width: 'auto', padding: "0 14px", minHeight: "var(--control-h)", fontSize: "14px", display: "inline-flex", alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}
              >
                <AiOutlineDownload size={16} /> {isExporting ? t('catalogue.employees.exporting') : t('catalogue.employees.exportExcel')}
              </ActionButton>
              </div>
            </div>

            <div className={styles.tableWrapper}>
              {isLoading || isSearching ? (
                <div className={styles.loadingState}>
                  <ClipLoader size={40} color="var(--color-teal)" />
                </div>
              ) : filteredData.length === 0 ? (
                <div className={styles.emptyState}>{t('catalogue.employees.notFound')}</div>
              ) : (
                <Table className={styles.table} style={{ minWidth: '880px' }}>
                  <thead>
                    <tr>
                      <TableHeader>{t('catalogue.employees.colNo')}</TableHeader>
                      <TableHeader>{t('catalogue.employees.colName')}</TableHeader>
                      <TableHeader>{t('catalogue.employees.colCode')}</TableHeader>
                      <TableHeader>{t('catalogue.employees.colPosition')}</TableHeader>
                      <TableHeader>{t('catalogue.employees.colDob')}</TableHeader>
                      <TableHeader>{t('catalogue.employees.colEmail')}</TableHeader>
                      <TableHeader>{t('catalogue.employees.colWorkingTime')}</TableHeader>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredData.map((item, index) => (
                      <tr key={index}>
                        <TableCell>{(page - 1) * PAGE_SIZE + index + 1}</TableCell>
                        <TableCell>{item.employeeName}</TableCell>
                        <TableCell>{item.employeeId}</TableCell>
                        <TableCell>{employeeClassLabels[item.employeeClassId] || item.employeeClassId}</TableCell>
                        <TableCell>{item.dateOfBirth}</TableCell>
                        <TableCell>{item.email}</TableCell>
                        <TableCell>{item.dailyWorkingTime}</TableCell>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </div>
            {!isLoading && !isSearching && (
              <div className={styles.pagerRow}>
              <Pagination
                currentPage={page}
                totalItems={totalItems}
                pageSize={PAGE_SIZE}
                onPageChange={setPage}
                itemLabel={t('catalogue.employees.itemLabel')}
              />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Employees;
