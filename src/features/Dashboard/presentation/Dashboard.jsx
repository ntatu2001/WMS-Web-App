import React, { useState, useEffect, useRef, useCallback } from "react"
import styles from "./DashBoard.module.scss"
import overViewApi from "../../../api/overView.js"
import useOverviewRealtime from "../../../common/hooks/useOverviewRealtime.js"
import usePolling from "../../../common/hooks/usePolling.js"
import { useResolvedTheme } from "../../../common/hooks/useApplyTheme.js"
import useTranslation from "../../../common/hooks/useTranslation.js"
import { buildChartTheme, mergeChartOptions, chartSeriesColors } from "../../../common/utils/chartTheme.js"
// ApexCharts được nạp động trong WarehouseChart bên dưới (window.ApexCharts).

const APEX_SRC = "https://cdn.jsdelivr.net/npm/apexcharts"

// Dữ liệu tổng quan (getOverViewById) cho 1 mốc thời gian Today/ThisWeek/ThisMonth/ThisYear.
const fetchOverviewByType = async (type) => {
    try {
        return await overViewApi.getOverViewById(type)
    } catch (error) {
        console.error("Error fetching overview data:", error)
        return null
    }
}
// Thống kê theo kho (getInventoryActivityStats) cho 1 mốc thời gian.
const fetchInventoryActivityStatsByType = async (type) => {
    try {
        return await overViewApi.getInventoryActivityStats(type)
    } catch (error) {
        console.error("Error fetching inventory activity stats:", error)
        return null
    }
}

const EMPTY_BY_PERIOD = { Today: null, ThisWeek: null, ThisMonth: null, ThisYear: null }

const PERIODS = [
    { value: "Today", labelKey: "dashboard.today" },
    { value: "ThisWeek", labelKey: "dashboard.thisWeek" },
    { value: "ThisMonth", labelKey: "dashboard.thisMonth" },
    { value: "ThisYear", labelKey: "dashboard.thisYear" },
]

// Nhãn + màu chấm trạng thái kết nối realtime hiển thị trên thanh tiêu đề.
const REALTIME_STATUS_META = {
    connected: { color: "var(--status-connected)", labelKey: "dashboard.rtLive" },
    connecting: { color: "var(--status-connecting)", labelKey: "dashboard.rtConnecting" },
    reconnecting: { color: "var(--status-connecting)", labelKey: "dashboard.rtReconnecting" },
    disconnected: { color: "var(--status-disconnected)", labelKey: "dashboard.rtOffline" },
}

// Một ô số liệu: tổng của kỳ, kèm phần đã đạt (số lượng + thanh tỉ lệ).
const RatioStat = ({ title, total, totalLabel, part, partLabel }) => {
    // Kỳ chưa có phiếu nào thì không có tỉ lệ (tránh hiện NaN%).
    const percent = total > 0 ? Math.round((part / total) * 100) : null
    return (
        <section className={styles.stat}>
            <h2 className={styles.statTitle}>{title}</h2>
            <p className={styles.statTotal}>
                <strong>{total}</strong> <span>{totalLabel}</span>
            </p>
            <div className={styles.bar} aria-hidden="true">
                <div style={{ width: `${percent ?? 0}%` }} />
            </div>
            <p className={styles.statDetail}>
                <span>{partLabel}: <strong>{part}</strong></span>
                <strong>{percent === null ? "—" : `${percent}%`}</strong>
            </p>
        </section>
    )
}

