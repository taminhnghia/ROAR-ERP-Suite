import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  LineChart,
  PieChart,
  Search,
  Sparkles,
  Table2,
  X,
} from 'lucide-react';
import { RentalOrder } from '../../../types/erp';
import { formatVND } from '../../../utils/format';
import {
  diffDaysISO,
  exportRentalCsv,
  RENTAL_STATUS_META,
} from './rentalDefaults';

interface RentalAnalyticsProps {
  orders: RentalOrder[];
  canCreate: boolean;
  onCreateNew: () => void;
}

export const RentalAnalytics: React.FC<RentalAnalyticsProps> = ({
  orders,
  canCreate,
  onCreateNew,
}) => {
  const currentYear = String(new Date().getFullYear());
  const [search, setSearch] = useState('');
  const [filterConfirmed, setFilterConfirmed] = useState(true);
  const [filterYear, setFilterYear] = useState(true);
  const [measure, setMeasure] = useState<'qty_daily' | 'orders' | 'revenue' | 'deposit' | 'days'>('qty_daily');
  const [viewMode, setViewMode] = useState<'graph' | 'pivot'>('graph');
  const [chartType, setChartType] = useState<'bar' | 'line' | 'pie'>('bar');
  const [cumulative, setCumulative] = useState(false);
  const [stacked, setStacked] = useState(true);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (filterConfirmed && (o.status === 'draft' || o.status === 'cancelled')) return false;
      if (filterYear && o.pickupDate && !o.pickupDate.startsWith(currentYear)) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.productName.toLowerCase().includes(q)
      );
    });
  }, [orders, search, filterConfirmed, filterYear, currentYear]);

  const metricOf = (o: RentalOrder) => {
    const days = diffDaysISO(o.pickupDate, o.returnDate);
    if (measure === 'orders') return 1;
    if (measure === 'revenue') return o.totalAmount + o.lateFee;
    if (measure === 'deposit') return o.depositAmount;
    if (measure === 'days') return days * o.quantity;
    return o.quantity;
  };

  const formatMetric = (v: number) =>
    measure === 'revenue' || measure === 'deposit' ? formatVND(v) : String(Math.round(v));

  const monthlySeries = useMemo(() => {
    const months = Array.from({ length: 12 }, (_, i) => `${currentYear}-${String(i + 1).padStart(2, '0')}`);
    let running = 0;
    const rows = months.map((mk, idx) => {
      const mOrders = filtered.filter((o) => (o.pickupDate || '').startsWith(mk));
      const raw = mOrders.reduce((acc, o) => acc + metricOf(o), 0);
      running += raw;
      return {
        monthKey: mk,
        label: `T${idx + 1}`,
        count: mOrders.length,
        revenue: mOrders.reduce((acc, o) => acc + o.totalAmount + o.lateFee, 0),
        value: cumulative ? running : raw,
      };
    });
    return sortDir === 'desc' ? [...rows].reverse() : rows;
  }, [filtered, currentYear, measure, cumulative, sortDir]);

  const statusSegments = useMemo(() => {
    const map = new Map<string, { label: string; value: number; color: string }>();
    filtered.forEach((o) => {
      const meta = RENTAL_STATUS_META[o.status];
      const curr = map.get(o.status) || { label: meta.label, value: 0, color: meta.barColor };
      curr.value += metricOf(o);
      map.set(o.status, curr);
    });
    return Array.from(map.values()).filter((s) => s.value > 0);
  }, [filtered, measure]);

  const maxVal = Math.max(1, ...monthlySeries.map((r) => r.value));
  const pieTotal = statusSegments.reduce((a, b) => a + b.value, 0) || 1;

  const handleExportCsv = () => {
    exportRentalCsv(
      `phan_tich_cho_thue_${currentYear}.csv`,
      ['Tháng', 'Số đơn', 'Chỉ số', 'Doanh thu (VND)'],
      monthlySeries.map((r) => [r.label, r.count, r.value, r.revenue])
    );
  };

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-bold text-slate-900">Phân tích cho thuê</h1>

        <div className="flex-1 max-w-md flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-lg">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          {filterConfirmed && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#714B67]/10 text-[#714B67] text-[11px] font-medium whitespace-nowrap">
              Đơn hàng đã xác nhận
              <button type="button" onClick={() => setFilterConfirmed(false)} className="cursor-pointer"><X className="w-3 h-3" /></button>
            </span>
          )}
          {filterYear && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#714B67]/10 text-[#714B67] text-[11px] font-medium whitespace-nowrap">
              {`Ngày: ${currentYear}`}
              <button type="button" onClick={() => setFilterYear(false)} className="cursor-pointer"><X className="w-3 h-3" /></button>
            </span>
          )}
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm kiếm..."
            className="flex-1 min-w-[60px] text-xs outline-none bg-transparent"
          />
        </div>

        <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg p-0.5">
          <button
            type="button"
            onClick={() => setViewMode('graph')}
            className={`p-1.5 rounded-md cursor-pointer ${viewMode === 'graph' ? 'bg-teal-50 text-teal-700' : 'text-slate-500'}`}
          >
            <BarChart3 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('pivot')}
            className={`p-1.5 rounded-md cursor-pointer ${viewMode === 'pivot' ? 'bg-teal-50 text-teal-700' : 'text-slate-500'}`}
          >
            <Table2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Measure & toggles */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <select
            value={measure}
            onChange={(e) => setMeasure(e.target.value as typeof measure)}
            className="px-3 py-1.5 text-xs font-semibold bg-[#714B67] text-white rounded-lg cursor-pointer"
          >
            <option value="qty_daily">SL đã đặt hàng ngày</option>
            <option value="orders">Số lượng đơn thuê</option>
            <option value="revenue">Tổng doanh thu cho thuê</option>
            <option value="deposit">Tiền đặt cọc</option>
            <option value="days">Tổng ngày thuê</option>
          </select>
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 hover:bg-slate-50 rounded-lg text-slate-700 cursor-pointer"
          >
            Bảng tính
          </button>
        </div>

        {viewMode === 'graph' && (
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input type="checkbox" checked={cumulative} onChange={(e) => setCumulative(e.target.checked)} className="accent-emerald-600" />
              <span>Tích lũy</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input type="checkbox" checked={stacked} onChange={(e) => setStacked(e.target.checked)} className="accent-emerald-600" />
              <span>Chồng</span>
            </label>
            <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg overflow-hidden">
              <button type="button" onClick={() => setSortDir('desc')} className={`p-1.5 cursor-pointer ${sortDir === 'desc' ? 'bg-slate-100 text-slate-900' : 'text-slate-400'}`}><ArrowDown className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => setSortDir('asc')} className={`p-1.5 cursor-pointer ${sortDir === 'asc' ? 'bg-slate-100 text-slate-900' : 'text-slate-400'}`}><ArrowUp className="w-3.5 h-3.5" /></button>
            </div>
            <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg overflow-hidden">
              <button type="button" onClick={() => setChartType('bar')} className={`p-1.5 cursor-pointer ${chartType === 'bar' ? 'bg-slate-100 text-slate-900' : 'text-slate-400'}`}><BarChart3 className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => setChartType('line')} className={`p-1.5 cursor-pointer ${chartType === 'line' ? 'bg-slate-100 text-slate-900' : 'text-slate-400'}`}><LineChart className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => setChartType('pie')} className={`p-1.5 cursor-pointer ${chartType === 'pie' ? 'bg-slate-100 text-slate-900' : 'text-slate-400'}`}><PieChart className="w-3.5 h-3.5" /></button>
            </div>
          </div>
        )}
      </div>

      {/* Main Card */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-20 px-6 flex flex-col items-center justify-center text-center">
            <div className="relative w-20 h-20 rounded-full bg-slate-100 flex items-center justify-center mb-5">
              <div className="w-12 h-14 bg-white border border-slate-300 rounded-md shadow-xs flex flex-col items-center justify-center gap-1.5">
                <div className="flex gap-2">
                  <span className="w-1 h-1 rounded-full bg-slate-500" />
                  <span className="w-1 h-1 rounded-full bg-slate-500" />
                </div>
                <div className="w-5 h-1.5 border-b-2 border-slate-500 rounded-b-full" />
              </div>
              <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#714B67]/15 flex items-center justify-center">
                <Sparkles className="w-3.5 h-3.5 text-[#714B67]" />
              </span>
            </div>
            <h3 className="text-base font-bold text-slate-900">Chưa có dữ liệu nào!</h3>
            <p className="text-xs text-slate-500 mt-1">Tạo đơn cho thuê mới</p>
            {canCreate && (
              <button
                type="button"
                onClick={onCreateNew}
                className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
              >
                Tạo đơn cho thuê mới
              </button>
            )}
          </div>
        ) : viewMode === 'pivot' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-3 px-4 font-medium">Tháng</th>
                  <th className="py-3 px-4 font-medium text-right">Số đơn</th>
                  <th className="py-3 px-4 font-medium text-right">Chỉ số</th>
                  <th className="py-3 px-4 font-medium text-right">Doanh thu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlySeries.map((r) => (
                  <tr key={r.monthKey} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-semibold text-slate-800">{`${r.label}/${currentYear}`}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums text-slate-600">{r.count}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums font-semibold text-teal-700">{formatMetric(r.value)}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums">{formatVND(r.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : chartType === 'pie' ? (
          <div className="py-8 flex flex-col md:flex-row items-center justify-center gap-10">
            <svg viewBox="0 0 220 220" className="w-56 h-56 shrink-0">
              {(() => {
                let acc = 0;
                return statusSegments.map((seg) => {
                  const frac = seg.value / pieTotal;
                  const a1 = acc * Math.PI * 2 - Math.PI / 2;
                  acc += frac;
                  const a2 = acc * Math.PI * 2 - Math.PI / 2;
                  if (frac >= 0.999) {
                    return <circle key={seg.label} cx="110" cy="110" r="88" fill={seg.color} />;
                  }
                  const x1 = 110 + 88 * Math.cos(a1);
                  const y1 = 110 + 88 * Math.sin(a1);
                  const x2 = 110 + 88 * Math.cos(a2);
                  const y2 = 110 + 88 * Math.sin(a2);
                  return (
                    <path
                      key={seg.label}
                      d={`M 110 110 L ${x1} ${y1} A 88 88 0 ${frac > 0.5 ? 1 : 0} 1 ${x2} ${y2} Z`}
                      fill={seg.color}
                      stroke="#fff"
                      strokeWidth="2"
                    />
                  );
                });
              })()}
              <circle cx="110" cy="110" r="46" fill="#fff" />
            </svg>
            <div className="space-y-2.5 min-w-[220px]">
              {statusSegments.map((seg) => (
                <div key={seg.label} className="flex items-center justify-between gap-4 text-xs">
                  <span className="inline-flex items-center gap-2 font-medium text-slate-700">
                    <span className="w-3 h-3 rounded-xs" style={{ backgroundColor: seg.color }} />
                    {seg.label}
                  </span>
                  <span className="tabular-nums font-semibold text-slate-900">
                    {formatMetric(seg.value)} ({Math.round((seg.value / pieTotal) * 100)}%)
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="p-4 overflow-x-auto">
            <svg viewBox="0 0 760 280" className="w-full max-w-4xl mx-auto h-72">
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = 20 + 220 - t * 220;
                return (
                  <g key={t}>
                    <line x1={70} y1={y} x2={736} y2={y} stroke="#e2e8f0" strokeWidth="1" />
                    <text x={62} y={y + 4} textAnchor="end" className="fill-slate-400 text-[10px]">
                      {measure === 'revenue' || measure === 'deposit'
                        ? `${Math.round((maxVal * t) / 1000000)}tr`
                        : Math.round(maxVal * t)}
                    </text>
                  </g>
                );
              })}
              {chartType === 'line' ? (() => {
                const pts = monthlySeries.map((r, i) => ({
                  x: 70 + (i / Math.max(1, monthlySeries.length - 1)) * 666,
                  y: 20 + 220 - (r.value / maxVal) * 220,
                  r,
                }));
                const pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
                const areaD = `${pathD} L ${pts[pts.length - 1].x} 240 L ${pts[0].x} 240 Z`;
                return (
                  <>
                    <path d={areaD} fill="#00A09D" fillOpacity="0.14" />
                    <path d={pathD} fill="none" stroke="#00A09D" strokeWidth="2.5" />
                    {pts.map((p) => (
                      <g key={p.r.monthKey}>
                        <circle cx={p.x} cy={p.y} r="4" fill="#fff" stroke="#00A09D" strokeWidth="2" />
                        <text x={p.x} y={262} textAnchor="middle" className="fill-slate-500 text-[11px]">{p.r.label}</text>
                        <title>{`${p.r.label}: ${formatMetric(p.r.value)}`}</title>
                      </g>
                    ))}
                  </>
                );
              })() : (
                monthlySeries.map((r, i) => {
                  const slotW = 666 / monthlySeries.length;
                  const barW = Math.min(40, slotW - 14);
                  const cx = 70 + i * slotW + slotW / 2;
                  const h = (r.value / maxVal) * 220;
                  return (
                    <g key={r.monthKey}>
                      <rect
                        x={cx - barW / 2}
                        y={240 - h}
                        width={barW}
                        height={Math.max(r.value > 0 ? 3 : 0, h)}
                        rx="4"
                        fill={stacked && i % 2 === 1 ? '#00A09D' : '#714B67'}
                      >
                        <title>{`${r.label}: ${formatMetric(r.value)}`}</title>
                      </rect>
                      <text x={cx} y={262} textAnchor="middle" className="fill-slate-500 text-[11px]">{r.label}</text>
                    </g>
                  );
                })
              )}
            </svg>
          </div>
        )}
      </div>
    </div>
  );
};
