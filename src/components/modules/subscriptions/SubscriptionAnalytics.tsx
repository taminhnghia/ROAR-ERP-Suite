import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Download,
  LineChart,
  List,
  PieChart,
  Search,
  Table2,
  X,
  FolderOpen,
} from 'lucide-react';
import { Subscription, SubscriptionMrrEventType } from '../../../types/erp';
import { formatVND } from '../../../utils/format';
import {
  addMonthsToKey,
  exportRowsToCsv,
  formatMonthLabel,
  formatMonthLongVi,
  getMonthKey,
  monthDiff,
  MRR_EVENT_META,
  SUBSCRIPTION_STAGE_META,
} from './subscriptionDefaults';

type ReportTab =
  | 'report_subscriptions'
  | 'report_retention'
  | 'report_mrr_breakdown'
  | 'report_mrr_timeline';

interface SubscriptionAnalyticsProps {
  reportTab: ReportTab;
  subscriptions: Subscription[];
  onOpenSubscription?: (sub: Subscription) => void;
}

const CHART_COLORS = ['#714B67', '#00A09D', '#0284c7', '#f59e0b', '#e11d48', '#6366f1'];

export const SubscriptionAnalytics: React.FC<SubscriptionAnalyticsProps> = ({
  reportTab,
  subscriptions,
  onOpenSubscription,
}) => {
  const [search, setSearch] = useState('');
  const [filterActivePaused, setFilterActivePaused] = useState(true);
  const [filterRecurring, setFilterRecurring] = useState(true);
  const [groupChip, setGroupChip] = useState(true);
  const [measure, setMeasure] = useState<'mrr' | 'arr' | 'total' | 'count'>('mrr');
  const [retentionMeasure, setRetentionMeasure] = useState<'rate' | 'count' | 'mrr'>('rate');
  const [interval, setInterval] = useState<'month' | 'quarter'>('month');
  const [chartType, setChartType] = useState<'bar' | 'line' | 'pie'>(
    reportTab === 'report_mrr_timeline' ? 'line' : 'bar'
  );
  const [viewMode, setViewMode] = useState<'graph' | 'pivot' | 'list'>('graph');
  const [stacked, setStacked] = useState(true);
  const [cumulative, setCumulative] = useState(reportTab === 'report_mrr_timeline');
  const [allDates, setAllDates] = useState(false);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const filteredSubs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subscriptions.filter((s) => {
      if (reportTab === 'report_subscriptions') {
        if (filterActivePaused && s.stage !== 'in_progress' && s.stage !== 'paused' && s.stage !== 'renewal') {
          return false;
        }
        if (filterRecurring && s.recordType === 'quotation' && s.stage === 'draft') {
          return false;
        }
      }
      if (!q) return true;
      return (
        s.refNumber.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        s.planName.toLowerCase().includes(q) ||
        s.salespersonName.toLowerCase().includes(q)
      );
    });
  }, [subscriptions, search, reportTab, filterActivePaused, filterRecurring]);

  const metricValue = (s: Subscription) => {
    if (measure === 'arr') return s.mrrAmount * 12;
    if (measure === 'total') return s.totalAmount;
    if (measure === 'count') return 1;
    return s.mrrAmount;
  };

  const formatMetric = (v: number) =>
    measure === 'count' ? `${v}` : formatVND(v);

  // Build monthly series for graph reports
  const monthlySeries = useMemo(() => {
    const nowKey = new Date().toISOString().slice(0, 7);
    const allMonthKeys = Array.from(
      new Set([
        ...filteredSubs.map((s) => getMonthKey(s.startDate || s.orderDate)),
        nowKey,
      ])
    ).sort();

    let timelineKeys: string[] = [];
    if (allMonthKeys.length > 0) {
      const startKey = allDates ? allMonthKeys[0] : addMonthsToKey(nowKey, -5);
      const endKey = allMonthKeys[allMonthKeys.length - 1] > nowKey ? allMonthKeys[allMonthKeys.length - 1] : nowKey;
      let cursor = startKey;
      let guard = 0;
      while (cursor <= endKey && guard < 18) {
        timelineKeys.push(cursor);
        cursor = addMonthsToKey(cursor, 1);
        guard += 1;
      }
    }

    const eventsOrder: SubscriptionMrrEventType[] = [
      'new',
      'expansion',
      'reactivation',
      'contraction',
      'churn',
    ];

    let running = 0;
    const rows = timelineKeys.map((mk) => {
      const monthSubs = filteredSubs.filter(
        (s) => getMonthKey(s.startDate || s.orderDate) === mk
      );
      const byEvent: Record<SubscriptionMrrEventType, number> = {
        new: 0,
        expansion: 0,
        reactivation: 0,
        contraction: 0,
        churn: 0,
      };
      monthSubs.forEach((s) => {
        const val =
          reportTab === 'report_mrr_breakdown' || reportTab === 'report_mrr_timeline'
            ? s.mrrEventType === 'churn' || s.mrrEventType === 'contraction'
              ? -s.mrrAmount
              : s.mrrAmount
            : metricValue(s);
        byEvent[s.mrrEventType] = (byEvent[s.mrrEventType] || 0) + val;
      });
      const net = eventsOrder.reduce((acc, ev) => acc + byEvent[ev], 0);
      running += Math.max(0, net);
      return {
        monthKey: mk,
        label: formatMonthLabel(mk),
        total: Math.max(0, cumulative && reportTab === 'report_mrr_timeline' ? running : net),
        rawNet: net,
        byEvent,
        count: monthSubs.length,
      };
    });

    if (sortDir === 'desc') return [...rows].reverse();
    return rows;
  }, [filteredSubs, allDates, cumulative, reportTab, sortDir, measure]);

  // Breakdown by plan / stage for Pie view
  const pieSegments = useMemo(() => {
    const map = new Map<string, { label: string; value: number; color: string }>();
    if (reportTab === 'report_mrr_breakdown') {
      filteredSubs.forEach((s) => {
        const ev = s.mrrEventType;
        const curr = map.get(ev) || {
          label: MRR_EVENT_META[ev].label,
          value: 0,
          color: MRR_EVENT_META[ev].color,
        };
        curr.value += Math.max(0, s.mrrAmount);
        map.set(ev, curr);
      });
    } else {
      filteredSubs.forEach((s, idx) => {
        const key = s.stage;
        const meta = SUBSCRIPTION_STAGE_META[key];
        const curr = map.get(key) || {
          label: meta.label,
          value: 0,
          color: meta.dotColor || CHART_COLORS[idx % CHART_COLORS.length],
        };
        curr.value += Math.max(0, metricValue(s));
        map.set(key, curr);
      });
    }
    return Array.from(map.values()).filter((seg) => seg.value > 0);
  }, [filteredSubs, reportTab, measure]);

  // Cohort retention matrix
  const cohortRows = useMemo(() => {
    const nowKey = new Date().toISOString().slice(0, 7);
    const groups = new Map<string, Subscription[]>();
    filteredSubs
      .filter((s) => s.recordType !== 'quotation')
      .forEach((s) => {
        const mk = getMonthKey(s.startDate || s.orderDate);
        if (!groups.has(mk)) groups.set(mk, []);
        groups.get(mk)!.push(s);
      });
    const keys = Array.from(groups.keys()).sort().reverse().slice(0, 8);
    const maxOffset = 6;
    const rows = keys.map((mk) => {
      const subs = groups.get(mk) || [];
      const totalMrr = subs.reduce((a, b) => a + b.mrrAmount, 0);
      const cells = Array.from({ length: maxOffset }, (_, offset) => {
        const targetKey = addMonthsToKey(mk, offset);
        if (targetKey > nowKey) return null;
        const alive = subs.filter((s) => {
          if (s.stage !== 'churned') return true;
          if (!s.endDate) return false;
          return monthDiff(mk, getMonthKey(s.endDate)) >= offset;
        });
        const aliveMrr = alive.reduce((a, b) => a + b.mrrAmount, 0);
        if (retentionMeasure === 'count') {
          return { display: `${alive.length}`, pct: subs.length ? Math.round((alive.length / subs.length) * 100) : 0 };
        }
        if (retentionMeasure === 'mrr') {
          return { display: formatVND(aliveMrr), pct: totalMrr ? Math.round((aliveMrr / totalMrr) * 100) : 0 };
        }
        const pct = subs.length ? Math.round((alive.length / subs.length) * 100) : 0;
        return { display: `${pct}%`, pct };
      });
      return {
        monthKey: mk,
        label: formatMonthLongVi(mk),
        totalCount: subs.length,
        totalMrr,
        cells,
      };
    });

    const averages = Array.from({ length: maxOffset }, (_, offset) => {
      const valid = rows
        .map((r) => r.cells[offset])
        .filter((c): c is { display: string; pct: number } => c !== null);
      if (!valid.length) return null;
      return Math.round(valid.reduce((a, b) => a + b.pct, 0) / valid.length);
    });

    return { rows, averages };
  }, [filteredSubs, retentionMeasure]);

  const title =
    reportTab === 'report_subscriptions'
      ? 'Phân tích đăng ký'
      : reportTab === 'report_retention'
      ? 'Phân tích tỷ lệ giữ chân'
      : reportTab === 'report_mrr_breakdown'
      ? 'Phân chia MRR'
      : 'Phân tích MRR';

  const handleExportCsv = () => {
    if (reportTab === 'report_retention') {
      exportRowsToCsv(
        'cohort_retention.csv',
        ['Ngày hợp đồng đầu tiên', 'Số tập dữ liệu', '+0', '+1', '+2', '+3', '+4', '+5'],
        cohortRows.rows.map((r) => [
          r.label,
          r.totalCount,
          ...r.cells.map((c) => (c ? c.display : '')),
        ])
      );
      return;
    }
    exportRowsToCsv(
      `${reportTab}.csv`,
      ['Tháng', 'Số lượng', 'Giá trị (VND)'],
      monthlySeries.map((r) => [r.label, r.count, r.total])
    );
  };

  // Render SVG Bar / Line / Pie charts
  const maxVal = Math.max(1, ...monthlySeries.map((r) => r.total));
  const pieTotal = pieSegments.reduce((a, b) => a + b.value, 0) || 1;

  const renderSvgChart = () => {
    if (filteredSubs.length === 0) {
      return (
        <div className="py-20 flex flex-col items-center justify-center text-center">
          <div className="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center mb-4">
            <FolderOpen className="w-8 h-8 text-slate-400" />
          </div>
          <p className="text-base font-semibold text-slate-900">Không có dữ liệu để hiển thị</p>
          <p className="text-xs text-slate-500 mt-1 max-w-md">
            Hãy thêm một số hợp đồng đăng ký hoặc điều chỉnh lại bộ lọc trên thanh tìm kiếm.
          </p>
        </div>
      );
    }

    if (chartType === 'pie') {
      let acc = 0;
      return (
        <div className="py-8 flex flex-col md:flex-row items-center justify-center gap-10">
          <svg viewBox="0 0 220 220" className="w-56 h-56 shrink-0">
            {pieSegments.map((seg) => {
              const frac = seg.value / pieTotal;
              const startAngle = acc * Math.PI * 2 - Math.PI / 2;
              acc += frac;
              const endAngle = acc * Math.PI * 2 - Math.PI / 2;
              if (frac >= 0.999) {
                return <circle key={seg.label} cx="110" cy="110" r="88" fill={seg.color} />;
              }
              const x1 = 110 + 88 * Math.cos(startAngle);
              const y1 = 110 + 88 * Math.sin(startAngle);
              const x2 = 110 + 88 * Math.cos(endAngle);
              const y2 = 110 + 88 * Math.sin(endAngle);
              const largeArc = frac > 0.5 ? 1 : 0;
              return (
                <path
                  key={seg.label}
                  d={`M 110 110 L ${x1} ${y1} A 88 88 0 ${largeArc} 1 ${x2} ${y2} Z`}
                  fill={seg.color}
                  stroke="#ffffff"
                  strokeWidth="2"
                />
              );
            })}
            <circle cx="110" cy="110" r="46" fill="#ffffff" />
            <text x="110" y="106" textAnchor="middle" className="fill-slate-400 text-[10px]">
              Tổng cộng
            </text>
            <text x="110" y="122" textAnchor="middle" className="fill-slate-900 text-[11px] font-bold">
              {pieSegments.length} nhóm
            </text>
          </svg>
          <div className="space-y-2.5 min-w-[220px]">
            {pieSegments.map((seg) => (
              <div key={seg.label} className="flex items-center justify-between gap-4 text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: seg.color }} />
                  <span className="font-medium text-slate-700">{seg.label}</span>
                </div>
                <span className="tabular-nums font-semibold text-slate-900">
                  {formatMetric(seg.value)} ({Math.round((seg.value / pieTotal) * 100)}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      );
    }

    const width = 760;
    const height = 280;
    const padLeft = 88;
    const padRight = 24;
    const padTop = 20;
    const padBottom = 38;
    const innerW = width - padLeft - padRight;
    const innerH = height - padTop - padBottom;
    const ticks = [0, 0.25, 0.5, 0.75, 1];

    if (chartType === 'line') {
      const points = monthlySeries.map((r, i) => {
        const x =
          padLeft +
          (monthlySeries.length <= 1 ? innerW / 2 : (i / (monthlySeries.length - 1)) * innerW);
        const y = padTop + innerH - (r.total / maxVal) * innerH;
        return { x, y, r };
      });
      const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
      const areaD =
        points.length > 0
          ? `${pathD} L ${points[points.length - 1].x} ${padTop + innerH} L ${points[0].x} ${padTop + innerH} Z`
          : '';
      return (
        <div className="w-full overflow-x-auto py-4">
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full max-w-4xl mx-auto h-72">
            {ticks.map((t) => {
              const y = padTop + innerH - t * innerH;
              return (
                <g key={t}>
                  <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#e2e8f0" strokeWidth="1" />
                  <text x={padLeft - 10} y={y + 4} textAnchor="end" className="fill-slate-400 text-[10px]">
                    {measure === 'count' ? Math.round(maxVal * t) : `${Math.round((maxVal * t) / 1000000)}tr`}
                  </text>
                </g>
              );
            })}
            {areaD && <path d={areaD} fill="#00A09D" fillOpacity="0.12" />}
            {pathD && <path d={pathD} fill="none" stroke="#00A09D" strokeWidth="2.5" />}
            {points.map((p) => (
              <g key={p.r.monthKey}>
                <circle cx={p.x} cy={p.y} r="4.5" fill="#ffffff" stroke="#00A09D" strokeWidth="2.5" />
                <text x={p.x} y={height - 14} textAnchor="middle" className="fill-slate-500 text-[11px]">
                  {p.r.label}
                </text>
                <title>{`${p.r.label}: ${formatMetric(p.r.total)}`}</title>
              </g>
            ))}
          </svg>
        </div>
      );
    }

    // Bar chart (stacked by event type for MRR breakdown, otherwise single bar)
    const barGap = 16;
    const slotW = innerW / Math.max(1, monthlySeries.length);
    const barW = Math.min(64, Math.max(18, slotW - barGap));
    const eventsOrder: SubscriptionMrrEventType[] = ['new', 'expansion', 'reactivation'];
    return (
      <div className="w-full overflow-x-auto py-4">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full max-w-4xl mx-auto h-72">
          {ticks.map((t) => {
            const y = padTop + innerH - t * innerH;
            return (
              <g key={t}>
                <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#e2e8f0" strokeWidth="1" />
                <text x={padLeft - 10} y={y + 4} textAnchor="end" className="fill-slate-400 text-[10px]">
                  {measure === 'count' ? Math.round(maxVal * t) : `${Math.round((maxVal * t) / 1000000)}tr`}
                </text>
              </g>
            );
          })}
          {monthlySeries.map((r, i) => {
            const cx = padLeft + i * slotW + slotW / 2;
            if (reportTab === 'report_mrr_breakdown' && stacked) {
              let currY = padTop + innerH;
              return (
                <g key={r.monthKey}>
                  {eventsOrder.map((ev) => {
                    const val = Math.max(0, r.byEvent[ev] || 0);
                    if (val <= 0) return null;
                    const h = (val / maxVal) * innerH;
                    currY -= h;
                    return (
                      <rect
                        key={ev}
                        x={cx - barW / 2}
                        y={currY}
                        width={barW}
                        height={Math.max(2, h)}
                        rx="3"
                        fill={MRR_EVENT_META[ev].color}
                      >
                        <title>{`${r.label} - ${MRR_EVENT_META[ev].label}: ${formatVND(val)}`}</title>
                      </rect>
                    );
                  })}
                  <text x={cx} y={height - 14} textAnchor="middle" className="fill-slate-500 text-[11px]">
                    {r.label}
                  </text>
                </g>
              );
            }
            const h = (r.total / maxVal) * innerH;
            return (
              <g key={r.monthKey}>
                <rect
                  x={cx - barW / 2}
                  y={padTop + innerH - h}
                  width={barW}
                  height={Math.max(r.total > 0 ? 3 : 0, h)}
                  rx="4"
                  fill={i % 2 === 0 ? '#714B67' : '#00A09D'}
                >
                  <title>{`${r.label}: ${formatMetric(r.total)}`}</title>
                </rect>
                <text x={cx} y={height - 14} textAnchor="middle" className="fill-slate-500 text-[11px]">
                  {r.label}
                </text>
              </g>
            );
          })}
        </svg>
        {reportTab === 'report_mrr_breakdown' && (
          <div className="flex flex-wrap items-center justify-center gap-5 mt-2 text-xs text-slate-600">
            {eventsOrder.map((ev) => (
              <span key={ev} className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: MRR_EVENT_META[ev].color }} />
                {MRR_EVENT_META[ev].label}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-4">
      {/* Control Panel Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-bold text-slate-900">{title}</h1>
        </div>

        <div className="flex-1 max-w-md flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-lg">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          {reportTab === 'report_subscriptions' && filterActivePaused && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#714B67]/10 text-[#714B67] text-[11px] font-medium whitespace-nowrap">
              Đang thực hiện hay Đã tạm ngừng
              <button type="button" onClick={() => setFilterActivePaused(false)} className="cursor-pointer">
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {reportTab === 'report_subscriptions' && filterRecurring && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#714B67]/10 text-[#714B67] text-[11px] font-medium whitespace-nowrap">
              Định kỳ
              <button type="button" onClick={() => setFilterRecurring(false)} className="cursor-pointer">
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {reportTab === 'report_mrr_breakdown' && groupChip && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-teal-50 text-teal-700 text-[11px] font-medium whitespace-nowrap">
              Ngày sự kiện: Tháng &gt; Kiểu Sự kiện
              <button type="button" onClick={() => setGroupChip(false)} className="cursor-pointer">
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm kiếm..."
            className="flex-1 min-w-[80px] text-xs outline-none bg-transparent text-slate-800"
          />
        </div>

        {reportTab !== 'report_retention' && (
          <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('graph')}
              title="Biểu đồ"
              className={`p-1.5 rounded-md cursor-pointer ${viewMode === 'graph' ? 'bg-teal-50 text-teal-700' : 'text-slate-500 hover:bg-slate-50'}`}
            >
              <BarChart3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('pivot')}
              title="Bảng tổng hợp"
              className={`p-1.5 rounded-md cursor-pointer ${viewMode === 'pivot' ? 'bg-teal-50 text-teal-700' : 'text-slate-500 hover:bg-slate-50'}`}
            >
              <Table2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              title="Danh sách"
              className={`p-1.5 rounded-md cursor-pointer ${viewMode === 'list' ? 'bg-teal-50 text-teal-700' : 'text-slate-500 hover:bg-slate-50'}`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Measure & Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {reportTab === 'report_retention' ? (
            <>
              <select
                value={retentionMeasure}
                onChange={(e) => setRetentionMeasure(e.target.value as 'rate' | 'count' | 'mrr')}
                className="px-3 py-1.5 text-xs font-semibold bg-[#714B67] text-white rounded-lg cursor-pointer"
              >
                <option value="rate">Chỉ số (% giữ chân)</option>
                <option value="count">Số lượng hợp đồng</option>
                <option value="mrr">MRR giữ chân</option>
              </select>
              <select
                value={interval}
                onChange={(e) => setInterval(e.target.value as 'month' | 'quarter')}
                className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
              >
                <option value="month">Tháng</option>
                <option value="quarter">Quý</option>
              </select>
              <button
                type="button"
                onClick={handleExportCsv}
                title="Tải xuống CSV"
                className="p-1.5 bg-white border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-4 h-4" />
              </button>
            </>
          ) : (
            <>
              <select
                value={measure}
                onChange={(e) => setMeasure(e.target.value as 'mrr' | 'arr' | 'total' | 'count')}
                className="px-3 py-1.5 text-xs font-semibold bg-[#714B67] text-white rounded-lg cursor-pointer"
              >
                <option value="mrr">
                  {reportTab === 'report_subscriptions' ? 'Định kỳ hàng tháng' : 'Biến động MRR'}
                </option>
                <option value="arr">Định kỳ hàng năm (ARR)</option>
                <option value="total">Tổng giá trị hợp đồng</option>
                <option value="count">Số lượng đăng ký</option>
              </select>
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Bảng tính
              </button>
            </>
          )}
        </div>

        {reportTab !== 'report_retention' && viewMode === 'graph' && (
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            {reportTab === 'report_mrr_breakdown' && (
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allDates}
                  onChange={(e) => setAllDates(e.target.checked)}
                  className="accent-emerald-600"
                />
                <span>All dates</span>
              </label>
            )}
            {reportTab === 'report_mrr_timeline' && (
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={cumulative}
                  onChange={(e) => setCumulative(e.target.checked)}
                  className="accent-emerald-600"
                />
                <span>Tích lũy</span>
              </label>
            )}
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={stacked}
                onChange={(e) => setStacked(e.target.checked)}
                className="accent-emerald-600"
              />
              <span>Chồng</span>
            </label>
            <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg overflow-hidden">
              <button
                type="button"
                onClick={() => setSortDir('desc')}
                className={`p-1.5 cursor-pointer ${sortDir === 'desc' ? 'bg-slate-100 text-slate-900' : 'text-slate-400'}`}
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSortDir('asc')}
                className={`p-1.5 cursor-pointer ${sortDir === 'asc' ? 'bg-slate-100 text-slate-900' : 'text-slate-400'}`}
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg overflow-hidden">
              <button
                type="button"
                onClick={() => setChartType('bar')}
                className={`p-1.5 cursor-pointer ${chartType === 'bar' ? 'bg-slate-100 text-slate-900' : 'text-slate-400'}`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setChartType('line')}
                className={`p-1.5 cursor-pointer ${chartType === 'line' ? 'bg-slate-100 text-slate-900' : 'text-slate-400'}`}
              >
                <LineChart className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setChartType('pie')}
                className={`p-1.5 cursor-pointer ${chartType === 'pie' ? 'bg-slate-100 text-slate-900' : 'text-slate-400'}`}
              >
                <PieChart className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Content Card */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {reportTab === 'report_retention' ? (
          cohortRows.rows.length === 0 ? (
            <div className="py-20 flex flex-col items-center justify-center text-center">
              <div className="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center mb-4">
                <FolderOpen className="w-8 h-8 text-slate-400" />
              </div>
              <p className="text-base font-semibold text-slate-900">Không có dữ liệu để hiển thị</p>
              <p className="text-xs text-slate-500 mt-1 max-w-md">
                Cố gắng thêm một số bản ghi đăng ký để hệ thống tự động tính ma trận tỷ lệ giữ chân theo tháng.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                    <th className="py-3 px-4 font-medium">Ngày hợp đồng đầu tiên</th>
                    <th className="py-3 px-4 font-medium text-right">Số tập dữ liệu</th>
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <th key={i} className="py-3 px-4 font-medium text-center">
                        +{i}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cohortRows.rows.map((row) => (
                    <tr key={row.monthKey}>
                      <td className="py-2.5 px-4 font-medium text-slate-700">{row.label}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums text-slate-600">{row.totalCount}</td>
                      {row.cells.map((cell, idx) => {
                        if (!cell) {
                          return <td key={idx} className="py-2.5 px-3 text-center text-slate-300">—</td>;
                        }
                        const alpha = Math.max(0.08, Math.min(0.85, cell.pct / 100));
                        return (
                          <td key={idx} className="py-1.5 px-1.5 text-center">
                            <div
                              className="rounded-md py-1.5 px-2 tabular-nums font-semibold"
                              style={{
                                backgroundColor: `rgba(0, 160, 157, ${alpha})`,
                                color: cell.pct >= 55 ? '#ffffff' : '#0f172a',
                              }}
                            >
                              {cell.display}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-semibold border-t border-slate-200">
                    <td className="py-3 px-4 text-slate-800">Trung bình</td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-700">
                      {Math.round(
                        cohortRows.rows.reduce((a, b) => a + b.totalCount, 0) /
                          Math.max(1, cohortRows.rows.length)
                      )}
                    </td>
                    {cohortRows.averages.map((avg, idx) => (
                      <td key={idx} className="py-3 px-3 text-center tabular-nums text-slate-700">
                        {avg !== null ? `${avg}%` : '—'}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )
        ) : viewMode === 'graph' ? (
          <div className="p-4">{renderSvgChart()}</div>
        ) : viewMode === 'pivot' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-3 px-4 font-medium">Tháng</th>
                  <th className="py-3 px-4 font-medium text-right">Số đăng ký</th>
                  <th className="py-3 px-4 font-medium text-right">Mới</th>
                  <th className="py-3 px-4 font-medium text-right">Mở rộng</th>
                  <th className="py-3 px-4 font-medium text-right">Tổng cộng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlySeries.map((r) => (
                  <tr key={r.monthKey} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-medium text-slate-800">{r.label}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums text-slate-600">{r.count}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums text-emerald-700">{formatVND(r.byEvent.new)}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums text-violet-700">{formatVND(r.byEvent.expansion)}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums font-semibold text-slate-900">{formatMetric(r.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-3 px-4 font-medium">Số</th>
                  <th className="py-3 px-4 font-medium">Khách hàng</th>
                  <th className="py-3 px-4 font-medium">Gói cước</th>
                  <th className="py-3 px-4 font-medium text-right">MRR</th>
                  <th className="py-3 px-4 font-medium text-right">Tổng</th>
                  <th className="py-3 px-4 font-medium">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSubs.map((s) => (
                  <tr
                    key={s.id}
                    onClick={() => onOpenSubscription?.(s)}
                    className="hover:bg-slate-50 cursor-pointer"
                  >
                    <td className="py-2.5 px-4 font-mono font-semibold text-[#714B67]">{s.refNumber}</td>
                    <td className="py-2.5 px-4 text-slate-800">{s.customerName}</td>
                    <td className="py-2.5 px-4 text-slate-600">{s.planName || '—'}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums font-medium">{formatVND(s.mrrAmount)}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums">{formatVND(s.totalAmount)}</td>
                    <td className="py-2.5 px-4">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium border ${SUBSCRIPTION_STAGE_META[s.stage].badgeClass}`}>
                        {SUBSCRIPTION_STAGE_META[s.stage].label}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
