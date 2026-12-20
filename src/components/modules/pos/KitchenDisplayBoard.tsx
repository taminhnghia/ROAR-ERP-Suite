import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BellOff,
  Check,
  ChefHat,
  Clock,
  Flame,
  Layers,
  Maximize2,
  Minimize2,
  Moon,
  RotateCcw,
  Search,
  Sparkles,
  Sun,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../../firebase';
import { PosConfigItem, PosOrder, PosPrepStatus } from '../../../types/erp';
import { POS_PREP_STATUS_META } from './posDefaults';

interface KitchenDisplayBoardProps {
  orders: PosOrder[];
  prepDisplays: PosConfigItem[];
  prepStages?: PosConfigItem[];
  initialDisplayId?: string;
  canEdit: boolean;
  fullscreenOverlay?: boolean;
  onClose?: () => void;
  onOpenPos?: () => void;
  onNotify?: (msg: string) => void;
}

const STAGE_ORDER: PosPrepStatus[] = ['waiting', 'preparing', 'ready', 'served'];

const PREV_STAGE_MAP: Partial<Record<PosPrepStatus, PosPrepStatus>> = {
  preparing: 'waiting',
  ready: 'preparing',
  served: 'ready',
};

function parseOrderTimestamp(raw: string): number | null {
  if (!raw) return null;
  const iso = raw.includes('T') ? raw : raw.replace(' ', 'T');
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? null : parsed;
}

function getElapsedMinutes(order: PosOrder, nowMs: number): number {
  const ts = parseOrderTimestamp(order.orderDate);
  if (ts !== null) {
    const diff = Math.floor((nowMs - ts) / 60000);
    if (diff >= 0 && diff < 24 * 60) {
      return Math.max(diff, order.prepTimeMinutes || 0);
    }
  }
  return order.prepTimeMinutes || 0;
}

function playKitchenChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // ignore browser autoplay restriction
  }
}

