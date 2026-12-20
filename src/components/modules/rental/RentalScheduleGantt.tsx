import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Search,
  X,
} from 'lucide-react';
import { Product, RentalOrder } from '../../../types/erp';
import { formatVND, todayISO } from '../../../utils/format';
import {
  addDaysISO,
  formatDateDMY,
  isRentalLate,
  RENTAL_STATUS_META,
} from './rentalDefaults';

interface RentalScheduleGanttProps {
  orders: RentalOrder[];
  products: Product[];
  canCreate: boolean;
  onOpenOrder: (order: RentalOrder) => void;
  onCreateAt: (productName: string, productId: string, date: string) => void;
}

export const RentalScheduleGantt: React.FC<RentalScheduleGanttProps> = ({
  orders,
  products,
  canCreate,
  onOpenOrder,
  onCreateAt,
}) => {
  const today = todayISO();
  const [search, setSearch] = useState('');
  const [productGroupChip, setProductGroupChip] = useState(true);
  const [windowDays, setWindowDays] = useState<14 | 21 | 30>(21);
  const [startIso, setStartIso] = useState(() => addDaysISO(today, -6));
  const [expanded, setExpanded] = useState(false);

  const days = useMemo(
    () => Array.from({ length: windowDays }, (_, idx) => addDaysISO(startIso, idx)),
    [startIso, windowDays]
  );

  const endIso = days[days.length - 1] || startIso;

  // Group months for top header span
  const monthSpans = useMemo(() => {
    const spans: Array<{ key: string; label: string; count: number }> = [];
    days.forEach((d) => {
      const mk = d.slice(0, 7);
      const [y, m] = mk.split('-');
      const label = `tháng ${Number(m)} ${y}`;
      if (spans.length && spans[spans.length - 1].key === mk) {
        spans[spans.length - 1].count += 1;
      } else {
        spans.push({ key: mk, label, count: 1 });
      }
    });
    return spans;
  }, [days]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const map = new Map<string, { productId: string; productName: string; bookings: RentalOrder[] }>();

    // Always include Open Bookings row matching Screenshot 3
    map.set('__open__', { productId: '', productName: 'Open Bookings', bookings: [] });

    products
      .filter(
        (p) =>
          p.category.toLowerCase().includes('cho thuê') ||
          p.name.toLowerCase().includes('thuê') ||
          p.name.toLowerCase().includes('máy')
      )
      .forEach((p) => {
        if (!map.has(p.name)) {
          map.set(p.name, { productId: p.id, productName: p.name, bookings: [] });
        }
      });

    orders
      .filter((o) => o.status !== 'cancelled')
      .forEach((o) => {
        const key = o.productName?.trim() || '__open__';
        if (!map.has(key)) {
          map.set(key, { productId: o.productId || '', productName: key, bookings: [] });
        }
        map.get(key)!.bookings.push(o);
      });

    return Array.from(map.values()).filter((r) =>
      !q || r.productName.toLowerCase().includes(q)
    );
  }, [orders, products, search]);

  return (
    <div className={`${expanded ? 'fixed inset-0 z-40 bg-[#f4f3f7] overflow-auto' : 'max-w-7xl mx-auto'} p-4 sm:p-6 space-y-4`}>
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {canCreate && (
            <button
              type="button"
              onClick={() => onCreateAt('', '', today)}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
            >
              Mới
            </button>
          )}
          <h1 className="text-lg font-bold text-slate-900">Hoạt động cho thuê đã lên lịch</h1>
        </div>

        <div className="flex-1 max-w-md flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-lg">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          {productGroupChip && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-teal-50 text-teal-800 text-[11px] font-medium whitespace-nowrap">
              Sản phẩm
              <button
                type="button"
                onClick={() => setProductGroupChip(false)}
                className="cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm kiếm..."
            className="flex-1 min-w-[80px] text-xs outline-none bg-transparent"
          />
        </div>
      </div>

      {/* Date Navigation Row */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg overflow-hidden">
          <button
            type="button"
            onClick={() => setStartIso(addDaysISO(startIso, -7))}
            className="p-2 text-slate-600 hover:bg-slate-50 cursor-pointer"
            title="Lùi 7 ngày"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setStartIso(addDaysISO(startIso, 7))}
            className="p-2 text-slate-600 hover:bg-slate-50 border-l border-slate-200 cursor-pointer"
            title="Tiến 7 ngày"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <select
          value={windowDays}
          onChange={(e) => setWindowDays(Number(e.target.value) as 14 | 21 | 30)}
          className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-800 cursor-pointer"
        >
          <option value={14}>{`${formatDateDMY(startIso)} → ${formatDateDMY(endIso)} (2 tuần)`}</option>
          <option value={21}>{`${formatDateDMY(startIso)} → ${formatDateDMY(endIso)} (3 tuần)`}</option>
          <option value={30}>{`${formatDateDMY(startIso)} → ${formatDateDMY(endIso)} (30 ngày)`}</option>
        </select>

        <button
          type="button"
          onClick={() => setStartIso(addDaysISO(today, -6))}
          className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-50 rounded-lg text-slate-700 cursor-pointer"
        >
          Hôm nay
        </button>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          title="Toàn màn hình"
          className="p-1.5 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg text-slate-600 cursor-pointer"
        >
          {expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Gantt Grid */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <div className="min-w-[920px]">
          {/* Month Header */}
          <div className="grid border-b border-slate-200 bg-slate-50/70" style={{ gridTemplateColumns: `200px repeat(${windowDays}, minmax(34px, 1fr))` }}>
            <div className="px-4 py-2 text-xs font-bold text-slate-800 border-r border-slate-200 flex items-center row-span-2">
              Lịch trình
            </div>
            {monthSpans.map((sp) => (
              <div
                key={sp.key}
                className="px-2 py-1.5 text-[11px] font-semibold text-slate-600 border-r border-slate-200/70"
                style={{ gridColumn: `span ${sp.count}` }}
              >
                {sp.label}
              </div>
            ))}
          </div>

          {/* Day Number Header */}
          <div className="grid border-b border-slate-200 bg-slate-50/40" style={{ gridTemplateColumns: `200px repeat(${windowDays}, minmax(34px, 1fr))` }}>
            <div className="border-r border-slate-200" />
            {days.map((d) => {
              const isToday = d === today;
              return (
                <div
                  key={d}
                  className={`py-1.5 text-center text-[11px] tabular-nums border-r border-slate-100 ${
                    isToday
                      ? 'font-bold text-amber-800 bg-amber-50 border-t-2 border-t-amber-400 border-x border-x-amber-300'
                      : 'text-slate-600'
                  }`}
                >
                  {d.slice(8, 10)}
                </div>
              );
            })}
          </div>

          {/* Product Rows */}
          {rows.map((row) => {
            const visibleBookings = row.bookings.filter(
              (b) => b.pickupDate <= endIso && b.returnDate >= startIso
            );
            return (
              <div
                key={row.productName}
                className="relative border-b border-slate-100 min-h-[48px] grid"
                style={{ gridTemplateColumns: `200px repeat(${windowDays}, minmax(34px, 1fr))` }}
              >
                <div className="px-4 py-3 text-xs font-medium text-slate-800 border-r border-slate-200 truncate flex items-center justify-between gap-2 bg-white">
                  <span className="truncate">{row.productName}</span>
                  {visibleBookings.length > 0 && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 tabular-nums">
                      {visibleBookings.length}
                    </span>
                  )}
                </div>

                {days.map((d) => {
                  const isToday = d === today;
                  return (
                    <button
                      key={d}
                      type="button"
                      disabled={!canCreate}
                      onClick={() =>
                        onCreateAt(
                          row.productName === 'Open Bookings' ? '' : row.productName,
                          row.productId,
                          d
                        )
                      }
                      className={`border-r border-slate-100 min-h-[48px] transition-colors ${
                        isToday ? 'bg-amber-50/50 border-x border-x-amber-200' : 'hover:bg-teal-50/40'
                      } ${canCreate ? 'cursor-pointer' : 'cursor-default'}`}
                      title={canCreate ? `Tạo đơn thuê ${row.productName} ngày ${formatDateDMY(d)}` : undefined}
                    />
                  );
                })}

                {/* Booking Bars Overlay */}
                {visibleBookings.length > 0 && (
                  <div
                    className="pointer-events-none absolute inset-y-1.5 left-[200px] right-0 flex flex-col justify-center gap-1"
                    style={{ position: 'absolute' }}
                  >
                    {visibleBookings.slice(0, 3).map((b) => {
                      const clampedStart = b.pickupDate < startIso ? startIso : b.pickupDate;
                      const clampedEnd = b.returnDate > endIso ? endIso : b.returnDate;
                      const startIdx = Math.max(0, days.indexOf(clampedStart));
                      const endIdx = Math.max(startIdx, days.indexOf(clampedEnd));
                      const leftPct = (startIdx / windowDays) * 100;
                      const widthPct = Math.max(((endIdx - startIdx + 1) / windowDays) * 100, 100 / windowDays);
                      const late = isRentalLate(b, today);
                      const barColor = late ? '#e11d48' : RENTAL_STATUS_META[b.status].barColor;
                      return (
                        <div key={b.id} className="relative h-6 w-full">
                          <button
                            type="button"
                            onClick={() => onOpenOrder(b)}
                            style={{
                              left: `${leftPct}%`,
                              width: `${widthPct}%`,
                              backgroundColor: barColor,
                            }}
                            className="pointer-events-auto absolute inset-y-0 px-2 rounded-md text-white text-[10px] font-semibold flex items-center gap-1.5 overflow-hidden whitespace-nowrap shadow-xs hover:brightness-95 cursor-pointer"
                            title={`${b.orderNumber} · ${b.customerName} (${formatVND(b.totalAmount)})`}
                          >
                            <span className="truncate">{`${b.orderNumber} · ${b.customerName}`}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 px-1">
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-2 rounded-xs bg-[#00A09D]" /> Đã đặt trước</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-2 rounded-xs bg-[#e69f5c]" /> Đang thuê</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-2 rounded-xs bg-[#10b981]" /> Đã trả</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-2 rounded-xs bg-[#e11d48]" /> Quá hạn</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-2 rounded-xs bg-[#94a3b8]" /> Báo giá nháp</span>
      </div>
    </div>
  );
};
