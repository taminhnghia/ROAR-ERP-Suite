import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Activity,
  BarChart3,
  Calendar,
  CheckCircle2,
  Columns3,
  Filter,
  List,
  Package,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  Sparkles,
  Table2,
  Trash2,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import {
  Contact,
  Product,
  RentalCategory,
  RentalDurationUnit,
  RentalInvoiceStatus,
  RentalOrder,
  RentalOrderStatus,
  RoleDefinition,
  SalesOrderItem,
  SalesQuotationTemplate,
} from '../../types/erp';
import { formatVND, plusDaysISO, sanitizeId, todayISO } from '../../utils/format';
import { RentalAnalytics } from './rental/RentalAnalytics';
import {
  addDaysISO,
  buildDemoRentalOrders,
  computeLateFee,
  DEFAULT_RENTAL_CATEGORY_PRESETS,
  diffDaysISO,
  DURATION_UNIT_LABELS,
  formatShortDateVi,
  isRentalLate,
  loadRentalSettings,
  RENTAL_INVOICE_STATUS_META,
  RENTAL_STATUS_META,
  RentalSettings,
  saveRentalSettings,
} from './rental/rentalDefaults';
import { RentalScheduleGantt } from './rental/RentalScheduleGantt';

interface RentalModuleProps {
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  uid: string;
  userDisplayName: string;
  isAdmin: boolean;
  role: RoleDefinition;
  rentalOrders: RentalOrder[];
  rentalCategories: RentalCategory[];
  products: Product[];
  contacts: Contact[];
  templates: SalesQuotationTemplate[];
  onNavigateModule: (moduleId: string, tab?: string) => void;
}

type OrderViewMode = 'list' | 'kanban' | 'calendar' | 'pivot' | 'activity';
type KpiFilterKey = 'all' | 'today' | 'pickups' | 'returns' | 'late' | 'to_confirm' | 'to_invoice';

const EMPTY_ORDER_FORM = {
  orderNumber: '',
  customerName: '',
  customerEmail: '',
  customerPhone: '',
  salespersonName: '',
  productId: '',
  productName: '',
  quantity: 1,
  pickupDate: todayISO(),
  returnDate: plusDaysISO(3),
  actualReturnDate: '',
  durationUnit: 'day' as RentalDurationUnit,
  durationCount: 3,
  unitPrice: 500000,
  depositAmount: 450000,
  lateFee: 0,
  totalAmount: 1500000,
  status: 'draft' as RentalOrderStatus,
  invoiceStatus: 'nothing' as RentalInvoiceStatus,
  templateName: '',
  notes: '',
  items: [] as SalesOrderItem[],
};

