import React, { useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  ChefHat,
  Columns3,
  Filter,
  FolderOpen,
  List,
  MonitorPlay,
  MoreVertical,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { PosConfigItem, PosOrder, PosRegister, RoleDefinition } from '../../types/erp';
import { sanitizeId } from '../../utils/format';
import { KitchenDisplayBoard } from './pos/KitchenDisplayBoard';
import { DEFAULT_POS_CONFIG_SEEDS, filterConfigsByType } from './pos/posDefaults';

interface KitchenModuleProps {
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  uid: string;
  isAdmin: boolean;
  role: RoleDefinition;
  registers: PosRegister[];
  orders: PosOrder[];
  configs: PosConfigItem[];
  onNavigateModule: (moduleId: string, tab?: string) => void;
}

export const KitchenModule: React.FC<KitchenModuleProps> = ({
  activeTab,
  onSelectTab,
  uid,
  isAdmin,
  role,
  registers,
  orders,
  configs,
  onNavigateModule,
}) => {
  const canCreate = isAdmin || role.salesCreate;
  const canEdit = isAdmin || role.salesEdit;
  const canDelete = isAdmin || role.salesDelete;

  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [restaurantFilterOnly, setRestaurantFilterOnly] = useState(true);
  const [activeKdsDisplayId, setActiveKdsDisplayId] = useState<string | null>(null);
  const [showDisplayModal, setShowDisplayModal] = useState(false);
  const [editingDisplay, setEditingDisplay] = useState<PosConfigItem | null>(null);
  const [displayForm, setDisplayForm] = useState({
    name: '',
    categories: 'Tất cả',
    linkedPos: 'Tất cả POS',
    notes: '',
    isRestaurantBar: true,
    color: '#714B67',
  });
  const [showStageModal, setShowStageModal] = useState(false);
  const [stageForm, setStageForm] = useState({
    name: '',
    numericValue: 5,
    tertiaryValue: 'Màn hình bếp chính',
    color: '#f59e0b',
    notes: '',
  });
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 3000);
  };

  const prepDisplays = useMemo(() => filterConfigsByType(configs, 'prep_display'), [configs]);
  const prepStages = useMemo(() => filterConfigsByType(configs, 'prep_stage'), [configs]);

  const restaurantRegisters = useMemo(
    () =>
      registers.filter(
        (r) => r.shopType === 'restaurant' || r.shopType === 'bar' || r.shopType === 'bakery' || r.hasKitchenDisplay
      ),
    [registers]
  );

  // Unified display cards: configured prep_display + F&B POS registers with KDS enabled
  const visibleDisplays = useMemo(() => {
    const q = search.trim().toLowerCase();
    return prepDisplays.filter((d) => {
      if (restaurantFilterOnly && !d.flagValue) return false;
      if (!q) return true;
      return `${d.name} ${d.secondaryValue} ${d.linkedPos} ${d.notes}`.toLowerCase().includes(q);
    });
  }, [prepDisplays, restaurantFilterOnly, search]);

  const visibleRegisters = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = restaurantFilterOnly ? restaurantRegisters : registers;
    if (!q) return list;
    return list.filter((r) => `${r.name} ${r.shopType} ${r.description}`.toLowerCase().includes(q));
  }, [registers, restaurantRegisters, restaurantFilterOnly, search]);

  const getOrderCountsForDisplay = (display: PosConfigItem | null, registerName?: string) => {
    const cats =
      display && display.secondaryValue.trim() && !['tất cả', 'all'].includes(display.secondaryValue.trim().toLowerCase())
        ? display.secondaryValue
            .toLowerCase()
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
    const matched = orders.filter((o) => {
      if (o.status === 'cancelled') return false;
      if (registerName && o.registerName !== registerName) return false;
      if (display?.linkedPos && display.linkedPos !== 'Tất cả POS' && o.registerName !== display.linkedPos) {
        return false;
      }
      if (cats.length > 0) {
        return o.items.some((it) =>
          cats.some((c) => (it.category || '').toLowerCase().includes(c) || it.productName.toLowerCase().includes(c))
        );
      }
      return true;
    });
    return {
      waiting: matched.filter((o) => o.prepStatus === 'waiting').length,
      preparing: matched.filter((o) => o.prepStatus === 'preparing').length,
      ready: matched.filter((o) => o.prepStatus === 'ready').length,
    };
  };

  const openNewDisplay = () => {
    setEditingDisplay(null);
    setDisplayForm({
      name: '',
      categories: 'Đồ uống, Bánh ngọt',
      linkedPos: registers[0]?.name || 'Tất cả POS',
      notes: '',
      isRestaurantBar: true,
      color: '#714B67',
    });
    setShowDisplayModal(true);
  };

  const openEditDisplay = (item: PosConfigItem) => {
    setEditingDisplay(item);
    setDisplayForm({
      name: item.name,
      categories: item.secondaryValue || 'Tất cả',
      linkedPos: item.linkedPos || 'Tất cả POS',
      notes: item.notes || '',
      isRestaurantBar: item.flagValue,
      color: item.color || '#714B67',
    });
    setShowDisplayModal(true);
  };

  const handleSaveDisplay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayForm.name.trim()) return;
    setBusy(true);
    try {
      const payload = {
        configType: 'prep_display' as const,
        name: displayForm.name.trim().slice(0, 120),
        secondaryValue: (displayForm.categories.trim() || 'Tất cả').slice(0, 160),
        tertiaryValue: displayForm.isRestaurantBar ? 'Nhà hàng/Quầy bar' : 'Bán lẻ',
        color: displayForm.color.slice(0, 24),
        numericValue: 0,
        flagValue: displayForm.isRestaurantBar,
        linkedPos: (displayForm.linkedPos || 'Tất cả POS').slice(0, 120),
        notes: displayForm.notes.trim().slice(0, 300),
        scope: 'company' as const,
      };
      if (editingDisplay) {
        await updateDoc(doc(db, 'posConfigs', editingDisplay.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        showToast(`Đã cập nhật màn hình "${payload.name}".`);
      } else {
        await setDoc(doc(db, 'posConfigs', sanitizeId('posc')), {
          ...payload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast(`Đã tạo màn hình bếp "${payload.name}".`);
      }
      setShowDisplayModal(false);
    } catch (err) {
      handleFirestoreError(err, editingDisplay ? OperationType.UPDATE : OperationType.CREATE, 'posConfigs');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteDisplay = async (item: PosConfigItem) => {
    try {
      await deleteDoc(doc(db, 'posConfigs', item.id));
      showToast(`Đã xóa màn hình "${item.name}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `posConfigs/${item.id}`);
    }
  };

  const handleSeedDefaultStages = async () => {
    const seeds = DEFAULT_POS_CONFIG_SEEDS.prep_stage;
    if (!seeds) return;
    setBusy(true);
    try {
      for (const s of seeds) {
        await setDoc(doc(db, 'posConfigs', sanitizeId('posc')), {
          ...s,
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      showToast(`Đã nạp ${seeds.length} giai đoạn chuẩn bị mặc định.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'posConfigs');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stageForm.name.trim()) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'posConfigs', sanitizeId('posc')), {
        configType: 'prep_stage',
        name: stageForm.name.trim().slice(0, 120),
        secondaryValue: `${Math.max(1, Number(stageForm.numericValue) || 5)} phút`,
        tertiaryValue: (stageForm.tertiaryValue || 'Màn hình bếp chính').slice(0, 160),
        color: stageForm.color.slice(0, 24),
        numericValue: Math.max(1, Number(stageForm.numericValue) || 5),
        flagValue: true,
        linkedPos: 'Tất cả POS',
        notes: stageForm.notes.trim().slice(0, 300),
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowStageModal(false);
      setStageForm({ name: '', numericValue: 5, tertiaryValue: 'Màn hình bếp chính', color: '#f59e0b', notes: '' });
      showToast('Đã thêm giai đoạn chuẩn bị mới.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'posConfigs');
    } finally {
      setBusy(false);
    }
  };

  const isBoardTab = activeTab === 'board' || activeTab === 'workspace';

  return (
    <div className="flex flex-col h-[calc(100vh-48px)] bg-[#F6F6F9]">
      {feedback && (
        <div className="fixed bottom-5 right-5 z-[60] bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg">
          {feedback}
        </div>
      )}

      {/* ==================== TAB 1: LIVE KDS BOARD ==================== */}
      {isBoardTab && (
        <KitchenDisplayBoard
          orders={orders}
          prepDisplays={prepDisplays}
          prepStages={prepStages}
          canEdit={canEdit}
          onOpenPos={() => onNavigateModule('pos', 'overview')}
          onNotify={showToast}
        />
      )}

      {/* ==================== TAB 2: HIỂN THỊ CHUẨN BỊ (action-614) ==================== */}
      {activeTab === 'displays' && (
        <>
          <div className="bg-white border-b border-slate-200 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {canCreate && (
                <button
                  onClick={openNewDisplay}
                  className="px-3.5 py-1.5 rounded-md bg-[#714B67] text-white text-xs font-semibold hover:opacity-95"
                >
                  Mới
                </button>
              )}
              <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                <span>Hiển thị chuẩn bị</span>
                <MoreVertical size={15} className="text-slate-400" />
              </div>
            </div>

            <div className="flex items-center border border-slate-300 rounded-lg bg-white px-2.5 py-1.5 gap-2 flex-1 max-w-lg">
              <Search size={14} className="text-slate-400 shrink-0" />
              {restaurantFilterOnly && (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#714B67]/15 text-[#714B67] text-[11px] font-medium shrink-0">
                  <Filter size={11} />
                  Là một nhà hàng/quầy bar
                  <button
                    type="button"
                    onClick={() => setRestaurantFilterOnly(false)}
                    className="hover:text-rose-600"
                  >
                    <X size={11} />
                  </button>
                </span>
              )}
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm kiếm..."
                className="text-xs outline-none flex-1 min-w-0 bg-transparent text-slate-700"
              />
            </div>

            <div className="flex items-center gap-2">
              {!restaurantFilterOnly && (
                <button
                  onClick={() => setRestaurantFilterOnly(true)}
                  className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs text-slate-600 hover:bg-slate-50 flex items-center gap-1"
                >
                  <Filter size={12} />
                  Nhà hàng/quầy bar
                </button>
              )}
              <div className="inline-flex rounded-md border border-slate-300 overflow-hidden bg-white">
                <button
                  onClick={() => setViewMode('kanban')}
                  className={`p-1.5 ${viewMode === 'kanban' ? 'bg-slate-100 text-[#714B67]' : 'text-slate-500'}`}
                  title="Dạng thẻ"
                >
                  <Columns3 size={15} />
                </button>
                <button
                  onClick={() => setViewMode('list')}
                  className={`p-1.5 border-l border-slate-200 ${
                    viewMode === 'list' ? 'bg-slate-100 text-[#714B67]' : 'text-slate-500'
                  }`}
                  title="Dạng danh sách"
                >
                  <List size={15} />
                </button>
              </div>
            </div>
          </div>

          <div className="p-5 flex-1 overflow-auto">
            {visibleDisplays.length === 0 && visibleRegisters.length === 0 ? (
              <div className="h-full min-h-[380px] flex flex-col items-center justify-center text-center">
                <div className="w-20 h-20 rounded-2xl bg-slate-200/60 text-slate-400 flex items-center justify-center mb-4">
                  <FolderOpen size={42} strokeWidth={1.5} />
                </div>
                <div className="text-base font-bold text-slate-800">Không có dữ liệu để hiển thị</div>
                <p className="text-xs text-slate-500 mt-1.5 max-w-sm">
                  Try to add some records, or make sure that there is no active filter in the search bar.
                </p>
                <div className="mt-5 flex items-center gap-2.5 flex-wrap justify-center">
                  {canCreate && (
                    <button
                      onClick={openNewDisplay}
                      className="px-4 py-2 rounded-lg bg-[#714B67] text-white text-xs font-semibold hover:opacity-95 flex items-center gap-1.5"
                    >
                      <Plus size={14} />
                      Tạo màn hình bếp
                    </button>
                  )}
                  <button
                    onClick={() => onSelectTab('board')}
                    className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 flex items-center gap-1.5"
                  >
                    <MonitorPlay size={14} />
                    Mở bảng điều phối KDS
                  </button>
                </div>
              </div>
            ) : viewMode === 'kanban' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {visibleDisplays.map((disp) => {
                  const counts = getOrderCountsForDisplay(disp);
                  return (
                    <div
                      key={disp.id}
                      className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col gap-3 shadow-sm hover:shadow-md transition"
                      style={{ borderTopWidth: 4, borderTopColor: disp.color || '#714B67' }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-800 truncate">{disp.name}</div>
                          <div className="text-xs text-slate-500 mt-0.5 truncate">
                            {disp.linkedPos || 'Tất cả POS'} · {disp.secondaryValue || 'Tất cả danh mục'}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold shrink-0">
                          {disp.flagValue ? 'Nhà hàng / Bar' : 'POS'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-lg bg-amber-50 border border-amber-100 py-2">
                          <div className="text-lg font-bold text-amber-600 tabular-nums">{counts.waiting}</div>
                          <div className="text-[10px] text-amber-700 font-medium">Chờ</div>
                        </div>
                        <div className="rounded-lg bg-sky-50 border border-sky-100 py-2">
                          <div className="text-lg font-bold text-sky-600 tabular-nums">{counts.preparing}</div>
                          <div className="text-[10px] text-sky-700 font-medium">Đang làm</div>
                        </div>
                        <div className="rounded-lg bg-emerald-50 border border-emerald-100 py-2">
                          <div className="text-lg font-bold text-emerald-600 tabular-nums">{counts.ready}</div>
                          <div className="text-[10px] text-emerald-700 font-medium">Sẵn sàng</div>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                        <button
                          onClick={() => setActiveKdsDisplayId(disp.id)}
                          className="flex-1 py-1.5 px-3 rounded-lg bg-[#00A09D] text-white text-xs font-semibold hover:opacity-95 flex items-center justify-center gap-1.5"
                        >
                          <Play size={13} />
                          Mở màn hình bếp
                        </button>
                        {canEdit && (
                          <button
                            onClick={() => openEditDisplay(disp)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-50"
                          >
                            Sửa
                          </button>
                        )}
                        {canDelete && (
                          <button
                            onClick={() => handleDeleteDisplay(disp)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            title="Xóa"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                {visibleRegisters.map((reg) => {
                  const counts = getOrderCountsForDisplay(null, reg.name);
                  return (
                    <div
                      key={`reg-${reg.id}`}
                      className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col gap-3 shadow-sm hover:shadow-md transition"
                      style={{ borderTopWidth: 4, borderTopColor: '#00A09D' }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-800 truncate flex items-center gap-1.5">
                            <ChefHat size={15} className="text-[#00A09D]" />
                            {reg.name}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5 truncate">
                            Liên kết trực tiếp từ điểm bán POS
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-teal-50 text-[#00A09D] text-[10px] font-semibold shrink-0">
                          POS F&amp;B
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-lg bg-amber-50 border border-amber-100 py-2">
                          <div className="text-lg font-bold text-amber-600 tabular-nums">{counts.waiting}</div>
                          <div className="text-[10px] text-amber-700 font-medium">Chờ</div>
                        </div>
                        <div className="rounded-lg bg-sky-50 border border-sky-100 py-2">
                          <div className="text-lg font-bold text-sky-600 tabular-nums">{counts.preparing}</div>
                          <div className="text-[10px] text-sky-700 font-medium">Đang làm</div>
                        </div>
                        <div className="rounded-lg bg-emerald-50 border border-emerald-100 py-2">
                          <div className="text-lg font-bold text-emerald-600 tabular-nums">{counts.ready}</div>
                          <div className="text-[10px] text-emerald-700 font-medium">Sẵn sàng</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                        <button
                          onClick={() => setActiveKdsDisplayId('all')}
                          className="flex-1 py-1.5 px-3 rounded-lg bg-[#714B67] text-white text-xs font-semibold hover:opacity-95 flex items-center justify-center gap-1.5"
                        >
                          <MonitorPlay size={13} />
                          Mở màn hình bếp
                        </button>
                        <button
                          onClick={() => onNavigateModule('pos', 'overview')}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-50"
                        >
                          Mở POS
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-4 text-left font-semibold">Tên màn hình / POS</th>
                      <th className="py-2.5 px-4 text-left font-semibold">Loại</th>
                      <th className="py-2.5 px-4 text-left font-semibold">Danh mục theo dõi</th>
                      <th className="py-2.5 px-4 text-center font-semibold">Chờ</th>
                      <th className="py-2.5 px-4 text-center font-semibold">Đang làm</th>
                      <th className="py-2.5 px-4 text-center font-semibold">Sẵn sàng</th>
                      <th className="py-2.5 px-4 text-right font-semibold">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleDisplays.map((disp) => {
                      const counts = getOrderCountsForDisplay(disp);
                      return (
                        <tr key={disp.id} className="border-b border-slate-100 hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-semibold text-slate-800">{disp.name}</td>
                          <td className="py-2.5 px-4 text-slate-600">
                            {disp.flagValue ? 'Nhà hàng / Quầy bar' : 'POS'}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600">{disp.secondaryValue || 'Tất cả'}</td>
                          <td className="py-2.5 px-4 text-center font-bold text-amber-600 tabular-nums">
                            {counts.waiting}
                          </td>
                          <td className="py-2.5 px-4 text-center font-bold text-sky-600 tabular-nums">
                            {counts.preparing}
                          </td>
                          <td className="py-2.5 px-4 text-center font-bold text-emerald-600 tabular-nums">
                            {counts.ready}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                onClick={() => setActiveKdsDisplayId(disp.id)}
                                className="px-2.5 py-1 rounded bg-[#00A09D] text-white font-medium"
                              >
                                Mở KDS
                              </button>
                              {canDelete && (
                                <button
                                  onClick={() => handleDeleteDisplay(disp)}
                                  className="text-slate-400 hover:text-rose-600"
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {visibleRegisters.map((reg) => {
                      const counts = getOrderCountsForDisplay(null, reg.name);
                      return (
                        <tr key={`reg-row-${reg.id}`} className="border-b border-slate-100 hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-semibold text-slate-800">{reg.name}</td>
                          <td className="py-2.5 px-4 text-[#00A09D] font-medium">POS F&amp;B</td>
                          <td className="py-2.5 px-4 text-slate-600">Tất cả món</td>
                          <td className="py-2.5 px-4 text-center font-bold text-amber-600 tabular-nums">
                            {counts.waiting}
                          </td>
                          <td className="py-2.5 px-4 text-center font-bold text-sky-600 tabular-nums">
                            {counts.preparing}
                          </td>
                          <td className="py-2.5 px-4 text-center font-bold text-emerald-600 tabular-nums">
                            {counts.ready}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <button
                              onClick={() => setActiveKdsDisplayId('all')}
                              className="px-2.5 py-1 rounded bg-[#714B67] text-white font-medium"
                            >
                              Mở KDS
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ==================== TAB 3: GIAI ĐOẠN CHUẨN BỊ ==================== */}
      {activeTab === 'stages' && (
        <>
          <div className="bg-white border-b border-slate-200 px-5 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {canCreate && (
                <button
                  onClick={() => setShowStageModal(true)}
                  className="px-3.5 py-1.5 rounded-md bg-[#714B67] text-white text-xs font-semibold hover:opacity-95"
                >
                  Mới
                </button>
              )}
              <span className="text-sm font-semibold text-slate-800">Giai đoạn chuẩn bị (Preparation Stages)</span>
            </div>
            {canCreate && prepStages.length === 0 && (
              <button
                disabled={busy}
                onClick={handleSeedDefaultStages}
                className="px-3 py-1.5 rounded-lg border border-[#00A09D] text-[#00A09D] text-xs font-medium hover:bg-teal-50 flex items-center gap-1.5"
              >
                <Sparkles size={13} />
                Nạp 3 giai đoạn mặc định
              </button>
            )}
          </div>
          <div className="p-5 flex-1 overflow-auto">
            {prepStages.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-10 text-center max-w-lg mx-auto mt-6">
                <div className="text-sm font-bold text-slate-800">Chưa có giai đoạn chuẩn bị tùy chỉnh</div>
                <p className="text-xs text-slate-500 mt-1">
                  Hệ thống đang dùng 4 bước mặc định (Chờ chế biến → Đang chuẩn bị → Sẵn sàng phục vụ → Hoàn tất).
                </p>
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-4 text-left font-semibold">Tên giai đoạn</th>
                      <th className="py-2.5 px-4 text-left font-semibold">Thời gian cảnh báo</th>
                      <th className="py-2.5 px-4 text-left font-semibold">Màn hình áp dụng</th>
                      <th className="py-2.5 px-4 text-left font-semibold">Ghi chú</th>
                      <th className="py-2.5 px-4 text-right font-semibold">Xóa</th>
                    </tr>
                  </thead>
                  <tbody>
                    {prepStages.map((s) => (
                      <tr key={s.id} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-semibold text-slate-800 flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: s.color || '#714B67' }}
                          />
                          {s.name}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">{s.numericValue || 5} phút</td>
                        <td className="py-2.5 px-4 text-slate-600">{s.tertiaryValue || 'Tất cả'}</td>
                        <td className="py-2.5 px-4 text-slate-500">{s.notes || '—'}</td>
                        <td className="py-2.5 px-4 text-right">
                          {canDelete && (
                            <button
                              onClick={() => handleDeleteDisplay(s)}
                              className="text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ==================== FULLSCREEN KDS OVERLAY ==================== */}
      {activeKdsDisplayId !== null && (
        <KitchenDisplayBoard
          orders={orders}
          prepDisplays={prepDisplays}
          prepStages={prepStages}
          initialDisplayId={activeKdsDisplayId}
          canEdit={canEdit}
          fullscreenOverlay
          onClose={() => setActiveKdsDisplayId(null)}
          onOpenPos={() => {
            setActiveKdsDisplayId(null);
            onNavigateModule('pos', 'overview');
          }}
          onNotify={showToast}
        />
      )}

      {/* ==================== CREATE / EDIT PREP DISPLAY MODAL ==================== */}
      {showDisplayModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={handleSaveDisplay} className="bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800">
                {editingDisplay ? 'Chỉnh sửa màn hình bếp' : 'Tạo màn hình hiển thị chuẩn bị'}
              </h3>
              <button
                type="button"
                onClick={() => setShowDisplayModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-600 mb-1">Tên màn hình *</label>
                <input
                  required
                  value={displayForm.name}
                  onChange={(e) => setDisplayForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="VD: Bếp Nóng, Quầy Bar, Tiệm Bánh"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Danh mục theo dõi (cách nhau dấu phẩy)</label>
                <input
                  value={displayForm.categories}
                  onChange={(e) => setDisplayForm((f) => ({ ...f, categories: e.target.value }))}
                  placeholder="Tất cả hoặc Đồ uống, Bánh ngọt"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Điểm bán POS liên kết</label>
                <select
                  value={displayForm.linkedPos}
                  onChange={(e) => setDisplayForm((f) => ({ ...f, linkedPos: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Tất cả POS">Tất cả POS</option>
                  {registers.map((r) => (
                    <option key={r.id} value={r.name}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-slate-700 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={displayForm.isRestaurantBar}
                    onChange={(e) => setDisplayForm((f) => ({ ...f, isRestaurantBar: e.target.checked }))}
                    className="rounded border-slate-300"
                  />
                  Là một nhà hàng/quầy bar
                </label>
                <input
                  type="color"
                  value={displayForm.color}
                  onChange={(e) => setDisplayForm((f) => ({ ...f, color: e.target.value }))}
                  className="w-9 h-7 rounded border border-slate-300 cursor-pointer"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Ghi chú</label>
                <textarea
                  rows={2}
                  value={displayForm.notes}
                  onChange={(e) => setDisplayForm((f) => ({ ...f, notes: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDisplayModal(false)}
                className="px-4 py-1.5 rounded-lg border border-slate-300 text-xs font-medium"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-1.5 rounded-lg bg-[#714B67] text-white text-xs font-semibold"
              >
                {editingDisplay ? 'Lưu thay đổi' : 'Tạo màn hình'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== CREATE PREP STAGE MODAL ==================== */}
      {showStageModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={handleSaveStage} className="bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800">Thêm giai đoạn chuẩn bị</h3>
              <button type="button" onClick={() => setShowStageModal(false)} className="text-slate-400 hover:text-slate-700">
                <X size={18} />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-600 mb-1">Tên giai đoạn *</label>
                <input
                  required
                  value={stageForm.name}
                  onChange={(e) => setStageForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="VD: Chờ chế biến, Đang nấu, Ra món"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Thời gian cảnh báo (phút)</label>
                  <input
                    type="number"
                    min={1}
                    value={stageForm.numericValue}
                    onChange={(e) => setStageForm((f) => ({ ...f, numericValue: Number(e.target.value) || 5 }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Màu hiển thị</label>
                  <input
                    type="color"
                    value={stageForm.color}
                    onChange={(e) => setStageForm((f) => ({ ...f, color: e.target.value }))}
                    className="w-full h-[34px] rounded border border-slate-300 cursor-pointer"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Màn hình áp dụng</label>
                <input
                  value={stageForm.tertiaryValue}
                  onChange={(e) => setStageForm((f) => ({ ...f, tertiaryValue: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowStageModal(false)}
                className="px-4 py-1.5 rounded-lg border border-slate-300 text-xs font-medium"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-1.5 rounded-lg bg-[#714B67] text-white text-xs font-semibold"
              >
                Lưu giai đoạn
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