export const KitchenDisplayBoard: React.FC<KitchenDisplayBoardProps> = ({
  orders,
  prepDisplays,
  prepStages = [],
  initialDisplayId = 'all',
  canEdit,
  fullscreenOverlay = false,
  onClose,
  onOpenPos,
  onNotify,
}) => {
  const [selectedDisplayId, setSelectedDisplayId] = useState<string>(initialDisplayId);
  const [stageFilter, setStageFilter] = useState<'active' | 'all' | PosPrepStatus>('active');
  const [presetFilter, setPresetFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [darkMode, setDarkMode] = useState<boolean>(fullscreenOverlay);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [showDishSummary, setShowDishSummary] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const containerRef = useRef<HTMLDivElement | null>(null);
  const prevWaitingCountRef = useRef<number | null>(null);

  useEffect(() => {
    setSelectedDisplayId(initialDisplayId);
  }, [initialDisplayId]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const selectedDisplay = useMemo(
    () => prepDisplays.find((d) => d.id === selectedDisplayId) || null,
    [prepDisplays, selectedDisplayId]
  );

  // Categories matched by selected prep display (comma-separated in secondaryValue)
  const displayCategories = useMemo(() => {
    if (!selectedDisplay || !selectedDisplay.secondaryValue.trim()) return [];
    const lower = selectedDisplay.secondaryValue.trim().toLowerCase();
    if (lower === 'tất cả' || lower === 'all') return [];
    return lower
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }, [selectedDisplay]);

  // Filter non-cancelled orders matching station & category
  const stationOrders = useMemo(() => {
    return orders
      .filter((o) => o.status !== 'cancelled')
      .map((o) => {
        if (displayCategories.length === 0) return o;
        const matchedItems = o.items.filter((it) =>
          displayCategories.some((cat) => (it.category || '').toLowerCase().includes(cat) || it.productName.toLowerCase().includes(cat))
        );
        return matchedItems.length > 0 ? { ...o, items: matchedItems } : null;
      })
      .filter((o): o is PosOrder => o !== null)
      .filter((o) => {
        if (!selectedDisplay || !selectedDisplay.linkedPos || selectedDisplay.linkedPos === 'Tất cả POS') {
          return true;
        }
        return (o.registerName || '').toLowerCase().includes(selectedDisplay.linkedPos.toLowerCase());
      })
      .sort((a, b) => a.orderDate.localeCompare(b.orderDate));
  }, [orders, selectedDisplay, displayCategories]);

  // Audio chime when new waiting ticket arrives
  const waitingCount = useMemo(
    () => stationOrders.filter((o) => o.prepStatus === 'waiting').length,
    [stationOrders]
  );

  useEffect(() => {
    if (prevWaitingCountRef.current !== null && waitingCount > prevWaitingCountRef.current && soundEnabled) {
      playKitchenChime();
    }
    prevWaitingCountRef.current = waitingCount;
  }, [waitingCount, soundEnabled]);

  const stageCounts = useMemo(() => {
    const counts: Record<PosPrepStatus, number> = {
      waiting: 0,
      preparing: 0,
      ready: 0,
      served: 0,
    };
    stationOrders.forEach((o) => {
      counts[o.prepStatus] = (counts[o.prepStatus] || 0) + 1;
    });
    return counts;
  }, [stationOrders]);

  const presetOptions = useMemo(() => {
    const set = new Set<string>();
    stationOrders.forEach((o) => {
      if (o.presetLabel) set.add(o.presetLabel);
    });
    return Array.from(set);
  }, [stationOrders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stationOrders.filter((o) => {
      if (stageFilter === 'active' && o.prepStatus === 'served') return false;
      if (stageFilter !== 'active' && stageFilter !== 'all' && o.prepStatus !== stageFilter) return false;
      if (presetFilter !== 'all' && o.presetLabel !== presetFilter) return false;
      if (!q) return true;
      const hay = `${o.orderNumber} ${o.tableName} ${o.customerName} ${o.notes} ${o.registerName} ${o.items
        .map((i) => `${i.productName} ${i.note}`)
        .join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [stationOrders, stageFilter, presetFilter, search]);

  // Aggregated pending dishes across waiting + preparing orders
  const dishSummary = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; waiting: number; preparing: number }>();
    stationOrders
      .filter((o) => o.prepStatus === 'waiting' || o.prepStatus === 'preparing')
      .forEach((o) => {
        o.items.forEach((it) => {
          const key = it.productName;
          const prev = map.get(key) || { name: key, qty: 0, waiting: 0, preparing: 0 };
          prev.qty += it.qty;
          if (o.prepStatus === 'waiting') prev.waiting += it.qty;
          if (o.prepStatus === 'preparing') prev.preparing += it.qty;
          map.set(key, prev);
        });
      });
    return Array.from(map.values()).sort((a, b) => b.qty - a.qty);
  }, [stationOrders]);

  // Stage label resolver respecting POS Preparation Stages config if customized
  const stageMeta = useMemo(() => {
    const targetMinutes = { waiting: 5, preparing: 10, ready: 3, served: 0 };
    const baseLabels = { ...POS_PREP_STATUS_META };
    if (prepStages.length > 0) {
      STAGE_ORDER.slice(0, 3).forEach((key, idx) => {
        const cfg = prepStages[idx];
        if (cfg && cfg.numericValue > 0) {
          targetMinutes[key] = cfg.numericValue;
        }
      });
    }
    return { labels: baseLabels, targets: targetMinutes };
  }, [prepStages]);

  const handleTransition = async (order: PosOrder, nextStatus: PosPrepStatus) => {
    if (!canEdit) return;
    setBusyId(order.id);
    try {
      const elapsed = getElapsedMinutes(order, Date.now());
      const nextPrepTime =
        nextStatus === 'waiting'
          ? order.prepTimeMinutes || 0
          : Math.max(order.prepTimeMinutes || 0, elapsed || (nextStatus === 'ready' ? 5 : 2));
      await updateDoc(doc(db, 'posOrders', order.id), {
        prepStatus: nextStatus,
        prepTimeMinutes: nextPrepTime,
        updatedAt: serverTimestamp(),
      });
      onNotify?.(`Đã chuyển ${order.orderNumber} → ${stageMeta.labels[nextStatus].label}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `posOrders/${order.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const toggleItemChecked = (orderId: string, itemIdx: number) => {
    const key = `${orderId}:${itemIdx}`;
    setCheckedItems((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleBrowserFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // ignore unsupported fullscreen
    }
  };

  const surfaceCls = darkMode ? 'bg-slate-950 text-slate-100' : 'bg-[#F6F6F9] text-slate-900';
  const barCls = darkMode
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-800';
  const cardCls = darkMode
    ? 'bg-slate-900 border-slate-700/80 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';

  return (
    <div
      ref={containerRef}
      className={`${fullscreenOverlay ? 'fixed inset-0 z-50' : 'flex-1 min-h-0'} flex flex-col ${surfaceCls}`}
    >
      {/* Top KDS Toolbar */}
      <div className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-3 ${barCls}`}>
        <div className="flex items-center gap-3 flex-wrap">
          {onClose && (
            <button
              onClick={onClose}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 ${
                darkMode
                  ? 'border-slate-700 text-slate-200 hover:bg-slate-800'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <ArrowLeft size={14} />
              Đóng
            </button>
          )}
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#714B67] text-white flex items-center justify-center">
              <ChefHat size={17} />
            </div>
            <div>
              <div className="text-sm font-bold leading-tight">
                {selectedDisplay ? selectedDisplay.name : 'Màn hình Nhà Bếp (KDS)'}
              </div>
              <div className={`text-[11px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                {selectedDisplay?.secondaryValue
                  ? `Danh mục: ${selectedDisplay.secondaryValue}`
                  : 'Đồng bộ đơn thời gian thực từ POS'}
              </div>
            </div>
          </div>

          {prepDisplays.length > 0 && (
            <select
              value={selectedDisplayId}
              onChange={(e) => setSelectedDisplayId(e.target.value)}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium outline-none ${
                darkMode
                  ? 'bg-slate-800 border-slate-700 text-slate-100'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              <option value="all">Tất cả màn hình bếp</option>
              {prepDisplays.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search
              size={14}
              className={`absolute left-2.5 top-1/2 -translate-y-1/2 ${darkMode ? 'text-slate-400' : 'text-slate-400'}`}
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm bàn, đơn, món..."
              className={`pl-8 pr-7 py-1.5 rounded-lg border text-xs w-44 outline-none ${
                darkMode
                  ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder:text-slate-500'
                  : 'bg-white border-slate-200 text-slate-800 placeholder:text-slate-400'
              }`}
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X size={12} />
              </button>
            )}
          </div>

          <button
            onClick={() => setShowDishSummary((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 ${
              showDishSummary
                ? 'bg-[#00A09D] text-white border-[#00A09D]'
                : darkMode
                ? 'border-slate-700 text-slate-200 hover:bg-slate-800'
                : 'border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Layers size={14} />
            Tổng hợp món ({dishSummary.reduce((s, d) => s + d.qty, 0)})
          </button>

          <button
            onClick={() => setSoundEnabled((v) => !v)}
            title={soundEnabled ? 'Tắt âm báo đơn mới' : 'Bật âm báo đơn mới'}
            className={`p-1.5 rounded-lg border ${
              darkMode
                ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                : 'border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {soundEnabled ? <Bell size={15} /> : <BellOff size={15} />}
          </button>

          <button
            onClick={() => setDarkMode((v) => !v)}
            title={darkMode ? 'Chế độ sáng' : 'Chế độ tối (nhà bếp)'}
            className={`p-1.5 rounded-lg border ${
              darkMode
                ? 'border-slate-700 text-amber-300 hover:bg-slate-800'
                : 'border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {darkMode ? <Sun size={15} /> : <Moon size={15} />}
          </button>

          <button
            onClick={toggleBrowserFullscreen}
            title="Toàn màn hình"
            className={`p-1.5 rounded-lg border ${
              darkMode
                ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                : 'border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>

          {onOpenPos && (
            <button
              onClick={onOpenPos}
              className="px-3 py-1.5 rounded-lg bg-[#714B67] text-white text-xs font-medium hover:opacity-95"
            >
              Mở POS
            </button>
          )}
        </div>
      </div>

      {/* Stage Filter Strip */}
      <div
        className={`px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 ${
          darkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white/90 border-slate-200'
        }`}
      >
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => setStageFilter('active')}
            className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
              stageFilter === 'active'
                ? 'bg-[#714B67] text-white'
                : darkMode
                ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Đang mở ({stageCounts.waiting + stageCounts.preparing + stageCounts.ready})
          </button>
          {STAGE_ORDER.map((st) => {
            const meta = stageMeta.labels[st];
            const active = stageFilter === st;
            return (
              <button
                key={st}
                onClick={() => setStageFilter(st)}
                className={`px-3 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 transition border ${
                  active
                    ? 'text-white border-transparent'
                    : darkMode
                    ? 'bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
                style={active ? { backgroundColor: meta.color } : undefined}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: active ? '#ffffff' : meta.color }}
                />
                {meta.label}
                <span className="font-bold tabular-nums">{stageCounts[st]}</span>
              </button>
            );
          })}
          <button
            onClick={() => setStageFilter('all')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium ${
              stageFilter === 'all'
                ? 'bg-slate-700 text-white'
                : darkMode
                ? 'text-slate-400 hover:text-slate-200'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Tất cả ({stationOrders.length})
          </button>
        </div>

        {presetOptions.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              onClick={() => setPresetFilter('all')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium ${
                presetFilter === 'all'
                  ? 'bg-[#00A09D] text-white'
                  : darkMode
                  ? 'bg-slate-800 text-slate-300'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              Mọi hình thức
            </button>
            {presetOptions.map((preset) => (
              <button
                key={preset}
                onClick={() => setPresetFilter(preset)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium ${
                  presetFilter === preset
                    ? 'bg-[#00A09D] text-white'
                    : darkMode
                    ? 'bg-slate-800 text-slate-300'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Dish Aggregation Sidebar */}
        {showDishSummary && (
          <div
            className={`w-64 shrink-0 border-r overflow-y-auto p-3 space-y-2 ${
              darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-200/20">
              <div className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                <Flame size={14} className="text-amber-500" />
                Cần chế biến ngay
              </div>
              <button
                onClick={() => setShowDishSummary(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={14} />
              </button>
            </div>
            {dishSummary.length === 0 ? (
              <div className={`text-xs py-6 text-center ${darkMode ? 'text-slate-500' : 'text-slate-400'}`}>
                Không có món đang chờ
              </div>
            ) : (
              dishSummary.map((dish) => (
                <div
                  key={dish.name}
                  className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${
                    darkMode ? 'bg-slate-800/70 border-slate-700' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{dish.name}</div>
                    <div className={`text-[10px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                      Chờ: {dish.waiting} · Đang làm: {dish.preparing}
                    </div>
                  </div>
                  <div className="w-8 h-8 rounded-lg bg-[#714B67] text-white font-bold text-sm flex items-center justify-center shrink-0 tabular-nums">
                    {dish.qty}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Tickets Grid */}
        <div className="flex-1 overflow-auto p-4">
          {filteredOrders.length === 0 ? (
            <div
              className={`h-full min-h-[340px] rounded-2xl border border-dashed flex flex-col items-center justify-center text-center p-8 ${
                darkMode ? 'border-slate-700 bg-slate-900/40' : 'border-slate-300 bg-white'
              }`}
            >
              <div
                className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-3 ${
                  darkMode ? 'bg-slate-800 text-slate-400' : 'bg-[#714B67]/10 text-[#714B67]'
                }`}
              >
                <UtensilsCrossed size={28} />
              </div>
              <div className="text-base font-bold">Chưa có đơn hàng nào cần chế biến</div>
              <p className={`text-xs mt-1 max-w-md ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                Mỗi khi thu ngân nhấn &ldquo;Gửi bếp&rdquo; hoặc thanh toán đơn tại POS, phiếu món sẽ tự động hiển thị tại đây theo thời gian thực.
              </p>
              {onOpenPos && (
                <button
                  onClick={onOpenPos}
                  className="mt-4 px-4 py-2 rounded-lg bg-[#714B67] text-white text-xs font-semibold hover:opacity-95 flex items-center gap-1.5"
                >
                  <Sparkles size={14} />
                  Chuyển đến POS để tạo đơn
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 items-start">
              {filteredOrders.map((order) => {
                const meta = stageMeta.labels[order.prepStatus];
                const prevStage = PREV_STAGE_MAP[order.prepStatus];
                const elapsed = getElapsedMinutes(order, nowMs);
                const target = stageMeta.targets[order.prepStatus] || 10;
                const isLate = order.prepStatus !== 'served' && elapsed >= target && elapsed > 0;
                const isWarn =
                  order.prepStatus !== 'served' && !isLate && elapsed >= Math.max(3, Math.floor(target * 0.6));
                const checkedCount = order.items.filter((_, idx) => checkedItems[`${order.id}:${idx}`]).length;
                const timeBadgeCls =
                  order.prepStatus === 'served'
                    ? darkMode
                      ? 'bg-slate-800 text-slate-400'
                      : 'bg-slate-100 text-slate-500'
                    : isLate
                    ? 'bg-rose-500 text-white'
                    : isWarn
                    ? 'bg-amber-500 text-white'
                    : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300';

                return (
                  <div
                    key={order.id}
                    className={`rounded-xl border shadow-sm overflow-hidden flex flex-col transition ${cardCls} ${
                      isLate ? 'ring-2 ring-rose-500/60' : ''
                    }`}
                  >
                    {/* Card Header */}
                    <div
                      className="px-3.5 py-2.5 flex items-start justify-between gap-2 text-white"
                      style={{ backgroundColor: meta.color }}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold tracking-tight">{order.orderNumber}</span>
                          {order.tableName && (
                            <span className="px-1.5 py-0.5 rounded bg-white/20 text-[11px] font-semibold">
                              {order.tableName}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-white/90 truncate mt-0.5">
                          {order.presetLabel || 'Tại quầy'} · {order.registerName || 'POS'}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold flex items-center gap-1 shrink-0 tabular-nums ${
                          order.prepStatus !== 'served' && (isLate || isWarn)
                            ? timeBadgeCls
                            : 'bg-black/20 text-white'
                        }`}
                      >
                        <Clock size={11} />
                        {elapsed}′
                      </span>
                    </div>

                    {/* Meta Strip */}
                    <div
                      className={`px-3.5 py-1.5 border-b text-[11px] flex items-center justify-between gap-2 ${
                        darkMode
                          ? 'bg-slate-800/50 border-slate-800 text-slate-300'
                          : 'bg-slate-50 border-slate-100 text-slate-600'
                      }`}
                    >
                      <span className="truncate font-medium">{order.customerName || 'Khách lẻ'}</span>
                      <span className="shrink-0 tabular-nums">
                        {checkedCount}/{order.items.length} món
                      </span>
                    </div>

                    {/* Dish Lines */}
                    <div className="p-3 space-y-1.5 flex-1">
                      {order.items.map((item, idx) => {
                        const checked = !!checkedItems[`${order.id}:${idx}`];
                        return (
                          <button
                            type="button"
                            key={`${order.id}-item-${idx}`}
                            onClick={() => toggleItemChecked(order.id, idx)}
                            className={`w-full text-left px-2.5 py-2 rounded-lg border transition flex items-start gap-2.5 ${
                              checked
                                ? darkMode
                                  ? 'bg-slate-800/40 border-slate-800 opacity-50 line-through'
                                  : 'bg-slate-50 border-slate-100 opacity-55 line-through'
                                : darkMode
                                ? 'bg-slate-800/80 border-slate-700 hover:border-[#00A09D]'
                                : 'bg-white border-slate-200 hover:border-[#00A09D]'
                            }`}
                          >
                            <span
                              className={`mt-0.5 w-6 h-6 rounded-md font-bold text-xs flex items-center justify-center shrink-0 tabular-nums ${
                                checked
                                  ? 'bg-emerald-500 text-white'
                                  : darkMode
                                  ? 'bg-slate-700 text-slate-100'
                                  : 'bg-[#714B67]/10 text-[#714B67]'
                              }`}
                            >
                              {checked ? <Check size={13} /> : item.qty}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold leading-snug">{item.productName}</div>
                              {(item.note || item.course) && (
                                <div className="flex flex-wrap gap-1 mt-1">
                                  {item.course && (
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                        darkMode ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-600'
                                      }`}
                                    >
                                      {item.course}
                                    </span>
                                  )}
                                  {item.note && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800">
                                      {item.note}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </button>
                        );
                      })}

                      {order.notes && (
                        <div className="mt-2 px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-[11px] font-medium text-amber-600 dark:text-amber-300">
                          Ghi chú: {order.notes}
                        </div>
                      )}
                    </div>

                    {/* Footer Action Buttons */}
                    <div
                      className={`px-3 py-2.5 border-t flex items-center gap-2 ${
                        darkMode ? 'bg-slate-900 border-slate-800' : 'bg-slate-50/70 border-slate-100'
                      }`}
                    >
                      {prevStage && canEdit && (
                        <button
                          disabled={busyId === order.id}
                          onClick={() => handleTransition(order, prevStage)}
                          title={`Lùi về: ${stageMeta.labels[prevStage].label}`}
                          className={`p-2 rounded-lg border transition disabled:opacity-50 ${
                            darkMode
                              ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                              : 'border-slate-300 text-slate-600 hover:bg-white'
                          }`}
                        >
                          <RotateCcw size={14} />
                        </button>
                      )}

                      {meta.next && canEdit ? (
                        <button
                          disabled={busyId === order.id}
                          onClick={() => handleTransition(order, meta.next!)}
                          className="flex-1 py-2 px-3 rounded-lg bg-[#00A09D] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 flex items-center justify-center gap-1.5"
                        >
                          {order.prepStatus === 'waiting'
                            ? 'Bắt đầu chế biến'
                            : order.prepStatus === 'preparing'
                            ? 'Báo sẵn sàng'
                            : 'Hoàn tất & giao món'}
                          <ArrowRight size={13} />
                        </button>
                      ) : (
                        <div
                          className={`flex-1 py-1.5 text-center text-xs font-semibold rounded-lg ${
                            darkMode ? 'bg-slate-800 text-slate-400' : 'bg-slate-200/70 text-slate-600'
                          }`}
                        >
                          {order.prepStatus === 'served' ? 'Đã phục vụ xong' : 'Chỉ xem'}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
