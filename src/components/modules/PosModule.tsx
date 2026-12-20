import React, { useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  Activity,
  ChefHat,
  Columns3,
  CreditCard,
  Filter,
  FolderOpen,
  LayoutGrid,
  List,
  MonitorPlay,
  MoreVertical,
  Play,
  Plus,
  Receipt,
  Search,
  Sparkles,
  Store,
  Table2,
  Trash2,
  Users,
  Utensils,
  X,
  Shirt,
  Armchair,
  Croissant,
  Wine,
  ShoppingCart,
  Settings2,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import {
  Contact,
  PosConfigItem,
  PosConfigType,
  PosOrder,
  PosPayment,
  PosRegister,
  PosRegisterType,
  PosSession,
  Product,
  RoleDefinition,
} from '../../types/erp';
import { formatVND, plusDaysISO, sanitizeId, todayISO } from '../../utils/format';
import { PosAnalytics } from './pos/PosAnalytics';
import {
  buildDemoPosBundle,
  DEFAULT_POS_CONFIG_SEEDS,
  filterConfigsByType,
  formatDateTimeVi,
  loadPosSettings,
  nowDateTimeISO,
  POS_CONFIG_TYPE_LABELS,
  POS_INVOICE_STATUS_META,
  POS_ORDER_STATUS_META,
  POS_PREP_STATUS_META,
  POS_SESSION_STATUS_META,
  POS_SHOP_PRESETS,
  PosGeneralSettings,
  savePosSettings,
} from './pos/posDefaults';
import { PosTerminalModal } from './pos/PosTerminalModal';
import { KitchenDisplayBoard } from './pos/KitchenDisplayBoard';

interface PosModuleProps {
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  uid: string;
  userDisplayName: string;
  isAdmin: boolean;
  role: RoleDefinition;
  registers: PosRegister[];
  sessions: PosSession[];
  orders: PosOrder[];
  payments: PosPayment[];
  configs: PosConfigItem[];
  products: Product[];
  contacts: Contact[];
  onNavigateModule: (moduleId: string, tab?: string) => void;
}

const SHOP_ICONS: Record<PosRegisterType, React.ReactNode> = {
  clothing: <Shirt size={36} strokeWidth={1.5} />,
  furniture: <Armchair size={36} strokeWidth={1.5} />,
  bakery: <Croissant size={36} strokeWidth={1.5} />,
  restaurant: <Utensils size={36} strokeWidth={1.5} />,
  bar: <Wine size={36} strokeWidth={1.5} />,
  retail: <ShoppingCart size={36} strokeWidth={1.5} />,
};

const TAB_TO_CONFIG_TYPE: Record<string, PosConfigType> = {
  combos: 'combo',
  config_payment_methods: 'payment_method',
  config_presets: 'preset',
  config_printers: 'printer',
  config_coins: 'coin',
  config_floors: 'floor',
  config_notes: 'note_model',
  config_prep_stages: 'prep_stage',
  config_pos_categories: 'category',
  config_product_tags: 'product_tag',
  config_courses: 'course',
};

export const PosModule: React.FC<PosModuleProps> = ({
  activeTab,
  onSelectTab,
  uid,
  userDisplayName,
  isAdmin,
  role,
  registers,
  sessions,
  orders,
  payments,
  configs,
  products,
  contacts,
  onNavigateModule,
}) => {
  const canCreate = isAdmin || role.salesCreate;
  const canEdit = isAdmin || role.salesEdit;
  const canDelete = isAdmin || role.salesDelete;

  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'kanban' | 'pivot'>('list');
  const [groupPaymentsByMethod, setGroupPaymentsByMethod] = useState(true);
  const [posProductFilter, setPosProductFilter] = useState(true);
  const [customerInvoiceFilter, setCustomerInvoiceFilter] = useState(true);
  const [prepRestaurantFilter, setPrepRestaurantFilter] = useState(true);
  const [kdsOverlayDisplayId, setKdsOverlayDisplayId] = useState<string | null>(null);
  const [settings, setSettings] = useState<PosGeneralSettings>(() => loadPosSettings());
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Terminal State
  const [terminalState, setTerminalState] = useState<{
    register: PosRegister;
    session: PosSession;
  } | null>(null);

  // Modals
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [regForm, setRegForm] = useState({
    name: '',
    shopType: 'retail' as PosRegisterType,
    description: '',
    warehouse: 'Kho trung tâm',
    hasFloorPlan: false,
    hasKitchenDisplay: false,
    hasSelfOrder: false,
  });

  const [closingSession, setClosingSession] = useState<PosSession | null>(null);
  const [countedCash, setCountedCash] = useState(0);

  const [selectedOrder, setSelectedOrder] = useState<PosOrder | null>(null);

  const [showConfigModal, setShowConfigModal] = useState<PosConfigType | null>(null);
  const [cfgForm, setCfgForm] = useState({
    name: '',
    secondaryValue: '',
    tertiaryValue: '',
    color: '#714B67',
    numericValue: 0,
    flagValue: true,
    linkedPos: 'Tất cả POS',
    notes: '',
  });

  const [showProductModal, setShowProductModal] = useState(false);
  const [prodForm, setProdForm] = useState({ name: '', sku: '', salePrice: 45000, qtyOnHand: 50 });

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback((cur) => (cur === msg ? null : cur)), 4000);
  };

  // --- Register / Session Actions ---
  const handleCreateRegisterFromPreset = async (presetType: PosRegisterType) => {
    const preset = POS_SHOP_PRESETS.find((p) => p.type === presetType)!;
    setRegForm({
      name: `POS ${preset.label}`,
      shopType: preset.type,
      description: preset.description,
      warehouse: 'Kho trung tâm',
      hasFloorPlan: preset.hasFloorPlan,
      hasKitchenDisplay: preset.hasKitchenDisplay,
      hasSelfOrder: preset.hasSelfOrder,
    });
    setShowRegisterModal(true);
  };

  const handleSaveRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regForm.name.trim()) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'posRegisters', sanitizeId('posr')), {
        name: regForm.name.trim().slice(0, 120),
        shopType: regForm.shopType,
        description: regForm.description.trim().slice(0, 300),
        warehouse: (regForm.warehouse || 'Kho trung tâm').slice(0, 80),
        currency: 'VND',
        hasFloorPlan: regForm.hasFloorPlan,
        hasKitchenDisplay: regForm.hasKitchenDisplay,
        hasSelfOrder: regForm.hasSelfOrder,
        status: 'active',
        lastSessionId: '',
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowRegisterModal(false);
      showToast(`Đã tạo cửa hàng POS "${regForm.name}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'posRegisters');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenOrResumeSession = async (register: PosRegister) => {
    const openSes = sessions.find((s) => s.registerId === register.id && s.status !== 'closed');
    if (openSes) {
      setTerminalState({ register, session: openSes });
      return;
    }
    setBusy(true);
    try {
      const sesId = sanitizeId('poss');
      const code = `POS/SESSION/${String(sessions.length + 1).padStart(3, '0')}`;
      const newSes: Omit<PosSession, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
        sessionCode: code,
        registerId: register.id,
        registerName: register.name,
        openedBy: (userDisplayName || 'Thu ngân').slice(0, 120),
        openedAt: nowDateTimeISO(),
        closedAt: '',
        openingBalance: 0,
        closingBalance: 0,
        expectedBalance: 0,
        totalSales: 0,
        orderCount: 0,
        status: 'opened',
        notes: '',
        scope: 'company',
      };
      await setDoc(doc(db, 'posSessions', sesId), {
        ...newSes,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'posRegisters', register.id), {
        lastSessionId: sesId,
        updatedAt: serverTimestamp(),
      });
      setTerminalState({ register, session: { id: sesId, ownerId: uid, ...newSes } });
      showToast(`Đã mở phiên ${code} cho ${register.name}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'posSessions');
    } finally {
      setBusy(false);
    }
  };

  const handleCloseSessionConfirm = async () => {
    if (!closingSession) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'posSessions', closingSession.id), {
        status: 'closed',
        closedAt: nowDateTimeISO(),
        closingBalance: Math.max(0, Number(countedCash) || 0),
        updatedAt: serverTimestamp(),
      });
      setClosingSession(null);
      showToast(`Đã đóng và vào sổ phiên ${closingSession.sessionCode}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `posSessions/${closingSession.id}`);
    } finally {
      setBusy(false);
    }
  };

  // --- Order Actions ---
  const handleCreateInvoiceForOrder = async (order: PosOrder) => {
    setBusy(true);
    try {
      await setDoc(doc(db, 'invoices', sanitizeId('inv')), {
        invoiceNumber: `INV-${order.orderNumber.replace('/', '-')}`.slice(0, 40),
        type: 'customer_invoice',
        partnerName: order.customerName.slice(0, 120),
        sourceOrderNumber: order.orderNumber.slice(0, 40),
        invoiceDate: todayISO(),
        dueDate: plusDaysISO(0),
        untaxedAmount: Math.max(0, order.subtotalAmount - order.discountAmount),
        taxAmount: order.taxAmount,
        totalAmount: order.totalAmount,
        amountPaid: order.status === 'paid' || order.status === 'done' ? order.totalAmount : 0,
        status: order.status === 'paid' || order.status === 'done' ? 'paid' : 'draft',
        paymentMethod: order.paymentMethod.toLowerCase().includes('tiền mặt') ? 'cash' : 'bank',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'posOrders', order.id), {
        invoiceStatus: 'invoiced',
        status: 'invoiced',
        updatedAt: serverTimestamp(),
      });
      setSelectedOrder(null);
      showToast(`Đã xuất hóa đơn cho đơn ${order.orderNumber}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'invoices');
    } finally {
      setBusy(false);
    }
  };

  const handleAdvancePrep = async (order: PosOrder) => {
    const next = POS_PREP_STATUS_META[order.prepStatus]?.next;
    if (!next) return;
    try {
      await updateDoc(doc(db, 'posOrders', order.id), {
        prepStatus: next,
        prepTimeMinutes: Math.max(order.prepTimeMinutes || 0, next === 'ready' ? 5 : order.prepTimeMinutes || 2),
        updatedAt: serverTimestamp(),
      });
      showToast(`Cập nhật bếp ${order.orderNumber} → ${POS_PREP_STATUS_META[next].label}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `posOrders/${order.id}`);
    }
  };

  // --- Config Item Actions ---
  const openConfigModal = (type: PosConfigType) => {
    setCfgForm({
      name: '',
      secondaryValue: '',
      tertiaryValue: '',
      color: '#714B67',
      numericValue: 0,
      flagValue: true,
      linkedPos: 'Tất cả POS',
      notes: '',
    });
    setShowConfigModal(type);
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showConfigModal || !cfgForm.name.trim()) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'posConfigs', sanitizeId('posc')), {
        configType: showConfigModal,
        name: cfgForm.name.trim().slice(0, 120),
        secondaryValue: cfgForm.secondaryValue.trim().slice(0, 160),
        tertiaryValue: cfgForm.tertiaryValue.trim().slice(0, 160),
        color: cfgForm.color.slice(0, 24),
        numericValue: Math.max(0, Number(cfgForm.numericValue) || 0),
        flagValue: cfgForm.flagValue,
        linkedPos: (cfgForm.linkedPos || 'Tất cả POS').slice(0, 120),
        notes: cfgForm.notes.trim().slice(0, 300),
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowConfigModal(null);
      showToast(`Đã thêm mục cấu hình "${cfgForm.name}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'posConfigs');
    } finally {
      setBusy(false);
    }
  };

  const handleSeedConfigDefaults = async (type: PosConfigType) => {
    const seeds = DEFAULT_POS_CONFIG_SEEDS[type];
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
      showToast(`Đã nạp ${seeds.length} mục mặc định cho ${POS_CONFIG_TYPE_LABELS[type].title}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'posConfigs');
    } finally {
      setBusy(false);
    }
  };

  const handleSeedDemoPos = async () => {
    if (!canCreate) return;
    setBusy(true);
    try {
      const bundle = buildDemoPosBundle(userDisplayName);
      const regId = sanitizeId('posr');
      const sesId = sanitizeId('poss');
      await setDoc(doc(db, 'posRegisters', regId), {
        ...bundle.register,
        lastSessionId: sesId,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const totalSales = bundle.orders.reduce((s, o) => s + o.totalAmount, 0);
      await setDoc(doc(db, 'posSessions', sesId), {
        sessionCode: 'POS/SESSION/001',
        registerId: regId,
        registerName: bundle.register.name,
        openedBy: (userDisplayName || 'Minh Nghĩa').slice(0, 120),
        openedAt: `${todayISO()} 08:00`,
        closedAt: '',
        openingBalance: 1000000,
        closingBalance: 0,
        expectedBalance: 1000000 + totalSales,
        totalSales,
        orderCount: bundle.orders.length,
        status: 'opened',
        notes: 'Phiên mẫu khởi tạo nhanh',
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      for (const o of bundle.orders) {
        const orderId = sanitizeId('poso');
        await setDoc(doc(db, 'posOrders', orderId), {
          ...o,
          registerId: regId,
          sessionId: sesId,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await setDoc(doc(db, 'posPayments', sanitizeId('posp')), {
          paymentDate: o.orderDate,
          paymentMethod: o.paymentMethod,
          orderId,
          orderNumber: o.orderNumber,
          sessionCode: o.sessionCode,
          cashierName: o.cashierName,
          amount: o.totalAmount,
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (configs.length === 0) {
        for (const c of bundle.configs.slice(0, 10)) {
          await setDoc(doc(db, 'posConfigs', sanitizeId('posc')), {
            ...c,
            scope: 'company',
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      showToast('Đã khởi tạo dữ liệu mẫu POS (cửa hàng, phiên mở, 3 đơn và thanh toán).');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'posRegisters');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodForm.name.trim()) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'products', sanitizeId('prd')), {
        sku: (prodForm.sku || `POS-${Date.now().toString().slice(-4)}`).slice(0, 40),
        name: prodForm.name.trim().slice(0, 120),
        category: 'POS',
        unit: 'Cái',
        costPrice: 0,
        salePrice: Math.max(0, Number(prodForm.salePrice) || 0),
        qtyOnHand: Math.max(0, Number(prodForm.qtyOnHand) || 0),
        qtyReserved: 0,
        minStock: 1,
        warehouse: 'Kho trung tâm',
        status: 'active',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowProductModal(false);
      setProdForm({ name: '', sku: '', salePrice: 45000, qtyOnHand: 50 });
      showToast('Đã tạo sản phẩm POS mới.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'products');
    } finally {
      setBusy(false);
    }
  };

  // --- Filtered datasets ---
  const q = search.trim().toLowerCase();
  const filteredRegisters = useMemo(
    () => registers.filter((r) => !q || r.name.toLowerCase().includes(q) || r.description.toLowerCase().includes(q)),
    [registers, q]
  );
  const filteredOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          !q ||
          o.orderNumber.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          o.registerName.toLowerCase().includes(q) ||
          o.cashierName.toLowerCase().includes(q)
      ),
    [orders, q]
  );
  const filteredSessions = useMemo(
    () =>
      sessions.filter(
        (s) =>
          !q ||
          s.sessionCode.toLowerCase().includes(q) ||
          s.registerName.toLowerCase().includes(q) ||
          s.openedBy.toLowerCase().includes(q)
      ),
    [sessions, q]
  );
  const filteredPayments = useMemo(
    () =>
      payments.filter(
        (p) =>
          !q ||
          p.paymentMethod.toLowerCase().includes(q) ||
          p.orderNumber.toLowerCase().includes(q) ||
          p.cashierName.toLowerCase().includes(q)
      ),
    [payments, q]
  );
  const filteredProducts = useMemo(
    () =>
      products.filter((p) => {
        if (q && !p.name.toLowerCase().includes(q) && !p.sku.toLowerCase().includes(q)) return false;
        if (posProductFilter) return p.status === 'active';
        return true;
      }),
    [products, q, posProductFilter]
  );
  const filteredContacts = useMemo(
    () =>
      contacts.filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          (c.email || '').toLowerCase().includes(q) ||
          (c.phone || '').toLowerCase().includes(q)
      ),
    [contacts, q]
  );

  // --- Shared Search Header ---
  const renderControlBar = (
    title: string,
    opts?: {
      onNew?: () => void;
      newLabel?: string;
      chip?: React.ReactNode;
      viewButtons?: Array<'list' | 'kanban' | 'pivot'>;
    }
  ) => (
    <div className="bg-white border-b border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        {opts?.onNew && canCreate && (
          <button
            onClick={opts.onNew}
            className="px-3.5 py-1.5 rounded-lg bg-[#714B67] text-white text-sm font-medium hover:opacity-95 flex items-center gap-1"
          >
            <Plus size={15} />
            {opts.newLabel || 'Mới'}
          </button>
        )}
        <h2 className="text-base font-semibold text-slate-800">{title}</h2>
      </div>

      <div className="flex-1 max-w-md flex items-center gap-2 border border-slate-300 rounded-full px-3.5 py-1.5 bg-white focus-within:border-[#00A09D]">
        <Search size={14} className="text-slate-400 shrink-0" />
        {opts?.chip}
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm kiếm..."
          className="flex-1 text-sm focus:outline-none min-w-[80px]"
        />
      </div>

      <div className="flex items-center gap-2">
        {opts?.viewButtons && (
          <div className="flex items-center border border-slate-200 rounded-lg p-0.5 bg-slate-50">
            {opts.viewButtons.includes('kanban') && (
              <button
                onClick={() => setViewMode('kanban')}
                className={`p-1.5 rounded ${viewMode === 'kanban' ? 'bg-white shadow-xs text-[#00A09D]' : 'text-slate-500'}`}
                title="Kanban"
              >
                <Columns3 size={15} />
              </button>
            )}
            {opts.viewButtons.includes('list') && (
              <button
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded ${viewMode === 'list' ? 'bg-white shadow-xs text-[#00A09D]' : 'text-slate-500'}`}
                title="Danh sách"
              >
                <List size={15} />
              </button>
            )}
            {opts.viewButtons.includes('pivot') && (
              <button
                onClick={() => setViewMode('pivot')}
                className={`p-1.5 rounded ${viewMode === 'pivot' ? 'bg-white shadow-xs text-[#00A09D]' : 'text-slate-500'}`}
                title="Pivot"
              >
                <Table2 size={15} />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );

  // --- Reporting Views ---
  if (
    activeTab === 'report_orders' ||
    activeTab === 'report_sales_details' ||
    activeTab === 'report_session' ||
    activeTab === 'report_prep_time'
  ) {
    return (
      <div className="h-full flex flex-col bg-[#f8f9fa]">
        <PosAnalytics
          mode={activeTab}
          orders={orders}
          sessions={sessions}
          registers={registers}
          onCloseToOrders={() => onSelectTab('orders')}
        />
      </div>
    );
  }

  // --- Unified Config Item View ---
  const configTypeForTab = TAB_TO_CONFIG_TYPE[activeTab];
  if (configTypeForTab) {
    const meta = POS_CONFIG_TYPE_LABELS[configTypeForTab];
    const items = filterConfigsByType(configs, configTypeForTab).filter(
      (i) => !q || i.name.toLowerCase().includes(q) || i.secondaryValue.toLowerCase().includes(q)
    );
    const hasSeed = Boolean(DEFAULT_POS_CONFIG_SEEDS[configTypeForTab]);

    return (
      <div className="h-full flex flex-col bg-[#f8f9fa]">
        {feedback && (
          <div className="mx-5 mt-3 px-4 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
            {feedback}
          </div>
        )}
        {renderControlBar(meta.title, { onNew: () => openConfigModal(configTypeForTab), newLabel: 'Mới' })}

        <div className="p-5 flex-1 overflow-auto">
          {items.length === 0 ? (
            <div className="h-80 flex flex-col items-center justify-center text-center bg-white rounded-xl border border-slate-200 p-8">
              <div className="w-16 h-16 rounded-2xl bg-[#714B67]/10 text-[#714B67] flex items-center justify-center mb-3">
                <Settings2 size={28} />
              </div>
              <div className="text-base font-semibold text-slate-800">{meta.emptyTitle}</div>
              <p className="text-sm text-slate-500 mt-1 max-w-md">{meta.emptyDesc}</p>
              <div className="flex items-center gap-2 mt-4">
                {canCreate && (
                  <button
                    onClick={() => openConfigModal(configTypeForTab)}
                    className="px-4 py-2 rounded-lg bg-[#714B67] text-white text-sm font-medium hover:opacity-95"
                  >
                    + Tạo mới
                  </button>
                )}
                {hasSeed && canCreate && (
                  <button
                    disabled={busy}
                    onClick={() => handleSeedConfigDefaults(configTypeForTab)}
                    className="px-4 py-2 rounded-lg border border-[#00A09D] text-[#00A09D] text-sm font-medium hover:bg-[#00A09D]/5 flex items-center gap-1.5"
                  >
                    <Sparkles size={14} />
                    Nạp mặc định
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-3 px-4 text-left">{meta.primaryLabel}</th>
                    {meta.secondaryLabel && <th className="py-3 px-4 text-left">{meta.secondaryLabel}</th>}
                    {meta.tertiaryLabel && <th className="py-3 px-4 text-left">{meta.tertiaryLabel}</th>}
                    {meta.numericLabel && <th className="py-3 px-4 text-right">{meta.numericLabel}</th>}
                    {meta.flagLabel && <th className="py-3 px-4 text-center">{meta.flagLabel}</th>}
                    <th className="py-3 px-4 text-left">POS</th>
                    <th className="py-3 px-4 text-center">Màu sắc</th>
                    <th className="py-3 px-4 w-12" />
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="py-3 px-4 font-medium text-slate-800">{item.name}</td>
                      {meta.secondaryLabel && (
                        <td className="py-3 px-4 text-slate-600">{item.secondaryValue || '—'}</td>
                      )}
                      {meta.tertiaryLabel && (
                        <td className="py-3 px-4 text-slate-600">{item.tertiaryValue || '—'}</td>
                      )}
                      {meta.numericLabel && (
                        <td className="py-3 px-4 text-right tabular-nums text-slate-800">
                          {configTypeForTab === 'combo'
                            ? formatVND(item.numericValue)
                            : item.numericValue.toLocaleString('vi-VN')}
                        </td>
                      )}
                      {meta.flagLabel && (
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-block w-8 h-4 rounded-full relative transition ${
                              item.flagValue ? 'bg-emerald-500' : 'bg-slate-300'
                            }`}
                          >
                            <span
                              className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition ${
                                item.flagValue ? 'right-0.5' : 'left-0.5'
                              }`}
                            />
                          </span>
                        </td>
                      )}
                      <td className="py-3 px-4 text-slate-500 text-xs">{item.linkedPos || 'Tất cả POS'}</td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className="inline-block w-4 h-4 rounded-full border border-white shadow-xs"
                          style={{ backgroundColor: item.color || '#714B67' }}
                        />
                      </td>
                      <td className="py-3 px-4 text-right">
                        {(canDelete || item.ownerId === uid) && (
                          <button
                            onClick={async () => {
                              try {
                                await deleteDoc(doc(db, 'posConfigs', item.id));
                                showToast(`Đã xóa "${item.name}".`);
                              } catch (err) {
                                handleFirestoreError(err, OperationType.DELETE, `posConfigs/${item.id}`);
                              }
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded"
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

        {/* Config Modal */}
        {showConfigModal && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <form
              onSubmit={handleSaveConfig}
              className="bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-800">
                  Thêm {POS_CONFIG_TYPE_LABELS[showConfigModal].title}
                </h3>
                <button type="button" onClick={() => setShowConfigModal(null)} className="text-slate-400 hover:text-slate-700">
                  <X size={18} />
                </button>
              </div>
              <div className="p-5 space-y-3 text-sm">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {POS_CONFIG_TYPE_LABELS[showConfigModal].primaryLabel} *
                  </label>
                  <input
                    required
                    value={cfgForm.name}
                    onChange={(e) => setCfgForm((f) => ({ ...f, name: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#00A09D]"
                  />
                </div>
                {POS_CONFIG_TYPE_LABELS[showConfigModal].secondaryLabel && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      {POS_CONFIG_TYPE_LABELS[showConfigModal].secondaryLabel}
                    </label>
                    <input
                      value={cfgForm.secondaryValue}
                      onChange={(e) => setCfgForm((f) => ({ ...f, secondaryValue: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#00A09D]"
                    />
                  </div>
                )}
                {POS_CONFIG_TYPE_LABELS[showConfigModal].tertiaryLabel && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      {POS_CONFIG_TYPE_LABELS[showConfigModal].tertiaryLabel}
                    </label>
                    <input
                      value={cfgForm.tertiaryValue}
                      onChange={(e) => setCfgForm((f) => ({ ...f, tertiaryValue: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#00A09D]"
                    />
                  </div>
                )}
                {POS_CONFIG_TYPE_LABELS[showConfigModal].numericLabel && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      {POS_CONFIG_TYPE_LABELS[showConfigModal].numericLabel}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={cfgForm.numericValue}
                      onChange={(e) => setCfgForm((f) => ({ ...f, numericValue: Number(e.target.value) || 0 }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#00A09D]"
                    />
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">POS áp dụng</label>
                    <input
                      value={cfgForm.linkedPos}
                      onChange={(e) => setCfgForm((f) => ({ ...f, linkedPos: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#00A09D]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Màu sắc</label>
                    <input
                      type="color"
                      value={cfgForm.color}
                      onChange={(e) => setCfgForm((f) => ({ ...f, color: e.target.value }))}
                      className="w-full h-9 rounded-lg border border-slate-300 p-0.5 cursor-pointer"
                    />
                  </div>
                </div>
                {POS_CONFIG_TYPE_LABELS[showConfigModal].flagLabel && (
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={cfgForm.flagValue}
                      onChange={(e) => setCfgForm((f) => ({ ...f, flagValue: e.target.checked }))}
                      className="accent-[#00A09D]"
                    />
                    {POS_CONFIG_TYPE_LABELS[showConfigModal].flagLabel}
                  </label>
                )}
              </div>
              <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowConfigModal(null)}
                  className="px-4 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-1.5 rounded-lg bg-[#714B67] text-white text-xs font-medium"
                >
                  Lưu
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-[#f8f9fa]">
      {feedback && (
        <div className="mx-5 mt-3 px-4 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center justify-between">
          <span>{feedback}</span>
          <button onClick={() => setFeedback(null)} className="text-emerald-600">
            <X size={14} />
          </button>
        </div>
      )}

      {/* ==================== OVERVIEW / SHOP SELECTOR (Screenshot 1) ==================== */}
      {activeTab === 'overview' && (
        <>
          {renderControlBar('POS', {
            onNew: () => setShowRegisterModal(true),
            newLabel: 'Mới',
            viewButtons: ['kanban', 'list'],
          })}
          <div className="p-6 flex-1 overflow-auto">
            {registers.length > 0 && (
              <div className="mb-8 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wide">
                    Các điểm bán hàng đang hoạt động ({filteredRegisters.length})
                  </h3>
                </div>
                {viewMode === 'list' ? (
                  <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                        <tr>
                          <th className="py-3 px-4 text-left">Tên cửa hàng</th>
                          <th className="py-3 px-4 text-left">Loại hình</th>
                          <th className="py-3 px-4 text-left">Trạng thái phiên</th>
                          <th className="py-3 px-4 text-right">Doanh số hôm nay</th>
                          <th className="py-3 px-4 text-right">Hành động</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredRegisters.map((r) => {
                          const openSes = sessions.find((s) => s.registerId === r.id && s.status !== 'closed');
                          const regSales = orders
                            .filter((o) => o.registerId === r.id && o.status !== 'cancelled')
                            .reduce((s, o) => s + o.totalAmount, 0);
                          return (
                            <tr key={r.id} className="border-b border-slate-100 hover:bg-slate-50">
                              <td className="py-3 px-4 font-semibold text-slate-800">{r.name}</td>
                              <td className="py-3 px-4 text-slate-600">
                                {POS_SHOP_PRESETS.find((p) => p.type === r.shopType)?.label || r.shopType}
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                                    openSes
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : 'bg-slate-100 text-slate-600 border-slate-200'
                                  }`}
                                >
                                  {openSes ? `Đang mở (${openSes.sessionCode})` : 'Chưa mở phiên'}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right font-semibold tabular-nums text-[#714B67]">
                                {formatVND(regSales)}
                              </td>
                              <td className="py-3 px-4 text-right space-x-2">
                                <button
                                  onClick={() => handleOpenOrResumeSession(r)}
                                  className="px-3 py-1.5 rounded-lg bg-[#714B67] text-white text-xs font-medium hover:opacity-95"
                                >
                                  {openSes ? 'Tiếp tục bán' : 'Mở phiên'}
                                </button>
                                {openSes && (
                                  <button
                                    onClick={() => {
                                      setClosingSession(openSes);
                                      setCountedCash(openSes.expectedBalance);
                                    }}
                                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-medium hover:bg-slate-50"
                                  >
                                    Đóng
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredRegisters.map((r) => {
                      const preset = POS_SHOP_PRESETS.find((p) => p.type === r.shopType) || POS_SHOP_PRESETS[5];
                      const openSes = sessions.find((s) => s.registerId === r.id && s.status !== 'closed');
                      const regOrders = orders.filter((o) => o.registerId === r.id && o.status !== 'cancelled');
                      const regSales = regOrders.reduce((s, o) => s + o.totalAmount, 0);
                      return (
                        <div
                          key={r.id}
                          className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs hover:shadow-md transition flex flex-col justify-between"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="text-base font-bold text-slate-800">{r.name}</div>
                              <div className="text-xs text-slate-500 mt-0.5">{r.description || preset.description}</div>
                            </div>
                            <div
                              className={`w-10 h-10 rounded-xl ${preset.bgTint} flex items-center justify-center shrink-0`}
                              style={{ color: preset.accentColor }}
                            >
                              <Store size={20} />
                            </div>
                          </div>

                          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleOpenOrResumeSession(r)}
                                className="px-3.5 py-2 rounded-lg bg-[#714B67] text-white text-xs font-semibold hover:opacity-95 flex items-center gap-1.5"
                              >
                                <Play size={13} />
                                {openSes ? 'Tiếp tục bán' : 'Mở phiên'}
                              </button>
                              {openSes && (
                                <button
                                  onClick={() => {
                                    setClosingSession(openSes);
                                    setCountedCash(openSes.expectedBalance);
                                  }}
                                  className="px-3 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-medium hover:bg-slate-50"
                                >
                                  Đóng phiên
                                </button>
                              )}
                            </div>
                            <div className="text-right">
                              <div className="text-[11px] text-slate-500">{regOrders.length} đơn</div>
                              <div className="text-sm font-bold text-[#00A09D] tabular-nums">{formatVND(regSales)}</div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Exact Screenshot 1: "Chọn cửa hàng của bạn" 6-card grid */}
            <div className="max-w-4xl mx-auto py-4">
              <div className="text-center mb-6">
                <h1 className="text-2xl font-bold text-slate-900">Chọn cửa hàng của bạn</h1>
                {registers.length === 0 && canCreate && (
                  <button
                    disabled={busy}
                    onClick={handleSeedDemoPos}
                    className="mt-3 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#00A09D]/10 text-[#007a78] text-xs font-semibold hover:bg-[#00A09D]/20 transition"
                  >
                    <Sparkles size={14} />
                    Khởi tạo dữ liệu mẫu nhanh (1 cửa hàng + 3 đơn)
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {POS_SHOP_PRESETS.map((preset) => (
                  <button
                    key={preset.type}
                    onClick={() => handleCreateRegisterFromPreset(preset.type)}
                    className="bg-white rounded-xl border border-slate-200 p-6 text-center hover:border-[#00A09D] hover:shadow-md transition group flex flex-col items-center justify-center min-h-[175px]"
                  >
                    <div
                      className={`w-16 h-16 rounded-2xl ${preset.bgTint} flex items-center justify-center mb-3 group-hover:scale-105 transition`}
                      style={{ color: preset.accentColor }}
                    >
                      {SHOP_ICONS[preset.type]}
                    </div>
                    <div className="text-sm font-bold text-slate-800">{preset.label}</div>
                    <div className="text-xs text-slate-500 mt-1 max-w-[200px] leading-relaxed">
                      {preset.description}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* ==================== ORDERS (Screenshot 2) ==================== */}
      {activeTab === 'orders' && (
        <>
          {renderControlBar('Đơn hàng', { viewButtons: ['list', 'kanban', 'pivot'] })}
          <div className="p-5 flex-1 overflow-auto">
            {filteredOrders.length === 0 ? (
              <div className="h-96 flex flex-col items-center justify-center text-center bg-white rounded-xl border border-slate-200">
                <FolderOpen size={52} className="text-slate-300 mb-3" />
                <div className="text-base font-bold text-slate-800">Không tìm thấy đơn hàng</div>
                <div className="text-sm text-slate-500 mt-1">Để tạo đơn hàng mới, hãy bắt đầu một phiên mới</div>
                <button
                  onClick={() => onSelectTab('overview')}
                  className="mt-4 px-4 py-2 rounded-lg bg-[#714B67] text-white text-xs font-medium hover:opacity-95"
                >
                  Chọn cửa hàng & mở phiên
                </button>
              </div>
            ) : viewMode === 'kanban' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredOrders.map((o) => (
                  <button
                    key={o.id}
                    onClick={() => setSelectedOrder(o)}
                    className="bg-white rounded-xl border border-slate-200 p-4 text-left hover:border-[#00A09D] shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800 text-sm">{o.orderNumber}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] border font-medium ${POS_ORDER_STATUS_META[o.status].badgeClass}`}>
                        {POS_ORDER_STATUS_META[o.status].label}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1">{o.customerName} • {o.registerName}</div>
                    <div className="mt-3 flex items-center justify-between">
                      <span className="text-xs text-slate-400">{formatDateTimeVi(o.orderDate)}</span>
                      <span className="text-sm font-bold text-[#714B67] tabular-nums">{formatVND(o.totalAmount)}</span>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-xs">
                <table className="w-full text-sm min-w-[980px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="py-3 px-4 text-left">Mã đơn hàng</th>
                      <th className="py-3 px-4 text-left">Phiên</th>
                      <th className="py-3 px-4 text-left">Ngày đặt hàng</th>
                      <th className="py-3 px-4 text-left">POS</th>
                      <th className="py-3 px-4 text-left">Số biên lai</th>
                      <th className="py-3 px-4 text-left">Khách hàng</th>
                      <th className="py-3 px-4 text-left">Thu ngân</th>
                      <th className="py-3 px-4 text-right">Tổng</th>
                      <th className="py-3 px-4 text-left">Trạng thái</th>
                      <th className="py-3 px-4 text-left">Trạng thái hóa đơn</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((o) => (
                      <tr
                        key={o.id}
                        onClick={() => setSelectedOrder(o)}
                        className="border-b border-slate-100 hover:bg-slate-50 cursor-pointer"
                      >
                        <td className="py-3 px-4 font-semibold text-[#714B67]">{o.orderNumber}</td>
                        <td className="py-3 px-4 text-slate-600">{o.sessionCode}</td>
                        <td className="py-3 px-4 text-slate-600">{formatDateTimeVi(o.orderDate)}</td>
                        <td className="py-3 px-4 text-slate-700">{o.registerName}</td>
                        <td className="py-3 px-4 text-slate-500 text-xs tabular-nums">{o.receiptNumber}</td>
                        <td className="py-3 px-4 text-slate-700">{o.customerName}</td>
                        <td className="py-3 px-4 text-slate-600">{o.cashierName}</td>
                        <td className="py-3 px-4 text-right font-semibold tabular-nums">{formatVND(o.totalAmount)}</td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${POS_ORDER_STATUS_META[o.status].badgeClass}`}>
                            {POS_ORDER_STATUS_META[o.status].label}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${POS_INVOICE_STATUS_META[o.invoiceStatus].badgeClass}`}>
                            {POS_INVOICE_STATUS_META[o.invoiceStatus].label}
                          </span>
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

      {/* ==================== SESSIONS (Screenshot 6) ==================== */}
      {activeTab === 'sessions' && (
        <>
          {renderControlBar('Phiên', { viewButtons: ['list', 'kanban'] })}
          <div className="p-5 flex-1 overflow-auto">
            {filteredSessions.length === 0 ? (
              <div className="h-96 flex flex-col items-center justify-center text-center bg-white rounded-xl border border-slate-200">
                <FolderOpen size={52} className="text-slate-300 mb-3" />
                <div className="text-base font-bold text-slate-800">Không tìm thấy phiên nào</div>
                <div className="text-sm text-slate-500 mt-1 max-w-md">
                  Phiên là một khoảng thời gian, thường là trong một ngày, mà bạn bán hàng thông qua POS.
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-xs">
                <table className="w-full text-sm min-w-[780px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="py-3 px-4 text-left">ID phiên</th>
                      <th className="py-3 px-4 text-left">POS</th>
                      <th className="py-3 px-4 text-left">Được mở bởi</th>
                      <th className="py-3 px-4 text-left">Ngày mở</th>
                      <th className="py-3 px-4 text-left">Ngày đóng</th>
                      <th className="py-3 px-4 text-right">Doanh thu</th>
                      <th className="py-3 px-4 text-left">Trạng thái</th>
                      <th className="py-3 px-4 text-right" />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSessions.map((s) => (
                      <tr key={s.id} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="py-3 px-4 font-semibold text-slate-800">{s.sessionCode}</td>
                        <td className="py-3 px-4 text-slate-700">{s.registerName}</td>
                        <td className="py-3 px-4 text-slate-600">{s.openedBy}</td>
                        <td className="py-3 px-4 text-slate-600">{formatDateTimeVi(s.openedAt)}</td>
                        <td className="py-3 px-4 text-slate-500">{s.closedAt ? formatDateTimeVi(s.closedAt) : '—'}</td>
                        <td className="py-3 px-4 text-right font-semibold tabular-nums">{formatVND(s.totalSales)}</td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${POS_SESSION_STATUS_META[s.status].badgeClass}`}>
                            {POS_SESSION_STATUS_META[s.status].label}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {s.status !== 'closed' && (
                            <button
                              onClick={() => {
                                setClosingSession(s);
                                setCountedCash(s.expectedBalance);
                              }}
                              className="px-2.5 py-1 rounded border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              Đóng phiên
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

      {/* ==================== PAYMENTS (Screenshot 7) ==================== */}
      {activeTab === 'payments' && (
        <>
          {renderControlBar('Thanh toán', {
            chip: (
              <button
                onClick={() => setGroupPaymentsByMethod((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs border ${
                  groupPaymentsByMethod
                    ? 'bg-[#00A09D]/10 border-[#00A09D]/30 text-[#007a78] font-medium'
                    : 'bg-slate-100 border-slate-200 text-slate-500'
                }`}
              >
                Phương thức thanh toán {groupPaymentsByMethod && <X size={11} />}
              </button>
            ),
          })}
          <div className="p-5 flex-1 overflow-auto">
            {filteredPayments.length === 0 ? (
              <div className="h-96 flex flex-col items-center justify-center text-center bg-white rounded-xl border border-slate-200">
                <CreditCard size={52} className="text-slate-300 mb-3" />
                <div className="text-base font-bold text-slate-800">Không tìm thấy đơn hàng</div>
                <div className="text-sm text-slate-500 mt-1">Để tạo đơn hàng mới, hãy bắt đầu một phiên mới</div>
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="py-3 px-4 text-left">Ngày</th>
                      <th className="py-3 px-4 text-left">Phương thức thanh toán</th>
                      <th className="py-3 px-4 text-left">Đơn hàng</th>
                      <th className="py-3 px-4 text-left">Thu ngân</th>
                      <th className="py-3 px-4 text-right">Số tiền</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPayments.map((p) => (
                      <tr key={p.id} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="py-3 px-4 text-slate-600">{formatDateTimeVi(p.paymentDate)}</td>
                        <td className="py-3 px-4 font-medium text-slate-800">{p.paymentMethod}</td>
                        <td className="py-3 px-4 text-[#714B67] font-medium">{p.orderNumber}</td>
                        <td className="py-3 px-4 text-slate-600">{p.cashierName}</td>
                        <td className="py-3 px-4 text-right font-semibold tabular-nums">{formatVND(p.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ==================== PREPARATION DISPLAY / KDS (action-614) ==================== */}
      {activeTab === 'prep_displays' && (() => {
        const allDisplays = filterConfigsByType(configs, 'prep_display');
        const q = search.trim().toLowerCase();
        const filteredDisplays = allDisplays.filter((d) => {
          if (prepRestaurantFilter && !d.flagValue) return false;
          if (!q) return true;
          return `${d.name} ${d.secondaryValue} ${d.linkedPos} ${d.notes}`.toLowerCase().includes(q);
        });
        const filteredRegisters = (
          prepRestaurantFilter
            ? registers.filter(
                (r) =>
                  r.shopType === 'restaurant' ||
                  r.shopType === 'bar' ||
                  r.shopType === 'bakery' ||
                  r.hasKitchenDisplay
              )
            : registers
        ).filter((r) => (!q ? true : `${r.name} ${r.shopType} ${r.description}`.toLowerCase().includes(q)));

        const getCounts = (disp: PosConfigItem | null, regName?: string) => {
          const cats =
            disp && disp.secondaryValue.trim() && !['tất cả', 'all'].includes(disp.secondaryValue.trim().toLowerCase())
              ? disp.secondaryValue
                  .toLowerCase()
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
              : [];
          const list = orders.filter((o) => {
            if (o.status === 'cancelled') return false;
            if (regName && o.registerName !== regName) return false;
            if (disp?.linkedPos && disp.linkedPos !== 'Tất cả POS' && o.registerName !== disp.linkedPos) return false;
            if (cats.length > 0) {
              return o.items.some((it) =>
                cats.some((c) => (it.category || '').toLowerCase().includes(c) || it.productName.toLowerCase().includes(c))
              );
            }
            return true;
          });
          return {
            waiting: list.filter((o) => o.prepStatus === 'waiting').length,
            preparing: list.filter((o) => o.prepStatus === 'preparing').length,
            ready: list.filter((o) => o.prepStatus === 'ready').length,
          };
        };

        return (
          <>
            <div className="bg-white border-b border-slate-200 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {canCreate && (
                  <button
                    onClick={() => openConfigModal('prep_display')}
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
                {prepRestaurantFilter && (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#714B67]/15 text-[#714B67] text-[11px] font-medium shrink-0">
                    <Filter size={11} />
                    Là một nhà hàng/quầy bar
                    <button
                      type="button"
                      onClick={() => setPrepRestaurantFilter(false)}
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
                {!prepRestaurantFilter && (
                  <button
                    onClick={() => setPrepRestaurantFilter(true)}
                    className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs text-slate-600 hover:bg-slate-50 flex items-center gap-1"
                  >
                    <Filter size={12} />
                    Nhà hàng/quầy bar
                  </button>
                )}
                <button
                  onClick={() => onNavigateModule('kitchen', 'board')}
                  className="px-3 py-1.5 rounded-md bg-[#00A09D] text-white text-xs font-medium hover:opacity-95 flex items-center gap-1.5"
                >
                  <ChefHat size={14} />
                  Ứng dụng Bếp
                </button>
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

            <div className="p-5 flex-1 overflow-auto space-y-5">
              {filteredDisplays.length === 0 && filteredRegisters.length === 0 ? (
                <div className="h-[420px] flex flex-col items-center justify-center text-center">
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
                        onClick={() => openConfigModal('prep_display')}
                        className="px-4 py-2 rounded-lg bg-[#714B67] text-white text-xs font-semibold hover:opacity-95"
                      >
                        + Tạo màn hình bếp
                      </button>
                    )}
                    <button
                      onClick={() => setKdsOverlayDisplayId('all')}
                      className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 flex items-center gap-1.5"
                    >
                      <MonitorPlay size={14} />
                      Mở bảng điều phối KDS
                    </button>
                  </div>
                </div>
              ) : viewMode === 'kanban' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredDisplays.map((disp) => {
                    const counts = getCounts(disp);
                    return (
                      <div
                        key={disp.id}
                        className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col gap-3 shadow-sm hover:shadow-md transition"
                        style={{ borderTopWidth: 4, borderTopColor: disp.color || '#714B67' }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-800 truncate">{disp.name}</div>
                            <div className="text-xs text-slate-500 truncate mt-0.5">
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
                        <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                          <button
                            onClick={() => setKdsOverlayDisplayId(disp.id)}
                            className="flex-1 py-1.5 rounded-lg bg-[#00A09D] text-white text-xs font-semibold hover:opacity-95 flex items-center justify-center gap-1.5"
                          >
                            <Play size={13} />
                            Mở màn hình bếp
                          </button>
                          {canDelete && (
                            <button
                              onClick={async () => {
                                try {
                                  await deleteDoc(doc(db, 'posConfigs', disp.id));
                                  showToast(`Đã xóa màn hình "${disp.name}".`);
                                } catch (err) {
                                  handleFirestoreError(err, OperationType.DELETE, `posConfigs/${disp.id}`);
                                }
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {filteredRegisters.map((reg) => {
                    const counts = getCounts(null, reg.name);
                    return (
                      <div
                        key={`pos-kds-${reg.id}`}
                        className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col gap-3 shadow-sm hover:shadow-md transition"
                        style={{ borderTopWidth: 4, borderTopColor: '#00A09D' }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-800 truncate flex items-center gap-1.5">
                              <ChefHat size={15} className="text-[#00A09D]" />
                              {reg.name}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5 truncate">Điểm bán liên kết KDS</div>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-teal-50 text-[#00A09D] text-[10px] font-semibold shrink-0">
                            Nhà hàng / Bar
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
                        <button
                          onClick={() => setKdsOverlayDisplayId('all')}
                          className="w-full py-1.5 rounded-lg bg-[#714B67] text-white text-xs font-semibold hover:opacity-95 flex items-center justify-center gap-1.5"
                        >
                          <MonitorPlay size={13} />
                          Mở màn hình bếp (KDS)
                        </button>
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
                        <th className="py-2.5 px-4 text-right font-semibold">Mở KDS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDisplays.map((disp) => {
                        const counts = getCounts(disp);
                        return (
                          <tr key={disp.id} className="border-b border-slate-100 hover:bg-slate-50">
                            <td className="py-2.5 px-4 font-semibold text-slate-800">{disp.name}</td>
                            <td className="py-2.5 px-4 text-slate-600">{disp.flagValue ? 'Nhà hàng / Bar' : 'POS'}</td>
                            <td className="py-2.5 px-4 text-slate-600">{disp.secondaryValue || 'Tất cả'}</td>
                            <td className="py-2.5 px-4 text-center font-bold text-amber-600 tabular-nums">{counts.waiting}</td>
                            <td className="py-2.5 px-4 text-center font-bold text-sky-600 tabular-nums">{counts.preparing}</td>
                            <td className="py-2.5 px-4 text-center font-bold text-emerald-600 tabular-nums">{counts.ready}</td>
                            <td className="py-2.5 px-4 text-right">
                              <button
                                onClick={() => setKdsOverlayDisplayId(disp.id)}
                                className="px-2.5 py-1 rounded bg-[#00A09D] text-white font-medium"
                              >
                                Mở KDS
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredRegisters.map((reg) => {
                        const counts = getCounts(null, reg.name);
                        return (
                          <tr key={`pos-kds-row-${reg.id}`} className="border-b border-slate-100 hover:bg-slate-50">
                            <td className="py-2.5 px-4 font-semibold text-slate-800">{reg.name}</td>
                            <td className="py-2.5 px-4 text-[#00A09D] font-medium">POS F&amp;B</td>
                            <td className="py-2.5 px-4 text-slate-600">Tất cả món</td>
                            <td className="py-2.5 px-4 text-center font-bold text-amber-600 tabular-nums">{counts.waiting}</td>
                            <td className="py-2.5 px-4 text-center font-bold text-sky-600 tabular-nums">{counts.preparing}</td>
                            <td className="py-2.5 px-4 text-center font-bold text-emerald-600 tabular-nums">{counts.ready}</td>
                            <td className="py-2.5 px-4 text-right">
                              <button
                                onClick={() => setKdsOverlayDisplayId('all')}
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

              {/* Live Stage Summary Board */}
              {orders.filter((o) => o.status !== 'cancelled' && o.prepStatus !== 'served').length > 0 && (
                <div className="pt-2">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Đơn đang chờ chế biến trực tiếp ({orders.filter((o) => o.status !== 'cancelled' && o.prepStatus !== 'served').length})
                    </h3>
                    <button
                      onClick={() => setKdsOverlayDisplayId('all')}
                      className="text-xs font-semibold text-[#00A09D] hover:underline"
                    >
                      Mở toàn màn hình KDS →
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    {(['waiting', 'preparing', 'ready', 'served'] as const).map((stage) => {
                      const stageOrders = orders.filter(
                        (o) => o.status !== 'cancelled' && o.prepStatus === stage
                      );
                      const meta = POS_PREP_STATUS_META[stage];
                      return (
                        <div key={stage} className="bg-white rounded-xl border border-slate-200 flex flex-col min-h-[220px]">
                          <div
                            className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between"
                            style={{ borderTopWidth: 3, borderTopColor: meta.color, borderTopLeftRadius: 12, borderTopRightRadius: 12 }}
                          >
                            <span className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                              <ChefHat size={15} style={{ color: meta.color }} />
                              {meta.label}
                            </span>
                            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                              {stageOrders.length}
                            </span>
                          </div>
                          <div className="p-3 space-y-2.5 flex-1">
                            {stageOrders.length === 0 ? (
                              <div className="text-xs text-slate-400 text-center py-6">Không có đơn</div>
                            ) : (
                              stageOrders.map((o) => (
                                <div key={o.id} className="rounded-lg border border-slate-200 p-3 bg-slate-50/60 space-y-2">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-slate-800">{o.orderNumber}</span>
                                    <span className="text-[11px] font-medium text-[#714B67]">
                                      {o.tableName || o.presetLabel}
                                    </span>
                                  </div>
                                  <div className="space-y-0.5 text-xs text-slate-700">
                                    {o.items.map((it, idx) => (
                                      <div key={idx} className="flex justify-between gap-2">
                                        <span>
                                          {it.qty}× {it.productName}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                  {meta.next && canEdit && (
                                    <button
                                      onClick={() => handleAdvancePrep(o)}
                                      className="w-full py-1.5 rounded-lg bg-[#00A09D] text-white text-xs font-medium hover:opacity-95"
                                    >
                                      Chuyển → {POS_PREP_STATUS_META[meta.next].label}
                                    </button>
                                  )}
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </>
        );
      })()}

      {/* ==================== CUSTOMERS (Screenshot 9) ==================== */}
      {activeTab === 'customers' && (
        <>
          {renderControlBar('Khách hàng', {
            onNew: () => onNavigateModule('contacts'),
            newLabel: 'Mới',
            chip: (
              <button
                onClick={() => setCustomerInvoiceFilter((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs border ${
                  customerInvoiceFilter
                    ? 'bg-[#714B67]/10 border-[#714B67]/30 text-[#714B67] font-medium'
                    : 'bg-slate-100 border-slate-200 text-slate-500'
                }`}
              >
                Hóa đơn bán hàng {customerInvoiceFilter && <X size={11} />}
              </button>
            ),
            viewButtons: ['list', 'kanban'],
          })}
          <div className="p-5 flex-1 overflow-auto">
            {filteredContacts.length === 0 ? (
              <div className="h-96 flex flex-col items-center justify-center text-center bg-white rounded-xl border border-slate-200">
                <Users size={48} className="text-slate-300 mb-3" />
                <div className="text-base font-bold text-slate-800">
                  Tạo một khách hàng mới trong sổ địa chỉ của bạn
                </div>
                <div className="text-sm text-slate-500 mt-1">
                  Quản lý thông tin khách hàng và lịch sử hóa đơn POS tập trung.
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="py-3 px-4 text-left">Tên</th>
                      <th className="py-3 px-4 text-left">Email</th>
                      <th className="py-3 px-4 text-left">Điện thoại</th>
                      <th className="py-3 px-4 text-left">Hoạt động</th>
                      <th className="py-3 px-4 text-left">Quốc gia</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredContacts.map((c) => (
                      <tr key={c.id} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="py-3 px-4 font-semibold text-slate-800">{c.name}</td>
                        <td className="py-3 px-4 text-slate-600">{c.email || '—'}</td>
                        <td className="py-3 px-4 text-slate-600">{c.phone || '—'}</td>
                        <td className="py-3 px-4 text-slate-500 text-xs">{c.activitySummary || c.parentCompany || 'Khách hàng'}</td>
                        <td className="py-3 px-4 text-slate-600">{c.countryName || 'Việt Nam'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ==================== PRODUCTS (Screenshot 3) ==================== */}
      {activeTab === 'products' && (
        <>
          {renderControlBar('Sản phẩm', {
            onNew: () => setShowProductModal(true),
            newLabel: 'Mới',
            chip: (
              <button
                onClick={() => setPosProductFilter((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs border ${
                  posProductFilter
                    ? 'bg-[#714B67]/10 border-[#714B67]/30 text-[#714B67] font-medium'
                    : 'bg-slate-100 border-slate-200 text-slate-500'
                }`}
              >
                POS {posProductFilter && <X size={11} />}
              </button>
            ),
            viewButtons: ['kanban', 'list'],
          })}
          <div className="p-5 flex-1 overflow-auto">
            {filteredProducts.length === 0 ? (
              <div className="h-80 flex flex-col items-center justify-center text-center bg-white rounded-xl border border-slate-200">
                <Activity size={44} className="text-slate-300 mb-3" />
                <div className="text-base font-bold text-slate-800">Chưa có sản phẩm POS</div>
                <button
                  onClick={() => setShowProductModal(true)}
                  className="mt-3 px-4 py-2 rounded-lg bg-[#714B67] text-white text-xs font-medium"
                >
                  + Thêm sản phẩm POS
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {filteredProducts.map((p) => (
                  <div
                    key={p.id}
                    className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs hover:border-[#00A09D] transition"
                  >
                    <div className="font-semibold text-sm text-slate-800">{p.name}</div>
                    <div className="text-xs font-bold text-[#714B67] mt-1 tabular-nums">
                      {formatVND(p.salePrice)}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      SKU: {p.sku} • Tồn: {p.qtyOnHand}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* ==================== SETTINGS (Screenshot 5) ==================== */}
      {activeTab === 'config_settings' && (
        <>
          {renderControlBar('Cài đặt POS')}
          <div className="p-6 flex-1 overflow-auto max-w-4xl space-y-5">
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5 shadow-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.allowDiscount}
                    onChange={(e) => setSettings((s) => ({ ...s, allowDiscount: e.target.checked }))}
                    className="mt-0.5 accent-[#00A09D] w-4 h-4"
                  />
                  <div>
                    <div className="font-semibold text-slate-800">Cho phép chiết khấu dòng</div>
                    <div className="text-xs text-slate-500">Thu ngân có thể giảm giá theo % trên từng sản phẩm.</div>
                  </div>
                </label>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.allowTips}
                    onChange={(e) => setSettings((s) => ({ ...s, allowTips: e.target.checked }))}
                    className="mt-0.5 accent-[#00A09D] w-4 h-4"
                  />
                  <div>
                    <div className="font-semibold text-slate-800">Tiền tip</div>
                    <div className="text-xs text-slate-500">Nhận tiền boa trực tiếp trên giao diện thanh toán.</div>
                  </div>
                </label>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.autoInvoice}
                    onChange={(e) => setSettings((s) => ({ ...s, autoInvoice: e.target.checked }))}
                    className="mt-0.5 accent-[#00A09D] w-4 h-4"
                  />
                  <div>
                    <div className="font-semibold text-slate-800">Tự động xuất hóa đơn</div>
                    <div className="text-xs text-slate-500">Đồng bộ hóa đơn bán hàng sang phân hệ Kế toán.</div>
                  </div>
                </label>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showKitchenDisplay}
                    onChange={(e) => setSettings((s) => ({ ...s, showKitchenDisplay: e.target.checked }))}
                    className="mt-0.5 accent-[#00A09D] w-4 h-4"
                  />
                  <div>
                    <div className="font-semibold text-slate-800">Màn hình chuẩn bị (KDS)</div>
                    <div className="text-xs text-slate-500">Gửi món tự động đến nhà bếp / quầy bar.</div>
                  </div>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Thuế suất VAT mặc định (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={settings.defaultTaxPercent}
                    onChange={(e) => setSettings((s) => ({ ...s, defaultTaxPercent: Number(e.target.value) || 0 }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#00A09D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Tiêu đề biên lai</label>
                  <input
                    value={settings.receiptHeader}
                    onChange={(e) => setSettings((s) => ({ ...s, receiptHeader: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#00A09D]"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">Chân trang biên lai</label>
                  <input
                    value={settings.receiptFooter}
                    onChange={(e) => setSettings((s) => ({ ...s, receiptFooter: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#00A09D]"
                  />
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  onClick={() => {
                    savePosSettings(settings);
                    showToast('Đã lưu cài đặt POS.');
                  }}
                  className="px-4 py-2 rounded-lg bg-[#714B67] text-white text-sm font-medium hover:opacity-95"
                >
                  Lưu cài đặt
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ==================== REGISTER CREATE MODAL ==================== */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={handleSaveRegister} className="bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                <LayoutGrid size={16} className="text-[#714B67]" />
                Tạo điểm bán hàng POS mới
              </h3>
              <button type="button" onClick={() => setShowRegisterModal(false)} className="text-slate-400 hover:text-slate-700">
                <X size={18} />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tên cửa hàng *</label>
                <input
                  required
                  value={regForm.name}
                  onChange={(e) => setRegForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="VD: ROAR Coffee Quận 1"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#00A09D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Mô hình cửa hàng</label>
                <select
                  value={regForm.shopType}
                  onChange={(e) => setRegForm((f) => ({ ...f, shopType: e.target.value as PosRegisterType }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {POS_SHOP_PRESETS.map((p) => (
                    <option key={p.type} value={p.type}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Mô tả</label>
                <input
                  value={regForm.description}
                  onChange={(e) => setRegForm((f) => ({ ...f, description: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="space-y-1.5 pt-1 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={regForm.hasFloorPlan}
                    onChange={(e) => setRegForm((f) => ({ ...f, hasFloorPlan: e.target.checked }))}
                    className="accent-[#00A09D]"
                  />
                  Sử dụng sơ đồ tầng / bàn
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={regForm.hasKitchenDisplay}
                    onChange={(e) => setRegForm((f) => ({ ...f, hasKitchenDisplay: e.target.checked }))}
                    className="accent-[#00A09D]"
                  />
                  Kết nối màn hình bếp (KDS)
                </label>
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRegisterModal(false)}
                className="px-4 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-1.5 rounded-lg bg-[#714B67] text-white text-xs font-medium"
              >
                Tạo POS
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== CLOSE SESSION MODAL ==================== */}
      {closingSession && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-800">
                Đóng phiên {closingSession.sessionCode}
              </h3>
              <button onClick={() => setClosingSession(null)} className="text-slate-400 hover:text-slate-700">
                <X size={18} />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Tiền mở két</span>
                <span className="font-medium tabular-nums">{formatVND(closingSession.openingBalance)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Doanh thu trong phiên ({closingSession.orderCount} đơn)</span>
                <span className="font-medium tabular-nums">{formatVND(closingSession.totalSales)}</span>
              </div>
              <div className="flex justify-between font-bold text-slate-800 border-t border-slate-200 pt-2">
                <span>Dự kiến cuối ca</span>
                <span className="tabular-nums text-[#714B67]">{formatVND(closingSession.expectedBalance)}</span>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Số tiền thực đếm trong két</label>
                <input
                  type="number"
                  min={0}
                  value={countedCash}
                  onChange={(e) => setCountedCash(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-semibold tabular-nums"
                />
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Chênh lệch</span>
                <span
                  className={`font-bold tabular-nums ${
                    countedCash - closingSession.expectedBalance === 0
                      ? 'text-emerald-600'
                      : 'text-amber-600'
                  }`}
                >
                  {formatVND(countedCash - closingSession.expectedBalance)}
                </span>
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                onClick={() => setClosingSession(null)}
                className="px-4 py-1.5 rounded-lg border border-slate-300 text-xs font-medium"
              >
                Hủy
              </button>
              <button
                disabled={busy}
                onClick={handleCloseSessionConfirm}
                className="px-4 py-1.5 rounded-lg bg-[#714B67] text-white text-xs font-semibold"
              >
                Đóng phiên & Vào sổ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== ORDER DETAIL MODAL ==================== */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt size={16} className="text-[#714B67]" />
                <h3 className="text-sm font-bold text-slate-800">{selectedOrder.orderNumber}</h3>
              </div>
              <button onClick={() => setSelectedOrder(null)} className="text-slate-400 hover:text-slate-700">
                <X size={18} />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 text-slate-600">
                <div>Khách hàng: <strong className="text-slate-800">{selectedOrder.customerName}</strong></div>
                <div>Thu ngân: <strong className="text-slate-800">{selectedOrder.cashierName}</strong></div>
                <div>Phiên: <strong className="text-slate-800">{selectedOrder.sessionCode}</strong></div>
                <div>Thanh toán: <strong className="text-slate-800">{selectedOrder.paymentMethod}</strong></div>
              </div>
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                {selectedOrder.items.map((it, i) => (
                  <div key={i} className="px-3 py-2 flex justify-between">
                    <span>{it.qty}× {it.productName}</span>
                    <span className="font-semibold tabular-nums">{formatVND(it.subtotal)}</span>
                  </div>
                ))}
              </div>
              <div className="flex justify-between text-sm font-bold text-[#714B67] pt-1">
                <span>Tổng cộng</span>
                <span className="tabular-nums">{formatVND(selectedOrder.totalAmount)}</span>
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-between gap-2">
              <div>
                {(canDelete || selectedOrder.ownerId === uid) && (
                  <button
                    onClick={async () => {
                      try {
                        await deleteDoc(doc(db, 'posOrders', selectedOrder.id));
                        setSelectedOrder(null);
                        showToast(`Đã xóa đơn ${selectedOrder.orderNumber}.`);
                      } catch (err) {
                        handleFirestoreError(err, OperationType.DELETE, `posOrders/${selectedOrder.id}`);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 text-xs font-medium"
                  >
                    Xóa
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                {selectedOrder.invoiceStatus !== 'invoiced' && canCreate && (
                  <button
                    disabled={busy}
                    onClick={() => handleCreateInvoiceForOrder(selectedOrder)}
                    className="px-3.5 py-1.5 rounded-lg bg-[#00A09D] text-white text-xs font-medium"
                  >
                    Xuất hóa đơn
                  </button>
                )}
                <button
                  onClick={() => setSelectedOrder(null)}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-300 text-xs font-medium"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== QUICK PRODUCT MODAL ==================== */}
      {showProductModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={handleSaveProduct} className="bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-800">Thêm sản phẩm POS</h3>
              <button type="button" onClick={() => setShowProductModal(false)} className="text-slate-400 hover:text-slate-700">
                <X size={18} />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tên sản phẩm *</label>
                <input
                  required
                  value={prodForm.name}
                  onChange={(e) => setProdForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">SKU</label>
                  <input
                    value={prodForm.sku}
                    onChange={(e) => setProdForm((f) => ({ ...f, sku: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Giá bán (VNĐ)</label>
                  <input
                    type="number"
                    min={0}
                    value={prodForm.salePrice}
                    onChange={(e) => setProdForm((f) => ({ ...f, salePrice: Number(e.target.value) || 0 }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowProductModal(false)}
                className="px-4 py-1.5 rounded-lg border border-slate-300 text-xs font-medium"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-1.5 rounded-lg bg-[#714B67] text-white text-xs font-medium"
              >
                Lưu sản phẩm
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== LIVE POS TERMINAL ==================== */}
      {terminalState && (
        <PosTerminalModal
          register={terminalState.register}
          session={terminalState.session}
          uid={uid}
          cashierName={userDisplayName || 'Thu ngân'}
          products={products}
          contacts={contacts}
          configs={configs}
          existingOrdersCount={orders.length}
          settings={settings}
          onClose={() => setTerminalState(null)}
          onOrderSaved={(msg) => showToast(msg)}
        />
      )}

      {/* ==================== FULLSCREEN KDS OVERLAY ==================== */}
      {kdsOverlayDisplayId !== null && (
        <KitchenDisplayBoard
          orders={orders}
          prepDisplays={filterConfigsByType(configs, 'prep_display')}
          prepStages={filterConfigsByType(configs, 'prep_stage')}
          initialDisplayId={kdsOverlayDisplayId}
          canEdit={canEdit}
          fullscreenOverlay
          onClose={() => setKdsOverlayDisplayId(null)}
          onNotify={(msg) => showToast(msg)}
        />
      )}
    </div>
  );
};