export const RentalModule: React.FC<RentalModuleProps> = ({
  activeTab,
  onSelectTab,
  uid,
  userDisplayName,
  isAdmin,
  role,
  rentalOrders,
  rentalCategories,
  products,
  contacts,
  templates,
  onNavigateModule,
}) => {
  const today = todayISO();
  const canCreate = isAdmin || role.salesCreate || role.salesEdit;
  const canDelete = isAdmin || role.salesDelete;

  const [viewMode, setViewMode] = useState<OrderViewMode>('list');
  const [productViewMode, setProductViewMode] = useState<'kanban' | 'list'>('kanban');
  const [customerViewMode, setCustomerViewMode] = useState<'list' | 'kanban'>('list');
  const [search, setSearch] = useState('');
  const [filterChipActive, setFilterChipActive] = useState(true);
  const [kpiFilter, setKpiFilter] = useState<KpiFilterKey>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Settings
  const [settings, setSettings] = useState<RentalSettings>(() => loadRentalSettings());

  // Order modal
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...EMPTY_ORDER_FORM });

  // Category modal
  const [showCatModal, setShowCatModal] = useState(false);
  const [catName, setCatName] = useState('');
  const [catParent, setCatParent] = useState('');
  const [catDesc, setCatDesc] = useState('');

  // Rental Product modal
  const [showProductModal, setShowProductModal] = useState(false);
  const [prodName, setProdName] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodPrice, setProdPrice] = useState(500000);
  const [prodQty, setProdQty] = useState(4);

  // Quotation Template modal
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplValidityDays, setTplValidityDays] = useState(14);
  const [tplNotes, setTplNotes] = useState('');

  useEffect(() => {
    setFilterChipActive(true);
    setKpiFilter('all');
    setSelectedIds([]);
    setSearch('');
    setFeedback(null);
  }, [activeTab]);

  // 6 KPI counts matching Screenshots 1 & 2
  const kpiCounts = useMemo(() => {
    const active = rentalOrders.filter((o) => o.status !== 'cancelled');
    return {
      today: active.filter(
        (o) => o.pickupDate === today || o.returnDate === today
      ).length,
      pickups: active.filter((o) => o.status === 'reserved').length,
      returns: active.filter((o) => o.status === 'picked_up').length,
      late: active.filter((o) => isRentalLate(o, today)).length,
      to_confirm: active.filter((o) => o.status === 'draft' || o.status === 'sent').length,
      to_invoice: active.filter((o) => o.invoiceStatus === 'to_invoice').length,
    };
  }, [rentalOrders, today]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rentalOrders.filter((o) => {
      if (kpiFilter === 'today' && o.pickupDate !== today && o.returnDate !== today) return false;
      if (kpiFilter === 'pickups' && o.status !== 'reserved') return false;
      if (kpiFilter === 'returns' && o.status !== 'picked_up') return false;
      if (kpiFilter === 'late' && !isRentalLate(o, today)) return false;
      if (kpiFilter === 'to_confirm' && o.status !== 'draft' && o.status !== 'sent') return false;
      if (kpiFilter === 'to_invoice' && o.invoiceStatus !== 'to_invoice') return false;

      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.productName.toLowerCase().includes(q) ||
        o.salespersonName.toLowerCase().includes(q)
      );
    });
  }, [rentalOrders, kpiFilter, search, today]);

  const computeEstimatedTotal = (
    unitPrice: number,
    qty: number,
    pickupDate: string,
    returnDate: string,
    durationUnit: RentalDurationUnit,
    durationCount: number
  ) => {
    if (durationUnit === 'day') {
      const days = diffDaysISO(pickupDate, returnDate);
      return Math.round(unitPrice * qty * days);
    }
    return Math.round(unitPrice * qty * Math.max(1, durationCount));
  };

  const openNewOrder = (presetProductName = '', presetProductId = '', presetPickupDate = today) => {
    const seq = String(rentalOrders.length + 1).padStart(4, '0');
    const matchedProd = products.find((p) => p.id === presetProductId || (presetProductName && p.name === presetProductName));
    const unitPrice = matchedProd?.salePrice || 500000;
    const returnDate = addDaysISO(presetPickupDate, 3);
    const total = computeEstimatedTotal(unitPrice, 1, presetPickupDate, returnDate, 'day', 3);
    const deposit = Math.round((total * settings.defaultDepositPercent) / 100);
    setEditingOrderId(null);
    setForm({
      ...EMPTY_ORDER_FORM,
      orderNumber: `RNT${seq}`,
      salespersonName: userDisplayName || 'Quản trị viên',
      productId: matchedProd?.id || presetProductId || '',
      productName: matchedProd?.name || presetProductName || '',
      pickupDate: presetPickupDate,
      returnDate,
      durationUnit: settings.defaultDurationUnit,
      durationCount: 3,
      unitPrice,
      depositAmount: deposit,
      totalAmount: total,
      status: 'draft',
      invoiceStatus: 'nothing',
    });
    setShowOrderModal(true);
  };

  const openEditOrder = (order: RentalOrder) => {
    setEditingOrderId(order.id);
    setForm({
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      customerEmail: order.customerEmail,
      customerPhone: order.customerPhone,
      salespersonName: order.salespersonName,
      productId: order.productId,
      productName: order.productName,
      quantity: order.quantity,
      pickupDate: order.pickupDate,
      returnDate: order.returnDate,
      actualReturnDate: order.actualReturnDate,
      durationUnit: order.durationUnit,
      durationCount: order.durationCount,
      unitPrice: order.unitPrice,
      depositAmount: order.depositAmount,
      lateFee: order.lateFee,
      totalAmount: order.totalAmount,
      status: order.status,
      invoiceStatus: order.invoiceStatus,
      templateName: order.templateName,
      notes: order.notes,
      items: order.items || [],
    });
    setShowOrderModal(true);
  };

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.orderNumber.trim() || !form.customerName.trim()) return;
    const qty = Math.max(1, Number(form.quantity) || 1);
    const unitPrice = Math.max(0, Number(form.unitPrice) || 0);
    const durationCount =
      form.durationUnit === 'day'
        ? diffDaysISO(form.pickupDate, form.returnDate)
        : Math.max(1, Number(form.durationCount) || 1);
    const totalAmount = computeEstimatedTotal(
      unitPrice,
      qty,
      form.pickupDate,
      form.returnDate,
      form.durationUnit,
      durationCount
    );
    const payload = {
      orderNumber: form.orderNumber.trim().slice(0, 40),
      customerName: form.customerName.trim().slice(0, 120),
      customerEmail: form.customerEmail.trim().slice(0, 160),
      customerPhone: form.customerPhone.trim().slice(0, 30),
      salespersonName: (form.salespersonName || userDisplayName).trim().slice(0, 120),
      productId: form.productId.slice(0, 128),
      productName: form.productName.trim().slice(0, 120),
      quantity: qty,
      pickupDate: form.pickupDate.slice(0, 20),
      returnDate: form.returnDate.slice(0, 20),
      actualReturnDate: form.actualReturnDate.slice(0, 20),
      durationUnit: form.durationUnit,
      durationCount,
      unitPrice,
      depositAmount: Math.max(0, Number(form.depositAmount) || 0),
      lateFee: Math.max(0, Number(form.lateFee) || 0),
      totalAmount,
      status: form.status,
      invoiceStatus: form.invoiceStatus,
      templateName: form.templateName.trim().slice(0, 120),
      notes: form.notes.trim().slice(0, 500),
      items: (form.items.length > 0
        ? form.items
        : form.productName.trim()
        ? [
            {
              productId: form.productId.slice(0, 128),
              productName: `${form.productName.trim()} (${durationCount} ${DURATION_UNIT_LABELS[form.durationUnit]})`.slice(0, 120),
              qty,
              unitPrice: Math.round(totalAmount / qty),
              subtotal: totalAmount,
            },
          ]
        : []
      ).slice(0, 20),
      scope: 'company' as const,
    };

    setBusy(true);
    try {
      if (editingOrderId) {
        await updateDoc(doc(db, 'rentalOrders', editingOrderId), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        setFeedback(`Đã cập nhật đơn cho thuê ${payload.orderNumber}.`);
      } else {
        await setDoc(doc(db, 'rentalOrders', sanitizeId('rnt')), {
          ...payload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setFeedback(`Đã tạo đơn cho thuê ${payload.orderNumber}.`);
      }
      setShowOrderModal(false);
    } catch (err) {
      handleFirestoreError(
        err,
        editingOrderId ? OperationType.UPDATE : OperationType.CREATE,
        editingOrderId ? `rentalOrders/${editingOrderId}` : 'rentalOrders'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleOrderTransition = async (
    order: RentalOrder,
    nextStatus: RentalOrderStatus,
    extra: Record<string, unknown> = {},
    toastMsg?: string
  ) => {
    setBusy(true);
    try {
      await updateDoc(doc(db, 'rentalOrders', order.id), {
        status: nextStatus,
        ...extra,
        updatedAt: serverTimestamp(),
      });
      setFeedback(toastMsg || `Đã cập nhật ${order.orderNumber} sang "${RENTAL_STATUS_META[nextStatus].label}".`);
      setShowOrderModal(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rentalOrders/${order.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleReturnEquipment = async (order: RentalOrder) => {
    const actualDate = todayISO();
    const fee = settings.autoLateFee
      ? computeLateFee(order, actualDate, settings.lateFeePerDayPercent)
      : 0;
    await handleOrderTransition(
      order,
      'returned',
      {
        actualReturnDate: actualDate,
        lateFee: fee,
        invoiceStatus: order.invoiceStatus === 'invoiced' ? 'invoiced' : 'to_invoice',
      },
      fee > 0
        ? `Đã nhận trả ${order.orderNumber} (tính phí trễ hạn ${formatVND(fee)}).`
        : `Đã nhận trả đầy đủ thiết bị cho đơn ${order.orderNumber}.`
    );
  };

  const handleCreateInvoice = async (order: RentalOrder) => {
    setBusy(true);
    try {
      const untaxed = Math.round(order.totalAmount + order.lateFee);
      const tax = Math.round(untaxed * 0.1);
      await setDoc(doc(db, 'invoices', sanitizeId('inv')), {
        invoiceNumber: `INV-${order.orderNumber}`,
        type: 'customer_invoice',
        partnerName: order.customerName,
        sourceOrderNumber: order.orderNumber,
        invoiceDate: todayISO(),
        dueDate: plusDaysISO(15),
        untaxedAmount: untaxed,
        taxAmount: tax,
        totalAmount: untaxed + tax,
        amountPaid: 0,
        status: 'draft',
        paymentMethod: 'bank',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'rentalOrders', order.id), {
        invoiceStatus: 'invoiced',
        updatedAt: serverTimestamp(),
      });
      setFeedback(`Đã xuất hóa đơn nháp INV-${order.orderNumber} sang phân hệ Kế toán.`);
      setShowOrderModal(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'invoices');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteOrder = async (order: RentalOrder) => {
    if (!canDelete && order.ownerId !== uid) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'rentalOrders', order.id));
      setShowOrderModal(false);
      setFeedback(`Đã xóa đơn cho thuê ${order.orderNumber}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `rentalOrders/${order.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSeedDemo = async () => {
    if (!canCreate) return;
    setBusy(true);
    try {
      if (rentalOrders.length === 0) {
        const demos = buildDemoRentalOrders(userDisplayName);
        for (const d of demos) {
          await setDoc(doc(db, 'rentalOrders', sanitizeId('rnt')), {
            ...d,
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      if (rentalCategories.length === 0) {
        for (const c of DEFAULT_RENTAL_CATEGORY_PRESETS) {
          await setDoc(doc(db, 'rentalCategories', sanitizeId('rcat')), {
            ...c,
            scope: 'company',
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      setFeedback('Đã khởi tạo dữ liệu mẫu cho phân hệ Cho thuê.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'rentalOrders');
    } finally {
      setBusy(false);
    }
  };

  const handleSeedCategories = async () => {
    setBusy(true);
    try {
      for (const c of DEFAULT_RENTAL_CATEGORY_PRESETS) {
        await setDoc(doc(db, 'rentalCategories', sanitizeId('rcat')), {
          ...c,
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setFeedback('Đã khởi tạo 7 danh mục sản phẩm mặc định.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'rentalCategories');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'rentalCategories', sanitizeId('rcat')), {
        name: catName.trim().slice(0, 120),
        parentName: catParent.trim().slice(0, 120),
        description: catDesc.trim().slice(0, 300),
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowCatModal(false);
      setCatName('');
      setCatParent('');
      setCatDesc('');
      setFeedback('Đã thêm danh mục mới.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'rentalCategories');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRentalProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim()) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'products', sanitizeId('prd')), {
        sku: (prodSku || `RNT-${Date.now().toString().slice(-4)}`).slice(0, 40),
        name: prodName.trim().slice(0, 120),
        category: 'Cho thuê',
        unit: 'Thiết bị',
        costPrice: 0,
        salePrice: Math.max(0, Number(prodPrice) || 0),
        qtyOnHand: Math.max(0, Number(prodQty) || 0),
        qtyReserved: 0,
        minStock: 1,
        warehouse: 'Kho cho thuê',
        status: 'active',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowProductModal(false);
      setProdName('');
      setProdSku('');
      setFeedback('Đã tạo sản phẩm cho thuê mới.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'products');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim()) return;
    setBusy(true);
    try {
      await addDoc(collection(db, 'salesQuotationTemplates'), {
        name: tplName.trim().slice(0, 120),
        templateType: 'quotation',
        validityDays: Math.max(0, Math.min(365, Number(tplValidityDays) || 14)),
        onlineSignature: true,
        onlinePayment: true,
        notes: tplNotes.trim().slice(0, 500),
        items: [],
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowTemplateModal(false);
      setTplName('');
      setTplNotes('');
      setFeedback('Đã tạo mẫu báo giá cho thuê mới.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'salesQuotationTemplates');
    } finally {
      setBusy(false);
    }
  };

  const renderEmptyDoc = (
    title: string,
    description: string,
    ctaLabel?: string,
    onCta?: () => void
  ) => (
    <div className="py-16 px-6 flex flex-col items-center justify-center text-center">
      <div className="relative w-20 h-20 rounded-full bg-slate-100 flex items-center justify-center mb-5">
        <div className="w-12 h-14 bg-white border border-slate-300 rounded-md shadow-xs flex flex-col items-center justify-center gap-1.5">
          <div className="flex gap-2">
            <span className="w-1 h-1 rounded-full bg-slate-500" />
            <span className="w-1 h-1 rounded-full bg-slate-500" />
          </div>
          <div className="w-5 h-1.5 border-b-2 border-slate-500 rounded-b-full" />
          <div className="w-7 h-0.5 bg-slate-200 rounded mt-1" />
          <div className="w-7 h-0.5 bg-slate-200 rounded" />
        </div>
        <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#714B67]/15 flex items-center justify-center">
          <Sparkles className="w-3.5 h-3.5 text-[#714B67]" />
        </span>
      </div>
      <h3 className="text-base font-bold text-slate-900">{title}</h3>
      <p className="text-xs sm:text-sm text-slate-500 mt-1.5 max-w-lg leading-relaxed">{description}</p>
      {ctaLabel && onCta && (
        <button
          type="button"
          onClick={onCta}
          className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          {ctaLabel}
        </button>
      )}
    </div>
  );

  // Order Modal Renderer
  const renderOrderModal = () => {
    if (!showOrderModal) return null;
    const editingOrder = editingOrderId ? rentalOrders.find((o) => o.id === editingOrderId) : null;
    const estTotal = computeEstimatedTotal(
      form.unitPrice,
      form.quantity,
      form.pickupDate,
      form.returnDate,
      form.durationUnit,
      form.durationCount
    );

    return (
      <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {editingOrderId ? `Đơn cho thuê ${form.orderNumber}` : 'Tạo đơn cho thuê mới'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Lên lịch giao/trả thiết bị, đặt cọc và tự động tính phí trễ hạn
              </p>
            </div>
            <button type="button" onClick={() => setShowOrderModal(false)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>

          {editingOrder && (
            <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {(editingOrder.status === 'draft' || editingOrder.status === 'sent') && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleOrderTransition(editingOrder, 'reserved', { invoiceStatus: 'to_invoice' })}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#714B67] rounded-lg cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Xác nhận đặt thuê
                  </button>
                )}
                {editingOrder.status === 'reserved' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleOrderTransition(editingOrder, 'picked_up')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-amber-600 rounded-lg cursor-pointer"
                  >
                    <Truck className="w-3.5 h-3.5" /> Giao thiết bị (Pickup)
                  </button>
                )}
                {editingOrder.status === 'picked_up' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleReturnEquipment(editingOrder)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Nhận trả thiết bị
                  </button>
                )}
                {editingOrder.status !== 'draft' && editingOrder.status !== 'cancelled' && editingOrder.invoiceStatus !== 'invoiced' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleCreateInvoice(editingOrder)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#00A09D] rounded-lg cursor-pointer"
                  >
                    <Receipt className="w-3.5 h-3.5" /> Xuất hóa đơn
                  </button>
                )}
                {editingOrder.status !== 'returned' && editingOrder.status !== 'cancelled' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleOrderTransition(editingOrder, 'cancelled', { invoiceStatus: 'nothing' })}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Hủy đơn
                  </button>
                )}
              </div>
              <span className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-semibold border ${RENTAL_STATUS_META[editingOrder.status].badgeClass}`}>
                {RENTAL_STATUS_META[editingOrder.status].label}
              </span>
            </div>
          )}

          <form onSubmit={handleSaveOrder} className="overflow-y-auto p-6 space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Mã đơn hàng *</label>
                <input required value={form.orderNumber} onChange={(e) => setForm({ ...form, orderNumber: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Khách hàng *</label>
                <input
                  required
                  list="rental-contacts-list"
                  value={form.customerName}
                  onChange={(e) => {
                    const c = contacts.find((x) => x.name === e.target.value);
                    setForm({
                      ...form,
                      customerName: e.target.value,
                      customerEmail: c?.email || form.customerEmail,
                      customerPhone: c?.phone || form.customerPhone,
                    });
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
                <datalist id="rental-contacts-list">
                  {contacts.map((c) => <option key={c.id} value={c.name} />)}
                </datalist>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Email</label>
                <input type="email" value={form.customerEmail} onChange={(e) => setForm({ ...form, customerEmail: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Điện thoại</label>
                <input value={form.customerPhone} onChange={(e) => setForm({ ...form, customerPhone: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Sản phẩm / Thiết bị thuê *</label>
                <input
                  required
                  list="rental-products-list"
                  value={form.productName}
                  onChange={(e) => {
                    const p = products.find((x) => x.name === e.target.value);
                    setForm({
                      ...form,
                      productId: p?.id || '',
                      productName: e.target.value,
                      unitPrice: p?.salePrice || form.unitPrice,
                    });
                  }}
                  placeholder="VD: Máy chiếu 4K, Máy pha cà phê..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
                <datalist id="rental-products-list">
                  {products.map((p) => <option key={p.id} value={p.name} />)}
                </datalist>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Số lượng</label>
                  <input type="number" min={1} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Math.max(1, Number(e.target.value) || 1) })} className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Đơn vị kỳ</label>
                  <select value={form.durationUnit} onChange={(e) => setForm({ ...form, durationUnit: e.target.value as RentalDurationUnit })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
                    <option value="hour">giờ</option>
                    <option value="day">ngày</option>
                    <option value="week">tuần</option>
                    <option value="month">tháng</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Ngày nhận (Pick up Date)</label>
                <input type="date" value={form.pickupDate} onChange={(e) => setForm({ ...form, pickupDate: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Ngày trả dự kiến</label>
                <input type="date" value={form.returnDate} onChange={(e) => setForm({ ...form, returnDate: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">{`Đơn giá / ${DURATION_UNIT_LABELS[form.durationUnit]} (VND)`}</label>
                <input type="number" min={0} value={form.unitPrice} onChange={(e) => setForm({ ...form, unitPrice: Math.max(0, Number(e.target.value) || 0) })} className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums" />
                <p className="text-[11px] text-teal-700 mt-1">
                  Tạm tính: <strong className="tabular-nums">{formatVND(estTotal)}</strong>
                </p>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tiền đặt cọc (VND)</label>
                <input type="number" min={0} value={form.depositAmount} onChange={(e) => setForm({ ...form, depositAmount: Math.max(0, Number(e.target.value) || 0) })} className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Trạng thái</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as RentalOrderStatus })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
                  {(Object.keys(RENTAL_STATUS_META) as RentalOrderStatus[]).map((k) => (
                    <option key={k} value={k}>{RENTAL_STATUS_META[k].label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Trạng thái hóa đơn</label>
                <select value={form.invoiceStatus} onChange={(e) => setForm({ ...form, invoiceStatus: e.target.value as RentalInvoiceStatus })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
                  {(Object.keys(RENTAL_INVOICE_STATUS_META) as RentalInvoiceStatus[]).map((k) => (
                    <option key={k} value={k}>{RENTAL_INVOICE_STATUS_META[k].label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">Ghi chú bàn giao / thiết bị kèm theo</label>
              <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200">
              <div>
                {editingOrder && (canDelete || editingOrder.ownerId === uid) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDeleteOrder(editingOrder)}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Xóa
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setShowOrderModal(false)} className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer">Hủy</button>
                <button type="submit" disabled={busy} className="px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer disabled:opacity-60">
                  {busy ? 'Đang lưu...' : 'Lưu'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    );
  };

  // ========== SCHEDULE (GANTT) TAB ==========
  if (activeTab === 'schedule') {
    return (
      <>
        <RentalScheduleGantt
          orders={rentalOrders}
          products={products}
          canCreate={canCreate}
          onOpenOrder={openEditOrder}
          onCreateAt={(prodName, prodId, date) => openNewOrder(prodName, prodId, date)}
        />
        {renderOrderModal()}
      </>
    );
  }

  // ========== REPORTING TAB ==========
  if (activeTab === 'reporting') {
    return (
      <>
        <RentalAnalytics
          orders={rentalOrders}
          canCreate={canCreate}
          onCreateNew={() => openNewOrder()}
        />
        {renderOrderModal()}
      </>
    );
  }

  // ========== CUSTOMERS TAB (Screenshot 9) ==========
  if (activeTab === 'customers') {
    const filteredContacts = contacts.filter((c) => {
      const q = search.trim().toLowerCase();
      return !q || c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q);
    });
    return (
      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => onNavigateModule('contacts')} className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] rounded-lg cursor-pointer">Mới</button>
            <h1 className="text-lg font-bold text-slate-900">Khách hàng</h1>
          </div>
          <div className="flex-1 max-w-md flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-lg">
            <Search className="w-4 h-4 text-slate-400" />
            {filterChipActive && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#714B67]/10 text-[#714B67] text-[11px] font-medium whitespace-nowrap">
                Hóa đơn bán hàng
                <button type="button" onClick={() => setFilterChipActive(false)} className="cursor-pointer"><X className="w-3 h-3" /></button>
              </span>
            )}
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm kiếm..." className="flex-1 text-xs outline-none bg-transparent" />
          </div>
          <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg p-0.5">
            <button type="button" onClick={() => setCustomerViewMode('list')} className={`p-1.5 rounded-md cursor-pointer ${customerViewMode === 'list' ? 'bg-teal-50 text-teal-700' : 'text-slate-500'}`}><List className="w-4 h-4" /></button>
            <button type="button" onClick={() => setCustomerViewMode('kanban')} className={`p-1.5 rounded-md cursor-pointer ${customerViewMode === 'kanban' ? 'bg-teal-50 text-teal-700' : 'text-slate-500'}`}><Columns3 className="w-4 h-4" /></button>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filteredContacts.length === 0 ? (
            renderEmptyDoc(
              'Tạo một khách hàng mới trong sổ địa chỉ của bạn',
              'ROAR ERP giúp bạn dễ dàng theo dõi tất cả hoạt động cho thuê và hóa đơn liên quan đến khách hàng.',
              'Mở danh bạ Liên hệ',
              () => onNavigateModule('contacts')
            )
          ) : customerViewMode === 'kanban' ? (
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredContacts.map((c) => (
                <div key={c.id} className="p-4 border border-slate-200 rounded-xl">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="w-9 h-9 rounded-lg flex items-center justify-center text-white font-bold text-sm" style={{ backgroundColor: c.avatarColor || '#714B67' }}>
                      {c.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">{c.name}</div>
                      <div className="text-xs text-slate-500 truncate">{c.email || '—'}</div>
                    </div>
                  </div>
                  <div className="text-xs text-slate-600 flex justify-between pt-2 border-t border-slate-100">
                    <span>{c.phone || '—'}</span>
                    <span>{c.countryName || 'Việt Nam'}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                    <th className="py-3 px-4 font-medium">Tên</th>
                    <th className="py-3 px-4 font-medium">Email</th>
                    <th className="py-3 px-4 font-medium">Điện thoại</th>
                    <th className="py-3 px-4 font-medium">Hoạt động</th>
                    <th className="py-3 px-4 font-medium">Quốc gia</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredContacts.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-semibold text-slate-900">{c.name}</td>
                      <td className="py-3 px-4 text-slate-600">{c.email || '—'}</td>
                      <td className="py-3 px-4 text-slate-600">{c.phone || '—'}</td>
                      <td className="py-3 px-4 text-slate-500">{c.activitySummary || '—'}</td>
                      <td className="py-3 px-4 text-slate-600">{c.countryName || 'Việt Nam'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ========== PRODUCTS TAB (Screenshot 4) ==========
  if (activeTab === 'products') {
    const rentalProducts = products.filter((p) => {
      const matchesCat =
        !filterChipActive ||
        p.category.toLowerCase().includes('cho thuê') ||
        p.name.toLowerCase().includes('thuê') ||
        p.warehouse.toLowerCase().includes('cho thuê');
      const q = search.trim().toLowerCase();
      return matchesCat && (!q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q));
    });

    return (
      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {canCreate && (
              <button type="button" onClick={() => setShowProductModal(true)} className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] rounded-lg cursor-pointer">Mới</button>
            )}
            <h1 className="text-lg font-bold text-slate-900">Sản phẩm</h1>
          </div>
          <div className="flex-1 max-w-md flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-lg">
            <Search className="w-4 h-4 text-slate-400" />
            {filterChipActive && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#714B67]/10 text-[#714B67] text-[11px] font-medium whitespace-nowrap">
                Cho thuê
                <button type="button" onClick={() => setFilterChipActive(false)} className="cursor-pointer"><X className="w-3 h-3" /></button>
              </span>
            )}
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm kiếm..." className="flex-1 text-xs outline-none bg-transparent" />
          </div>
          <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg p-0.5">
            <button type="button" onClick={() => setProductViewMode('kanban')} className={`p-1.5 rounded-md cursor-pointer ${productViewMode === 'kanban' ? 'bg-teal-50 text-teal-700' : 'text-slate-500'}`}><Columns3 className="w-4 h-4" /></button>
            <button type="button" onClick={() => setProductViewMode('list')} className={`p-1.5 rounded-md cursor-pointer ${productViewMode === 'list' ? 'bg-teal-50 text-teal-700' : 'text-slate-500'}`}><List className="w-4 h-4" /></button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {rentalProducts.length === 0 ? (
            renderEmptyDoc(
              'Tạo một sản phẩm cho thuê mới!',
              'Bạn cũng có thể tạo thêm sản phẩm hoặc dịch vụ để bán bằng cách chọn *Có thể bán* trong biểu mẫu sản phẩm (vd: bảo hiểm).',
              canCreate ? 'Tạo sản phẩm cho thuê' : undefined,
              () => setShowProductModal(true)
            )
          ) : productViewMode === 'kanban' ? (
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {rentalProducts.map((p) => (
                <div key={p.id} className="border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{p.name}</div>
                    <div className="text-xs font-semibold text-teal-700 mt-1 tabular-nums">{`${formatVND(p.salePrice)} / ngày`}</div>
                    <div className="text-[11px] text-slate-500 mt-1">{`Sẵn có: ${p.qtyOnHand} ${p.unit}`}</div>
                  </div>
                  <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                    <Package className="w-6 h-6 text-slate-500" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-3 px-4 font-medium">SKU</th>
                  <th className="py-3 px-4 font-medium">Tên sản phẩm</th>
                  <th className="py-3 px-4 font-medium text-right">Đơn giá thuê</th>
                  <th className="py-3 px-4 font-medium text-right">Tồn khả dụng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rentalProducts.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-slate-600">{p.sku}</td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{p.name}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{formatVND(p.salePrice)}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{p.qtyOnHand}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {showProductModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <form onSubmit={handleCreateRentalProduct} className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4 text-xs">
              <h3 className="text-base font-bold text-slate-900">Tạo sản phẩm cho thuê mới</h3>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tên thiết bị *</label>
                <input required value={prodName} onChange={(e) => setProdName(e.target.value)} placeholder="VD: Máy chiếu 4K Epson" className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">SKU</label>
                  <input value={prodSku} onChange={(e) => setProdSku(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Giá / ngày</label>
                  <input type="number" min={0} value={prodPrice} onChange={(e) => setProdPrice(Number(e.target.value) || 0)} className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">SL tồn</label>
                  <input type="number" min={0} value={prodQty} onChange={(e) => setProdQty(Number(e.target.value) || 0)} className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowProductModal(false)} className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold cursor-pointer">Hủy</button>
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#714B67] text-white font-semibold cursor-pointer">Lưu</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // ========== CATEGORIES TAB (Screenshot 5) ==========
  if (activeTab === 'categories') {
    const list =
      rentalCategories.length > 0
        ? rentalCategories
        : DEFAULT_RENTAL_CATEGORY_PRESETS.map((c, i) => ({ ...c, id: `preview_${i}`, scope: 'company' as const, ownerId: '' }));
    const filteredCats = list.filter((c) =>
      !search.trim() || c.name.toLowerCase().includes(search.trim().toLowerCase())
    );
    return (
      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {canCreate && (
              <button type="button" onClick={() => setShowCatModal(true)} className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] rounded-lg cursor-pointer">Mới</button>
            )}
            <h1 className="text-lg font-bold text-slate-900">Danh mục</h1>
          </div>
          <div className="flex-1 max-w-md flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-lg">
            <Search className="w-4 h-4 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm kiếm..." className="flex-1 text-xs outline-none bg-transparent" />
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="tabular-nums">{`1-${filteredCats.length} / ${filteredCats.length}`}</span>
            {canCreate && rentalCategories.length === 0 && (
              <button type="button" disabled={busy} onClick={handleSeedCategories} className="px-3 py-1.5 text-xs font-semibold text-[#00A09D] bg-teal-50 border border-teal-200 rounded-lg cursor-pointer">
                Lưu 7 danh mục mặc định
              </button>
            )}
          </div>
        </div>
        {feedback && (
          <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center justify-between">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
          </div>
        )}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="py-3 px-4 font-medium">Danh mục sản phẩm</th>
                <th className="py-3 px-4 font-medium w-16" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCats.map((c) => {
                const isPreview = c.id.startsWith('preview_');
                return (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-medium text-slate-800">
                      {c.name}
                      {isPreview && <span className="ml-2 text-[10px] text-slate-400">(mẫu)</span>}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {!isPreview && canDelete && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteDoc(doc(db, 'rentalCategories', c.id));
                            setFeedback(`Đã xóa danh mục "${c.name}".`);
                          }}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {showCatModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <form onSubmit={handleCreateCategory} className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4 text-xs">
              <h3 className="text-base font-bold text-slate-900">Tạo danh mục sản phẩm</h3>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tên danh mục *</label>
                <input required value={catName} onChange={(e) => setCatName(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Danh mục cha</label>
                <input value={catParent} onChange={(e) => setCatParent(e.target.value)} placeholder="VD: Dịch vụ" className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Mô tả</label>
                <textarea rows={2} value={catDesc} onChange={(e) => setCatDesc(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCatModal(false)} className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold cursor-pointer">Hủy</button>
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#714B67] text-white font-semibold cursor-pointer">Lưu</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // ========== CONFIG: SETTINGS ==========
  if (activeTab === 'config_settings') {
    const updateSetting = <K extends keyof RentalSettings>(key: K, val: RentalSettings[K]) => {
      const next = { ...settings, [key]: val };
      setSettings(next);
      saveRentalSettings(next);
      setFeedback('Đã lưu cài đặt phân hệ Cho thuê.');
    };
    return (
      <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-5">
        <h1 className="text-xl font-bold text-slate-900">Cài đặt Cho thuê</h1>
        {feedback && (
          <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center justify-between">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
          </div>
        )}
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {[
            { key: 'autoLateFee' as const, title: 'Tự động tính phí trả trễ hạn', desc: 'Tự cộng phí phạt trễ hạn khi xác nhận nhận trả thiết bị quá ngày hẹn.' },
            { key: 'requirePickupSignature' as const, title: 'Yêu cầu biên bản / chữ ký khi giao thiết bị', desc: 'Xác nhận tình trạng thiết bị trước khi chuyển sang trạng thái Đang thuê.' },
            { key: 'onlineBooking' as const, title: 'Cho phép đặt thuê trực tuyến', desc: 'Cho phép khách hàng chọn khung giờ và ký hợp đồng thuê online.' },
            { key: 'autoInvoiceOnReturn' as const, title: 'Đề xuất xuất hóa đơn khi nhận trả', desc: 'Chuyển trạng thái sang Cần xuất hóa đơn ngay sau khi nghiệm thu thiết bị.' },
          ].map((item) => (
            <label key={item.key} className="p-4 flex items-start justify-between gap-4 cursor-pointer">
              <div>
                <div className="text-sm font-semibold text-slate-900">{item.title}</div>
                <div className="text-xs text-slate-500 mt-0.5">{item.desc}</div>
              </div>
              <input type="checkbox" checked={settings[item.key]} onChange={(e) => updateSetting(item.key, e.target.checked)} className="w-4 h-4 accent-[#714B67] mt-1" />
            </label>
          ))}
          <div className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tỷ lệ đặt cọc mặc định (%)</label>
              <input type="number" min={0} max={100} value={settings.defaultDepositPercent} onChange={(e) => updateSetting('defaultDepositPercent', Number(e.target.value) || 0)} className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Phí trễ mỗi ngày (%)</label>
              <input type="number" min={0} max={200} value={settings.lateFeePerDayPercent} onChange={(e) => updateSetting('lateFeePerDayPercent', Number(e.target.value) || 0)} className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums" />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Nhắc trả trước (giờ)</label>
              <input type="number" min={1} max={168} value={settings.reminderHoursBeforeReturn} onChange={(e) => updateSetting('reminderHoursBeforeReturn', Number(e.target.value) || 1)} className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ========== CONFIG: QUOTATION TEMPLATES (Screenshot 8) ==========
  if (activeTab === 'config_templates') {
    const filteredTemplates = templates.filter((t) =>
      !search.trim() || t.name.toLowerCase().includes(search.trim().toLowerCase())
    );
    return (
      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {canCreate && (
              <button type="button" onClick={() => setShowTemplateModal(true)} className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] rounded-lg cursor-pointer">Mới</button>
            )}
            <h1 className="text-lg font-bold text-slate-900">Mẫu báo giá cho thuê</h1>
          </div>
          <div className="flex-1 max-w-md flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-lg">
            <Search className="w-4 h-4 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm kiếm..." className="flex-1 text-xs outline-none bg-transparent" />
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filteredTemplates.length === 0 ? (
            renderEmptyDoc(
              'Tạo mẫu báo giá',
              'Dùng mẫu để tạo báo giá chuyên nghiệp, đẹp mắt chỉ trong vài phút. Gửi báo giá qua email và cho phép khách hàng ký online. Dùng bán chéo và chiết khấu để thúc đẩy và gia tăng doanh số.',
              canCreate ? 'Tạo mẫu báo giá' : undefined,
              () => setShowTemplateModal(true)
            )
          ) : (
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-3 px-4 font-medium">Template</th>
                  <th className="py-3 px-4 font-medium">Type</th>
                  <th className="py-3 px-4 font-medium">Hiệu lực</th>
                  <th className="py-3 px-4 font-medium w-16" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTemplates.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-semibold text-slate-900">{t.name}</td>
                    <td className="py-3 px-4 text-slate-600">{t.templateType === 'quotation' ? 'Báo giá cho thuê' : 'Đơn hàng'}</td>
                    <td className="py-3 px-4 text-slate-600">{`${t.validityDays} ngày`}</td>
                    <td className="py-3 px-4 text-right">
                      {canDelete && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteDoc(doc(db, 'salesQuotationTemplates', t.id));
                            setFeedback(`Đã xóa mẫu "${t.name}".`);
                          }}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {showTemplateModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <form onSubmit={handleCreateTemplate} className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4 text-xs">
              <h3 className="text-base font-bold text-slate-900">Tạo mẫu báo giá cho thuê</h3>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tên mẫu *</label>
                <input required value={tplName} onChange={(e) => setTplName(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Hiệu lực (ngày)</label>
                <input type="number" min={0} max={365} value={tplValidityDays} onChange={(e) => setTplValidityDays(Number(e.target.value) || 0)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Điều khoản & ghi chú</label>
                <textarea rows={2} value={tplNotes} onChange={(e) => setTplNotes(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowTemplateModal(false)} className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold cursor-pointer">Hủy</button>
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#714B67] text-white font-semibold cursor-pointer">Lưu</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // ========== MAIN ORDERS VIEW (Screenshots 1 & 2) ==========
  const kpiCards: Array<{ key: KpiFilterKey; label: string; count: number; accent?: string }> = [
    { key: 'today', label: 'Hôm nay', count: kpiCounts.today },
    { key: 'pickups', label: 'Pickups', count: kpiCounts.pickups },
    { key: 'returns', label: 'Returns', count: kpiCounts.returns },
    { key: 'late', label: 'Trễ', count: kpiCounts.late, accent: kpiCounts.late > 0 ? 'text-rose-600' : undefined },
  ];

  const rightKpiCards: Array<{ key: KpiFilterKey; label: string; count: number }> = [
    { key: 'to_confirm', label: 'To Confirm', count: kpiCounts.to_confirm },
    { key: 'to_invoice', label: 'Cần xuất hoá đơn', count: kpiCounts.to_invoice },
  ];

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-4">
      {/* Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {canCreate && (
            <button type="button" onClick={() => openNewOrder()} className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer">
              Mới
            </button>
          )}
          <h1 className="text-lg font-bold text-slate-900">Đơn cho thuê</h1>
        </div>

        <div className="flex-1 max-w-md flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-lg">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          {filterChipActive && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#714B67]/10 text-[#714B67] text-[11px] font-medium whitespace-nowrap">
              <Filter className="w-2.5 h-2.5" />
              Cho thuê
              <button type="button" onClick={() => setFilterChipActive(false)} className="cursor-pointer"><X className="w-3 h-3" /></button>
            </span>
          )}
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm kiếm..." className="flex-1 min-w-[80px] text-xs outline-none bg-transparent" />
        </div>

        <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg p-0.5">
          {[
            { id: 'list' as const, icon: List, title: 'Danh sách' },
            { id: 'kanban' as const, icon: Columns3, title: 'Kanban' },
            { id: 'calendar' as const, icon: Calendar, title: 'Lịch trình Gantt' },
            { id: 'pivot' as const, icon: Table2, title: 'Bảng tổng hợp' },
            { id: 'activity' as const, icon: Activity, title: 'Hoạt động' },
          ].map((v) => {
            const Icon = v.icon;
            return (
              <button
                key={v.id}
                type="button"
                title={v.title}
                onClick={() => {
                  if (v.id === 'calendar') onSelectTab('schedule');
                  else setViewMode(v.id);
                }}
                className={`p-1.5 rounded-md cursor-pointer ${viewMode === v.id ? 'bg-teal-50 text-teal-700' : 'text-slate-500 hover:bg-slate-50'}`}
              >
                <Icon className="w-4 h-4" />
              </button>
            );
          })}
          <button
            type="button"
            title="Phân tích cho thuê"
            onClick={() => onSelectTab('reporting')}
            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-50 cursor-pointer"
          >
            <BarChart3 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 6 KPI Status Pills matching Screenshots 1 & 2 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {kpiCards.map((c) => {
            const active = kpiFilter === c.key;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => setKpiFilter(active ? 'all' : c.key)}
                className={`min-w-[82px] px-3 py-2 rounded-lg border text-center transition-colors cursor-pointer ${
                  active ? 'bg-[#714B67] text-white border-[#714B67]' : 'bg-slate-200/70 hover:bg-slate-200 text-slate-800 border-slate-200'
                }`}
              >
                <div className={`text-sm font-bold tabular-nums ${active ? 'text-white' : c.accent || 'text-slate-900'}`}>
                  {c.count}
                </div>
                <div className={`text-[11px] font-medium ${active ? 'text-white/90' : 'text-slate-600'}`}>{c.label}</div>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {rightKpiCards.map((c) => {
            const active = kpiFilter === c.key;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => setKpiFilter(active ? 'all' : c.key)}
                className={`min-w-[104px] px-3 py-2 rounded-lg border text-center transition-colors cursor-pointer ${
                  active ? 'bg-[#714B67] text-white border-[#714B67]' : 'bg-slate-200/70 hover:bg-slate-200 text-slate-800 border-slate-200'
                }`}
              >
                <div className={`text-sm font-bold tabular-nums ${active ? 'text-white' : 'text-slate-900'}`}>{c.count}</div>
                <div className={`text-[11px] font-medium ${active ? 'text-white/90' : 'text-slate-600'}`}>{c.label}</div>
              </button>
            );
          })}
        </div>
      </div>

      {feedback && (
        <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {/* Main Orders Area */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredOrders.length === 0 ? (
          rentalOrders.length > 0 && kpiFilter !== 'all' ? (
            renderEmptyDoc(
              'Không có đơn cho thuê khớp bộ lọc',
              'Nhấn nút bên dưới để hiển thị lại toàn bộ danh sách đơn cho thuê.',
              'Xem tất cả đơn',
              () => setKpiFilter('all')
            )
          ) : (
            /* Onboarding card matching Screenshot 1 */
            <div className="py-12 px-6 flex flex-col items-center justify-center text-center">
              <div className="w-full max-w-2xl bg-slate-100/90 border border-slate-200 rounded-2xl p-5 mb-6 space-y-3 text-left">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-2.5">
                    <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-2 text-xs text-center text-slate-700 shadow-xs">
                      <span className="font-bold text-teal-700">5</span> orders are ready to be picked up
                    </div>
                    <div className="bg-white border border-slate-200/80 rounded-xl px-4 py-3 flex items-center justify-between shadow-xs">
                      <div>
                        <div className="text-sm font-bold text-slate-900">Printer</div>
                        <div className="text-[11px] text-slate-600 mt-0.5">Price: $10</div>
                        <div className="text-[11px] text-slate-500">On hand: 4.00 units</div>
                      </div>
                      <div className="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center">
                        <Package className="w-6 h-6 text-slate-500" />
                      </div>
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-xs flex flex-col justify-between">
                    <div className="flex items-start justify-between">
                      <span className="text-sm font-bold text-slate-900">Wood Corner</span>
                      <span className="text-sm font-bold text-slate-900 tabular-nums">$ 210,00</span>
                    </div>
                    <div className="flex items-end justify-between mt-4">
                      <div className="text-[11px] text-slate-500">
                        <div>SO0045</div>
                        <div>Pick up: Jan 28, 8:30 AM</div>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                        Reserved
                      </span>
                    </div>
                  </div>
                </div>
                <div className="bg-white border border-slate-200/80 rounded-xl p-3 shadow-xs space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 border-b border-slate-100 pb-1.5">
                    <span>Rental Schedule</span>
                    <span>January → February</span>
                  </div>
                  <div className="space-y-1.5 text-[10px]">
                    <div className="grid grid-cols-12 items-center gap-1">
                      <span className="col-span-3 font-medium text-slate-700">▸ Projector</span>
                      <div className="col-span-9 flex flex-col gap-1">
                        <div className="h-3 w-3/5 ml-4 rounded bg-[#e69f5c]" />
                        <div className="h-3 w-2/3 ml-10 rounded bg-[#60a5fa]" />
                      </div>
                    </div>
                    <div className="grid grid-cols-12 items-center gap-1">
                      <span className="col-span-3 font-medium text-slate-700">▸ Printer</span>
                      <div className="col-span-9">
                        <div className="h-3 w-2/5 ml-2 rounded bg-[#e69f5c]" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <h3 className="text-base font-bold text-slate-900">Create your first rental order</h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-lg">
                Lên kế hoạch cho thuê, kiểm tra tồn kho khả dụng và quản lý giao/trả thiết bị tại cùng một nơi.
              </p>
              {canCreate && (
                <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
                  <button type="button" onClick={() => openNewOrder()} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer">
                    <Plus className="w-3.5 h-3.5" /> Tạo đơn cho thuê đầu tiên
                  </button>
                  <button type="button" disabled={busy} onClick={handleSeedDemo} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer disabled:opacity-60">
                    <Sparkles className="w-3.5 h-3.5 text-[#00A09D]" /> Khởi tạo dữ liệu mẫu
                  </button>
                </div>
              )}
            </div>
          )
        ) : viewMode === 'kanban' ? (
          <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 bg-slate-50/60">
            {(['draft', 'reserved', 'picked_up', 'returned'] as RentalOrderStatus[]).map((st) => {
              const items = filteredOrders.filter((o) =>
                st === 'draft' ? o.status === 'draft' || o.status === 'sent' : o.status === st
              );
              return (
                <div key={st} className="space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-bold text-slate-800">{RENTAL_STATUS_META[st].label}</span>
                    <span className="text-[11px] font-semibold text-slate-500 tabular-nums">{items.length}</span>
                  </div>
                  <div className="space-y-2">
                    {items.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => openEditOrder(o)}
                        className="w-full text-left bg-white border border-slate-200 rounded-xl p-3.5 hover:border-[#714B67]/50 shadow-xs cursor-pointer space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-bold text-[#714B67]">{o.orderNumber}</span>
                          {isRentalLate(o, today) && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-bold">Trễ hạn</span>
                          )}
                        </div>
                        <div className="text-xs font-semibold text-slate-900 truncate">{o.customerName}</div>
                        <div className="text-[11px] text-slate-500 truncate">{o.productName}</div>
                        <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[11px]">
                          <span className="text-slate-500">{formatShortDateVi(o.pickupDate)}</span>
                          <span className="font-bold text-slate-900 tabular-nums">{formatVND(o.totalAmount)}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : viewMode === 'pivot' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-3 px-4 font-medium">Trạng thái</th>
                  <th className="py-3 px-4 font-medium text-right">Số đơn</th>
                  <th className="py-3 px-4 font-medium text-right">Tổng tiền cọc</th>
                  <th className="py-3 px-4 font-medium text-right">Tổng doanh thu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(Object.keys(RENTAL_STATUS_META) as RentalOrderStatus[]).map((st) => {
                  const rows = filteredOrders.filter((o) => o.status === st);
                  if (rows.length === 0) return null;
                  return (
                    <tr key={st}>
                      <td className="py-3 px-4 font-semibold text-slate-900">{RENTAL_STATUS_META[st].label}</td>
                      <td className="py-3 px-4 text-right tabular-nums">{rows.length}</td>
                      <td className="py-3 px-4 text-right tabular-nums">{formatVND(rows.reduce((a, b) => a + b.depositAmount, 0))}</td>
                      <td className="py-3 px-4 text-right tabular-nums font-semibold text-teal-700">{formatVND(rows.reduce((a, b) => a + b.totalAmount + b.lateFee, 0))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : viewMode === 'activity' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-3 px-4 font-medium">Mã đơn</th>
                  <th className="py-3 px-4 font-medium">Khách hàng</th>
                  <th className="py-3 px-4 font-medium">Thiết bị</th>
                  <th className="py-3 px-4 font-medium">Hạn trả</th>
                  <th className="py-3 px-4 font-medium">Tình trạng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.map((o) => (
                  <tr key={o.id} onClick={() => openEditOrder(o)} className="hover:bg-slate-50 cursor-pointer">
                    <td className="py-3 px-4 font-mono font-bold text-[#714B67]">{o.orderNumber}</td>
                    <td className="py-3 px-4 text-slate-900 font-medium">{o.customerName}</td>
                    <td className="py-3 px-4 text-slate-600">{o.productName}</td>
                    <td className="py-3 px-4 tabular-nums">{formatShortDateVi(o.returnDate)}</td>
                    <td className="py-3 px-4">
                      {isRentalLate(o, today) ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">Quá hạn trả</span>
                      ) : (
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${RENTAL_STATUS_META[o.status].badgeClass}`}>
                          {RENTAL_STATUS_META[o.status].label}
                        </span>
                      )}
                    </td>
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
                  <th className="py-3 px-3 w-9">
                    <input
                      type="checkbox"
                      checked={selectedIds.length === filteredOrders.length && filteredOrders.length > 0}
                      onChange={(e) => setSelectedIds(e.target.checked ? filteredOrders.map((o) => o.id) : [])}
                      className="accent-[#714B67]"
                    />
                  </th>
                  <th className="py-3 px-3 font-medium">Mã đơn hàng</th>
                  <th className="py-3 px-3 font-medium">Khách hàng</th>
                  <th className="py-3 px-3 font-medium">Trạng thái</th>
                  <th className="py-3 px-3 font-medium">Pick up Date</th>
                  <th className="py-3 px-3 font-medium">Ngày trả</th>
                  <th className="py-3 px-3 font-medium text-right">Tổng</th>
                  <th className="py-3 px-3 font-medium">Trạng thái hóa đơn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.map((o) => {
                  const late = isRentalLate(o, today);
                  return (
                    <tr key={o.id} onClick={() => openEditOrder(o)} className="hover:bg-slate-50 cursor-pointer">
                      <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(o.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked ? [...prev, o.id] : prev.filter((id) => id !== o.id)
                            )
                          }
                          className="accent-[#714B67]"
                        />
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-[#714B67]">{o.orderNumber}</td>
                      <td className="py-3 px-3 font-medium text-slate-900">
                        <div>{o.customerName}</div>
                        <div className="text-[11px] text-slate-400 font-normal">{`${o.productName} × ${o.quantity}`}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                          late ? 'bg-rose-50 text-rose-700 border-rose-200' : RENTAL_STATUS_META[o.status].badgeClass
                        }`}>
                          {late ? 'Trễ hạn' : RENTAL_STATUS_META[o.status].label}
                        </span>
                      </td>
                      <td className="py-3 px-3 tabular-nums text-slate-600">{formatShortDateVi(o.pickupDate)}</td>
                      <td className="py-3 px-3 tabular-nums text-slate-600">{formatShortDateVi(o.returnDate)}</td>
                      <td className="py-3 px-3 text-right tabular-nums font-semibold text-slate-900">
                        {formatVND(o.totalAmount + o.lateFee)}
                      </td>
                      <td className="py-3 px-3">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${RENTAL_INVOICE_STATUS_META[o.invoiceStatus].badgeClass}`}>
                          {RENTAL_INVOICE_STATUS_META[o.invoiceStatus].label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {renderOrderModal()}
    </div>
  );
};
