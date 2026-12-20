import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Download,
  FileText,
  Layers,
  LineChart,
  PieChart,
  Printer,
  Table2,
  X,
} from 'lucide-react';
import { PosOrder, PosRegister, PosSession } from '../../../types/erp';
import { formatVND, todayISO } from '../../../utils/format';
import { exportPosCsv, formatDateTimeVi, nowDateTimeISO } from './posDefaults';

interface PosAnalyticsProps {
  mode: 'report_orders' | 'report_sales_details' | 'report_session' | 'report_prep_time';
  orders: PosOrder[];
  sessions: PosSession[];
  registers: PosRegister[];
  onCloseToOrders: () => void;
}

type OrderMeasure = 'total' | 'qty' | 'discount' | 'avg';
type ChartType = 'bar' | 'line' | 'pie';
type ViewType = 'graph' | 'pivot';

const CHART_COLORS = ['#714B67', '#00A09D', '#e69f5c', '#3b82f6', '#10b981', '#6366f1', '#f43f5e'];

export const PosAnalytics: React.FC<PosAnalyticsProps> = ({
  mode,
  orders,
  sessions,
  registers,
  onCloseToOrders,
}) => {
  const [excludeCancelled, setExcludeCancelled] = useState(true);
  const [measure, setMeasure] = useState<OrderMeasure>('total');
  const [stacked, setStacked] = useState(true);
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [chartType, setChartType] = useState<ChartType>('bar');
  const [viewType, setViewType] = useState<ViewType>('graph');
  const [last30Only, setLast30Only] = useState(true);

  // Sales Details state (Screenshot 12)
  const [salesStart, setSalesStart] = useState(`${todayISO()} 00:00`);
  const [salesEnd, setSalesEnd] = useState(nowDateTimeISO());
  const [selectedRegIds, setSelectedRegIds] = useState<string[]>([]);
  const [showSalesPreview, setShowSalesPreview] = useState(false);

  // Session Report state (Screenshot 13)
  const [selectedSessionId, setSelectedSessionId] = useState<string>(sessions[0]?.id || '');
  const [includePerEmployee, setIncludePerEmployee] = useState(true);
  const [showSessionPreview, setShowSessionPreview] = useState(false);

  const filteredOrders = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);
    const cutoffIso = cutoff.toISOString().slice(0, 10);

    return orders.filter((o) => {
      if (mode === 'report_orders' && excludeCancelled && o.status === 'cancelled') return false;
      if (mode === 'report_prep_time' && last30Only && o.orderDate.slice(0, 10) < cutoffIso) return false;
      return true;
    });
  }, [orders, mode, excludeCancelled, last30Only]);

  const groupedSeries = useMemo(() => {
    const map = new Map<
      string,
      { label: string; total: number; qty: number; discount: number; count: number; prepSum: number }
    >();
    filteredOrders.forEach((o) => {
      const key =
        mode === 'report_prep_time'
          ? o.presetLabel || o.registerName || 'Khác'
          : o.registerName || 'POS';
      const cur = map.get(key) || { label: key, total: 0, qty: 0, discount: 0, count: 0, prepSum: 0 };
      const orderQty = o.items.reduce((s, it) => s + (it.qty || 0), 0);
      cur.total += o.totalAmount;
      cur.qty += orderQty;
      cur.discount += o.discountAmount;
      cur.count += 1;
      cur.prepSum += o.prepTimeMinutes || 0;
      map.set(key, cur);
    });
    const arr = Array.from(map.values()).map((entry) => ({
      ...entry,
      avg: entry.count > 0 ? Math.round(entry.total / entry.count) : 0,
      avgPrep: entry.count > 0 ? Number((entry.prepSum / entry.count).toFixed(1)) : 0,
    }));

    const pickVal = (e: (typeof arr)[number]) => {
      if (mode === 'report_prep_time') return e.avgPrep;
      if (measure === 'qty') return e.qty;
      if (measure === 'discount') return e.discount;
      if (measure === 'avg') return e.avg;
      return e.total;
    };

    arr.sort((a, b) => (sortDir === 'desc' ? pickVal(b) - pickVal(a) : pickVal(a) - pickVal(b)));
    return arr.map((e, i) => ({ ...e, value: pickVal(e), color: CHART_COLORS[i % CHART_COLORS.length] }));
  }, [filteredOrders, mode, measure, sortDir]);

  const maxVal = Math.max(1, ...groupedSeries.map((g) => g.value));
  const totalSum = groupedSeries.reduce((s, g) => s + g.value, 0);

  const formatMetric = (val: number) => {
    if (mode === 'report_prep_time') return `${val.toFixed(1)} phút`;
    if (measure === 'qty') return val.toLocaleString('vi-VN');
    return formatVND(val);
  };

  const handleExport = () => {
    if (mode === 'report_prep_time') {
      exportPosCsv(
        `pos_prep_time_${todayISO()}.csv`,
        ['Kênh / POS', 'Số đơn', 'Thời gian chuẩn bị TB (phút)'],
        groupedSeries.map((g) => [g.label, g.count, g.avgPrep])
      );
    } else {
      exportPosCsv(
        `pos_orders_report_${todayISO()}.csv`,
        ['POS', 'Số đơn', 'Số lượng SP', 'Tổng doanh thu', 'Chiết khấu', 'Giá trị TB'],
        groupedSeries.map((g) => [g.label, g.count, g.qty, g.total, g.discount, g.avg])
      );
    }
  };

  // --- SALES DETAILS REPORT (Screenshot 12) ---
  if (mode === 'report_sales_details') {
    const startDay = salesStart.slice(0, 10);
    const endDay = salesEnd.slice(0, 10);
    const matchedOrders = orders.filter((o) => {
      if (o.status === 'cancelled') return false;
      const d = o.orderDate.slice(0, 10);
      if (d < startDay || d > endDay) return false;
      if (selectedRegIds.length > 0 && !selectedRegIds.includes(o.registerId)) return false;
      return true;
    });
    const matchedTotal = matchedOrders.reduce((s, o) => s + o.totalAmount, 0);
    const matchedTax = matchedOrders.reduce((s, o) => s + o.taxAmount, 0);
    const matchedDiscount = matchedOrders.reduce((s, o) => s + o.discountAmount, 0);
    const byPayment = new Map<string, number>();
    matchedOrders.forEach((o) => {
      const m = o.paymentMethod || 'Tiền mặt';
      byPayment.set(m, (byPayment.get(m) || 0) + o.totalAmount);
    });

    return (
      <div className="max-w-3xl mx-auto p-6">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-800">Chi tiết bán hàng</h2>
            <button
              onClick={onCloseToOrders}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X size={18} />
            </button>
          </div>
          <div className="p-6 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Ngày bắt đầu</label>
                <input
                  type="text"
                  value={salesStart}
                  onChange={(e) => setSalesStart(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#00A09D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Ngày kết thúc</label>
                <input
                  type="text"
                  value={salesEnd}
                  onChange={(e) => setSalesEnd(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#00A09D]"
                />
              </div>
            </div>

            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 text-left w-10">Chọn</th>
                    <th className="py-2.5 px-3 text-left">POS</th>
                    <th className="py-2.5 px-3 text-left">Đóng</th>
                    <th className="py-2.5 px-3 text-right">Số dư</th>
                    <th className="py-2.5 px-3 text-left">Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {registers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400 text-sm">
                        Chưa có điểm bán POS nào. Hãy tạo cửa hàng ở mục Báo cáo tổng quan.
                      </td>
                    </tr>
                  ) : (
                    registers.map((r) => {
                      const regSessions = sessions.filter((s) => s.registerId === r.id);
                      const lastSes = regSessions[0];
                      const checked = selectedRegIds.includes(r.id);
                      return (
                        <tr key={r.id} className="border-b border-slate-100 last:border-b-0 hover:bg-slate-50">
                          <td className="py-2.5 px-3">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedRegIds((prev) =>
                                  prev.includes(r.id) ? prev.filter((id) => id !== r.id) : [...prev, r.id]
                                )
                              }
                            />
                          </td>
                          <td className="py-2.5 px-3 font-medium text-slate-800">{r.name}</td>
                          <td className="py-2.5 px-3 text-slate-500">
                            {lastSes?.closedAt ? formatDateTimeVi(lastSes.closedAt) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-slate-700">
                            {formatVND(lastSes?.closingBalance || lastSes?.expectedBalance || 0)}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">
                            {lastSes?.status === 'opened' ? 'Đang mở' : lastSes?.status === 'closed' ? 'Đã đóng' : 'Mới'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {showSalesPreview && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <div>
                    <div className="text-sm font-semibold text-slate-800">Tóm tắt doanh số POS</div>
                    <div className="text-xs text-slate-500">
                      {salesStart} → {salesEnd}
                    </div>
                  </div>
                  <span className="text-sm font-bold text-[#714B67]">{formatVND(matchedTotal)}</span>
                </div>
                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div className="bg-white rounded-lg p-3 border border-slate-200">
                    <div className="text-slate-500">Số đơn hàng</div>
                    <div className="text-base font-bold text-slate-800 mt-0.5">{matchedOrders.length}</div>
                  </div>
                  <div className="bg-white rounded-lg p-3 border border-slate-200">
                    <div className="text-slate-500">Thuế (VAT)</div>
                    <div className="text-base font-bold text-slate-800 mt-0.5">{formatVND(matchedTax)}</div>
                  </div>
                  <div className="bg-white rounded-lg p-3 border border-slate-200">
                    <div className="text-slate-500">Chiết khấu</div>
                    <div className="text-base font-bold text-slate-800 mt-0.5">{formatVND(matchedDiscount)}</div>
                  </div>
                </div>
                <div className="space-y-1.5 text-xs">
                  <div className="font-semibold text-slate-600">Theo phương thức thanh toán:</div>
                  {byPayment.size === 0 ? (
                    <div className="text-slate-400">Không có giao dịch trong khoảng thời gian này.</div>
                  ) : (
                    Array.from(byPayment.entries()).map(([method, amt]) => (
                      <div key={method} className="flex justify-between py-1 border-b border-slate-200/70 last:border-b-0">
                        <span className="text-slate-700">{method}</span>
                        <span className="font-semibold tabular-nums text-slate-800">{formatVND(amt)}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 pt-2">
              <button
                onClick={() => {
                  setShowSalesPreview(true);
                  setTimeout(() => window.print(), 100);
                }}
                className="px-4 py-2 rounded-lg bg-[#714B67] text-white text-sm font-medium hover:opacity-95 flex items-center gap-1.5"
              >
                <Printer size={15} />
                In
              </button>
              <button
                onClick={() => setShowSalesPreview(true)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
              >
                Xem trước
              </button>
              <button
                onClick={onCloseToOrders}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 text-sm hover:bg-slate-50"
              >
                Huỷ bỏ
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- SESSION REPORT (Screenshot 13) ---
  if (mode === 'report_session') {
    const activeSession = sessions.find((s) => s.id === selectedSessionId) || sessions[0];
    const sesOrders = activeSession
      ? orders.filter((o) => o.sessionId === activeSession.id || o.sessionCode === activeSession.sessionCode)
      : [];
    const byCashier = new Map<string, { count: number; total: number }>();
    sesOrders.forEach((o) => {
      const k = o.cashierName || 'Thu ngân';
      const cur = byCashier.get(k) || { count: 0, total: 0 };
      cur.count += 1;
      cur.total += o.totalAmount;
      byCashier.set(k, cur);
    });

    return (
      <div className="max-w-2xl mx-auto p-6">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-800">Báo cáo phiên</h2>
            <button
              onClick={onCloseToOrders}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X size={18} />
            </button>
          </div>
          <div className="p-6 space-y-5">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Phiên POS</label>
              <select
                value={activeSession?.id || ''}
                onChange={(e) => setSelectedSessionId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#00A09D] bg-white"
              >
                {sessions.length === 0 ? (
                  <option value="">Chưa có phiên nào</option>
                ) : (
                  sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.sessionCode} — {s.registerName} ({s.openedBy})
                    </option>
                  ))
                )}
              </select>
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={includePerEmployee}
                onChange={(e) => setIncludePerEmployee(e.target.checked)}
                className="accent-[#00A09D] w-4 h-4 rounded"
              />
              Thêm báo cáo cho mỗi nhân viên
            </label>

            {showSessionPreview && activeSession && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <div>
                    <div className="text-sm font-semibold text-slate-800">
                      Z-Report: {activeSession.sessionCode}
                    </div>
                    <div className="text-xs text-slate-500">
                      {activeSession.registerName} • Mở bởi {activeSession.openedBy}
                    </div>
                  </div>
                  <span className="text-sm font-bold text-[#714B67]">
                    {formatVND(sesOrders.reduce((s, o) => s + o.totalAmount, 0))}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div className="bg-white p-3 rounded-lg border border-slate-200">
                    <div className="text-slate-500">Tiền mở két</div>
                    <div className="font-semibold text-slate-800 mt-0.5">{formatVND(activeSession.openingBalance)}</div>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200">
                    <div className="text-slate-500">Dự kiến cuối ca</div>
                    <div className="font-semibold text-slate-800 mt-0.5">{formatVND(activeSession.expectedBalance)}</div>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200">
                    <div className="text-slate-500">Số đơn</div>
                    <div className="font-semibold text-slate-800 mt-0.5">{sesOrders.length}</div>
                  </div>
                </div>
                {includePerEmployee && (
                  <div className="space-y-1 text-xs">
                    <div className="font-semibold text-slate-600">Theo nhân viên thu ngân:</div>
                    {byCashier.size === 0 ? (
                      <div className="text-slate-400">Chưa có đơn trong phiên này.</div>
                    ) : (
                      Array.from(byCashier.entries()).map(([emp, info]) => (
                        <div key={emp} className="flex justify-between py-1 border-b border-slate-200/70 last:border-b-0">
                          <span className="text-slate-700">
                            {emp} ({info.count} đơn)
                          </span>
                          <span className="font-semibold tabular-nums text-slate-800">{formatVND(info.total)}</span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center gap-2 pt-2">
              <button
                disabled={!activeSession}
                onClick={() => {
                  setShowSessionPreview(true);
                  setTimeout(() => window.print(), 100);
                }}
                className="px-4 py-2 rounded-lg bg-[#714B67] text-white text-sm font-medium hover:opacity-95 disabled:opacity-40 flex items-center gap-1.5"
              >
                <Printer size={15} />
                In
              </button>
              <button
                disabled={!activeSession}
                onClick={() => setShowSessionPreview(true)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50 disabled:opacity-40"
              >
                Xem trước
              </button>
              <button
                onClick={onCloseToOrders}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 text-sm hover:bg-slate-50"
              >
                Huỷ bỏ
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- GRAPH / PIVOT ANALYTICS (Screenshots 4, 10, 14) ---
  return (
    <div className="flex flex-col h-full">
      {/* Control bar */}
      <div className="bg-white border-b border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <h2 className="text-base font-semibold text-slate-800">
            {mode === 'report_prep_time' ? 'Báo cáo thời gian chuẩn bị' : 'Phân tích đơn hàng'}
          </h2>
          {mode === 'report_orders' ? (
            <button
              onClick={() => setExcludeCancelled((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs border transition ${
                excludeCancelled
                  ? 'bg-[#714B67]/10 border-[#714B67]/30 text-[#714B67] font-medium'
                  : 'bg-slate-50 border-slate-200 text-slate-500'
              }`}
            >
              Không bị hủy
              {excludeCancelled && <X size={12} />}
            </button>
          ) : (
            <button
              onClick={() => setLast30Only((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs border transition ${
                last30Only
                  ? 'bg-[#714B67]/10 border-[#714B67]/30 text-[#714B67] font-medium'
                  : 'bg-slate-50 border-slate-200 text-slate-500'
              }`}
            >
              30 ngày qua
              {last30Only && <X size={12} />}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 border border-slate-200 rounded-lg p-0.5 bg-slate-50">
          <button
            onClick={() => setViewType('graph')}
            title="Biểu đồ"
            className={`p-1.5 rounded ${viewType === 'graph' ? 'bg-white shadow-xs text-[#00A09D]' : 'text-slate-500'}`}
          >
            <BarChart3 size={15} />
          </button>
          <button
            onClick={() => setViewType('pivot')}
            title="Bảng Pivot"
            className={`p-1.5 rounded ${viewType === 'pivot' ? 'bg-white shadow-xs text-[#00A09D]' : 'text-slate-500'}`}
          >
            <Table2 size={15} />
          </button>
        </div>
      </div>

      {/* Measure & chart toolbar */}
      <div className="bg-white border-b border-slate-200 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {mode === 'report_prep_time' ? (
            <span className="px-3 py-1.5 rounded-lg bg-[#714B67] text-white text-xs font-medium">
              Thời gian chuẩn bị trung bình
            </span>
          ) : (
            <select
              value={measure}
              onChange={(e) => setMeasure(e.target.value as OrderMeasure)}
              className="px-3 py-1.5 rounded-lg bg-[#714B67] text-white text-xs font-medium focus:outline-none"
            >
              <option value="total">Tổng giá</option>
              <option value="qty">Số lượng sản phẩm</option>
              <option value="discount">Chiết khấu</option>
              <option value="avg">Giá trị trung bình</option>
            </select>
          )}
          <button
            onClick={handleExport}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5"
          >
            <Download size={13} />
            Bảng tính
          </button>
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
            <Layers size={13} className="text-slate-400" />
            <input
              type="checkbox"
              checked={stacked}
              onChange={(e) => setStacked(e.target.checked)}
              className="accent-[#00A09D]"
            />
            Chồng
          </label>

          <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden">
            <button
              onClick={() => setSortDir('desc')}
              className={`p-1.5 ${sortDir === 'desc' ? 'bg-slate-100 text-slate-900' : 'text-slate-400'}`}
              title="Giảm dần"
            >
              <ArrowDown size={14} />
            </button>
            <button
              onClick={() => setSortDir('asc')}
              className={`p-1.5 ${sortDir === 'asc' ? 'bg-slate-100 text-slate-900' : 'text-slate-400'}`}
              title="Tăng dần"
            >
              <ArrowUp size={14} />
            </button>
          </div>

          <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden">
            <button
              onClick={() => setChartType('bar')}
              className={`p-1.5 ${chartType === 'bar' ? 'bg-[#00A09D]/10 text-[#00A09D]' : 'text-slate-500'}`}
              title="Cột"
            >
              <BarChart3 size={14} />
            </button>
            <button
              onClick={() => setChartType('line')}
              className={`p-1.5 ${chartType === 'line' ? 'bg-[#00A09D]/10 text-[#00A09D]' : 'text-slate-500'}`}
              title="Đường"
            >
              <LineChart size={14} />
            </button>
            <button
              onClick={() => setChartType('pie')}
              className={`p-1.5 ${chartType === 'pie' ? 'bg-[#00A09D]/10 text-[#00A09D]' : 'text-slate-500'}`}
              title="Tròn"
            >
              <PieChart size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-6 flex-1 overflow-auto">
        {groupedSeries.length === 0 ? (
          <div className="h-80 flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 rounded-2xl bg-[#714B67]/10 text-[#714B67] flex items-center justify-center mb-3">
              <FileText size={30} />
            </div>
            <div className="text-base font-semibold text-slate-800">Chưa có dữ liệu nào!</div>
            <div className="text-sm text-slate-500 mt-1">Tạo đơn hàng POS mới</div>
          </div>
        ) : viewType === 'pivot' ? (
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4 text-left">{mode === 'report_prep_time' ? 'Kênh / POS' : 'POS'}</th>
                  <th className="py-3 px-4 text-right">Số đơn</th>
                  <th className="py-3 px-4 text-right">SL sản phẩm</th>
                  <th className="py-3 px-4 text-right">Doanh thu</th>
                  <th className="py-3 px-4 text-right">Chiết khấu</th>
                  <th className="py-3 px-4 text-right">Thời gian CB TB</th>
                </tr>
              </thead>
              <tbody>
                {groupedSeries.map((g) => (
                  <tr key={g.label} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-3 px-4 font-medium text-slate-800 flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: g.color }} />
                      {g.label}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">{g.count}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{g.qty}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-medium">{formatVND(g.total)}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-600">{formatVND(g.discount)}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-600">{g.avgPrep.toFixed(1)} phút</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
            {chartType === 'bar' && (
              <div className="flex items-end gap-6 h-72 pt-8 border-b border-slate-200 px-4">
                {groupedSeries.map((g) => {
                  const pct = Math.max(6, Math.round((g.value / maxVal) * 100));
                  return (
                    <div key={g.label} className="flex-1 flex flex-col items-center justify-end h-full min-w-[70px]">
                      <div className="text-xs font-semibold text-slate-700 mb-1.5 tabular-nums">
                        {formatMetric(g.value)}
                      </div>
                      <div
                        className="w-full max-w-[96px] rounded-t-lg transition-all duration-300"
                        style={{ height: `${pct}%`, backgroundColor: stacked ? g.color : '#00A09D' }}
                        title={`${g.label}: ${formatMetric(g.value)}`}
                      />
                      <div className="text-xs text-slate-600 mt-2 truncate max-w-[110px]">{g.label}</div>
                    </div>
                  );
                })}
              </div>
            )}

            {chartType === 'line' && (
              <div className="h-72 w-full">
                <svg viewBox="0 0 600 240" className="w-full h-full">
                  <line x1="40" y1="200" x2="570" y2="200" stroke="#e2e8f0" strokeWidth="1" />
                  <polyline
                    fill="none"
                    stroke="#00A09D"
                    strokeWidth="3"
                    points={groupedSeries
                      .map((g, i) => {
                        const x =
                          groupedSeries.length === 1
                            ? 300
                            : 70 + (i / (groupedSeries.length - 1)) * 460;
                        const y = 190 - (g.value / maxVal) * 150;
                        return `${x},${y}`;
                      })
                      .join(' ')}
                  />
                  {groupedSeries.map((g, i) => {
                    const x =
                      groupedSeries.length === 1
                        ? 300
                        : 70 + (i / (groupedSeries.length - 1)) * 460;
                    const y = 190 - (g.value / maxVal) * 150;
                    return (
                      <g key={g.label}>
                        <circle cx={x} cy={y} r="5" fill={g.color} />
                        <text x={x} y={y - 10} textAnchor="middle" fontSize="11" fill="#334155">
                          {formatMetric(g.value)}
                        </text>
                        <text x={x} y={222} textAnchor="middle" fontSize="11" fill="#64748b">
                          {g.label.slice(0, 14)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}

            {chartType === 'pie' && (
              <div className="flex flex-col md:flex-row items-center justify-center gap-8 py-4">
                <svg viewBox="0 0 220 220" className="w-56 h-56">
                  {(() => {
                    let startAngle = -Math.PI / 2;
                    return groupedSeries.map((g) => {
                      const ratio = totalSum > 0 ? g.value / totalSum : 0;
                      const angle = ratio * Math.PI * 2;
                      const endAngle = startAngle + angle;
                      const large = angle > Math.PI ? 1 : 0;
                      const x1 = 110 + 90 * Math.cos(startAngle);
                      const y1 = 110 + 90 * Math.sin(startAngle);
                      const x2 = 110 + 90 * Math.cos(endAngle);
                      const y2 = 110 + 90 * Math.sin(endAngle);
                      const d =
                        groupedSeries.length === 1
                          ? 'M 110 20 A 90 90 0 1 1 109.99 20 Z'
                          : `M 110 110 L ${x1} ${y1} A 90 90 0 ${large} 1 ${x2} ${y2} Z`;
                      startAngle = endAngle;
                      return <path key={g.label} d={d} fill={g.color} stroke="#fff" strokeWidth="2" />;
                    });
                  })()}
                </svg>
                <div className="space-y-2 min-w-[200px]">
                  {groupedSeries.map((g) => {
                    const pct = totalSum > 0 ? ((g.value / totalSum) * 100).toFixed(1) : '0';
                    return (
                      <div key={g.label} className="flex items-center justify-between gap-4 text-xs">
                        <span className="flex items-center gap-2 text-slate-700">
                          <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: g.color }} />
                          {g.label}
                        </span>
                        <span className="font-semibold text-slate-800 tabular-nums">
                          {formatMetric(g.value)} ({pct}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