// Biểu đồ cột sản lượng theo kho, giãn theo chiều cao còn lại của màn hình.
const WarehouseChart = ({ title, stats, color, categories, seriesName, theme, padRight = 0 }) => {
    const ref = useRef(null)
    // Gộp thành chuỗi để chỉ vẽ lại khi nội dung đổi, không phải mỗi lần render.
    const dataKey = JSON.stringify([
        "finishedProductQuantity",
        "semiFinishedProductQuantity",
        "rawMaterialQuantity",
        "materialQuantity",
        "packagingQuantity",
    ].map((key) => Number(stats?.[key]) || 0))
    const categoryKey = categories.join("|")

    useEffect(() => {
        let chart = null
        let cancelled = false

        const render = () => {
            if (cancelled || !ref.current || !window.ApexCharts) return
            const options = {
                chart: { type: "bar", height: "100%", toolbar: { show: false }, fontFamily: "inherit" },
                plotOptions: { bar: { columnWidth: "52%", borderRadius: 3, dataLabels: { position: "top" } } },
                dataLabels: {
                    enabled: true,
                    offsetY: -22,
                    style: { fontSize: "14px", fontWeight: 700, colors: ["var(--color-text)"] },
                },
                xaxis: {
                    categories: categoryKey.split("|"),
                    labels: { hideOverlappingLabels: false, trim: false, style: { fontSize: "13px" } },
                },
                yaxis: {
                    min: 0,
                    forceNiceScale: true,
                    labels: { formatter: (value) => Math.round(value), style: { fontSize: "13px" } },
                },
                grid: { padding: { left: 8, right: 8 + padRight } },
                colors: [color],
                series: [{ name: seriesName, data: JSON.parse(dataKey) }],
                legend: { show: false },
            }
            chart = new window.ApexCharts(ref.current, mergeChartOptions(options, buildChartTheme(theme)))
            chart.render()
        }

        if (window.ApexCharts) {
            render()
        } else {
            let script = document.querySelector(`script[src="${APEX_SRC}"]`)
            if (!script) {
                script = document.createElement("script")
                script.src = APEX_SRC
                document.body.appendChild(script)
            }
            script.addEventListener("load", render)
        }

        return () => {
            cancelled = true
            chart?.destroy()
        }
    }, [dataKey, categoryKey, color, seriesName, theme, padRight])

    return (
        <section className={styles.chartPanel}>
            <h2 className={styles.chartTitle}>{title}</h2>
            <div className={styles.chartArea}>
                <div ref={ref} className={styles.chartCanvas} />
            </div>
        </section>
    )
}

const Dashboard = () => {
    const [period, setPeriod] = useState("Today")
    const [overviewData, setOverviewData] = useState(EMPTY_BY_PERIOD)
    const [warehouseStats, setWarehouseStats] = useState(EMPTY_BY_PERIOD)
    const [lastUpdatedAt, setLastUpdatedAt] = useState(null)
    const theme = useResolvedTheme()
    const { t, lang } = useTranslation()

    // Refs "gương" của state để các callback realtime/polling đọc được giá trị mới nhất mà không
    // cần đưa vào dependency (tránh dựng lại kết nối SignalR mỗi lần đổi mốc thời gian).
    const periodRef = useRef(period)
    const overviewDataRef = useRef(overviewData)
    const warehouseStatsRef = useRef(warehouseStats)
    const lastRefetchAtRef = useRef(0)
    useEffect(() => { periodRef.current = period }, [period])
    useEffect(() => { overviewDataRef.current = overviewData }, [overviewData])
    useEffect(() => { warehouseStatsRef.current = warehouseStats }, [warehouseStats])

    /**
     * Nạp dữ liệu overview cho 1 mốc thời gian. Mặc định dùng cache; force=true bỏ qua cache
     * (dùng khi có tín hiệu realtime hoặc fallback polling).
     */
    const loadOverview = useCallback(async (type, { force = false } = {}) => {
        if (!force && overviewDataRef.current[type]) return
        const data = await fetchOverviewByType(type)
        setOverviewData((prev) => ({ ...prev, [type]: data }))
    }, [])

    /** Nạp dữ liệu thống kê theo kho cho 1 mốc thời gian. Xem loadOverview. */
    const loadWarehouseStats = useCallback(async (type, { force = false } = {}) => {
        if (!force && warehouseStatsRef.current[type]) return
        const data = await fetchInventoryActivityStatsByType(type)
        setWarehouseStats((prev) => ({ ...prev, [type]: data }))
    }, [])

    useEffect(() => {
        loadOverview(period)
        loadWarehouseStats(period)
    }, [period, loadOverview, loadWarehouseStats])

    // ── Realtime: nhận tín hiệu "overviewChanged" từ SignalR -> refetch mốc đang hiển thị ──────────
    const handleOverviewChanged = useCallback(() => {
        // Chặn dồn dập phía client (server đã debounce ~2s, đây là lớp phòng vệ thêm).
        const now = Date.now()
        if (now - lastRefetchAtRef.current < 1000) return
        lastRefetchAtRef.current = now

        const current = periodRef.current
        loadOverview(current, { force: true })
        loadWarehouseStats(current, { force: true })
        // Các mốc thời gian không hiển thị -> đánh dấu stale để lần chọn sau tự nạp lại.
        const dropOthers = (prev) => ({ ...EMPTY_BY_PERIOD, [current]: prev[current] })
        setOverviewData(dropOthers)
        setWarehouseStats(dropOthers)
        setLastUpdatedAt(new Date())
    }, [loadOverview, loadWarehouseStats])

    const { status: realtimeStatus } = useOverviewRealtime({ onChange: handleOverviewChanged })

    // Fallback: khi realtime không ở trạng thái connected, tự poll lại mỗi 60s.
    usePolling(
        () => {
            loadOverview(periodRef.current, { force: true })
            loadWarehouseStats(periodRef.current, { force: true })
            setLastUpdatedAt(new Date())
        },
        60000,
        realtimeStatus !== "connected"
    )

    const realtimeMeta = REALTIME_STATUS_META[realtimeStatus] || REALTIME_STATUS_META.connecting

    const overview = overviewData[period]
    const totalReceipts = overview?.totalOverview?.totalReceipts || 0
    const totalIssues = overview?.totalOverview?.totalIssues || 0
    const totalStockTakes = overview?.totalOverview?.totalStockTakes || 0

    const stats = warehouseStats[period]
    const colors = chartSeriesColors(theme)
    const categories = [
        t('dashboard.whShortFinished'),
        t('dashboard.whShortSemiFinished'),
        t('dashboard.whShortRawMaterial'),
        t('dashboard.whShortSupplies'),
        t('dashboard.whShortPackaging'),
    ]

    return (
        <div className={styles.dashboard}>
            <header className={styles.header}>
                <h1 className={styles.title}>{t('dashboard.title')}</h1>
                {/* Trạng thái kết nối realtime + thời điểm cập nhật gần nhất */}
                <p className={styles.status}>
                    <span className={styles.dot} style={{ backgroundColor: realtimeMeta.color }} />
                    <span>{t(realtimeMeta.labelKey)}</span>
                    {lastUpdatedAt && (
                        <span>{t('dashboard.updatedAt', { time: lastUpdatedAt.toLocaleTimeString(lang === 'en' ? 'en-US' : 'vi-VN') })}</span>
                    )}
                </p>
                <div className={styles.periods} role="group" aria-label={t('dashboard.period')}>
                    {PERIODS.map(({ value, labelKey }) => (
                        <button
                            key={value}
                            type="button"
                            aria-pressed={period === value}
                            onClick={() => setPeriod(value)}
                        >
                            {t(labelKey)}
                        </button>
                    ))}
                </div>
            </header>

            <div className={styles.stats}>
                <RatioStat
                    title={t('dashboard.cardReceipt')}
                    total={overview?.receiptOverview?.totalReceipts || 0}
                    totalLabel={t('dashboard.total')}
                    part={overview?.receiptOverview?.completeReceipts || 0}
                    partLabel={t('dashboard.completed')}
                />
                <RatioStat
                    title={t('dashboard.cardIssue')}
                    total={overview?.issueOverview?.totalIssues || 0}
                    totalLabel={t('dashboard.total')}
                    part={overview?.issueOverview?.completeIssues || 0}
                    partLabel={t('dashboard.completed')}
                />
                <RatioStat
                    title={t('dashboard.cardStockTake')}
                    total={overview?.stockTakeOverview?.totalStockTakes || 0}
                    totalLabel={t('dashboard.total')}
                    part={overview?.stockTakeOverview?.periodicStockTakes || 0}
                    partLabel={t('dashboard.periodic')}
                />
                <section className={styles.stat}>
                    <h2 className={styles.statTitle}>{t('dashboard.cardOverall')}</h2>
                    <p className={styles.statTotal}>
                        <strong>{totalReceipts + totalIssues + totalStockTakes}</strong> <span>{t('dashboard.total')}</span>
                    </p>
                    <p className={styles.breakdown}>
                        <span>{t('dashboard.overallReceiptShort')}: <strong>{totalReceipts}</strong></span>
                        <span>{t('dashboard.overallIssueShort')}: <strong>{totalIssues}</strong></span>
                        <span>{t('dashboard.cardStockTake')}: <strong>{totalStockTakes}</strong></span>
                    </p>
                </section>
            </div>

            <div className={styles.charts}>
                <WarehouseChart
                    title={t('dashboard.chartReceiptByWarehouse')}
                    stats={stats?.warehouseByReceipt}
                    color={colors.receipt}
                    categories={categories}
                    seriesName={t('dashboard.axisOutput')}
                    theme={theme}
                />
                {/* padRight: chừa góc phải cho nút trợ lý nổi */}
                <WarehouseChart
                    title={t('dashboard.chartIssueByWarehouse')}
                    stats={stats?.warehouseByIssue}
                    color={colors.issue}
                    categories={categories}
                    seriesName={t('dashboard.axisOutput')}
                    theme={theme}
                    padRight={48}
                />
            </div>
        </div>
    )
}

export default Dashboard
