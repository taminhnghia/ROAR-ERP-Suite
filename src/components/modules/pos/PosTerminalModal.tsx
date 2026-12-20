import React, { useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  CheckCircle2,
  ChefHat,
  CreditCard,
  Minus,
  Plus,
  Printer,
  Search,
  ShoppingBag,
  Trash2,
  User,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../../firebase';
import {
  Contact,
  PosConfigItem,
  PosOrder,
  PosOrderItem,
  PosRegister,
  PosSession,
  Product,
} from '../../../types/erp';
import { formatVND, plusDaysISO, sanitizeId, todayISO } from '../../../utils/format';
import { filterConfigsByType, nowDateTimeISO, PosGeneralSettings } from './posDefaults';

interface PosTerminalModalProps {
  register: PosRegister;
  session: PosSession;
  uid: string;
  cashierName: string;
  products: Product[];
  contacts: Contact[];
  configs: PosConfigItem[];
  existingOrdersCount: number;
  settings: PosGeneralSettings;
  onClose: () => void;
  onOrderSaved: (msg: string) => void;
}

const DEFAULT_FALLBACK_PRODUCTS: Array<Pick<Product, 'id' | 'name' | 'category' | 'salePrice' | 'qtyOnHand'>> = [
  { id: '', name: 'Cà phê Sữa đá', category: 'Đồ uống', salePrice: 39000, qtyOnHand: 99 },
  { id: '', name: 'Americano đá', category: 'Đồ uống', salePrice: 45000, qtyOnHand: 99 },
  { id: '', name: 'Cà phê Latte nóng', category: 'Đồ uống', salePrice: 55000, qtyOnHand: 99 },
  { id: '', name: 'Matcha Latte đá', category: 'Đồ uống', salePrice: 60000, qtyOnHand: 99 },
  { id: '', name: 'Bánh sừng bò Croissant', category: 'Bánh ngọt', salePrice: 42000, qtyOnHand: 40 },
  { id: '', name: 'Tiramisu hộp nhỏ', category: 'Bánh ngọt', salePrice: 65000, qtyOnHand: 25 },
  { id: '', name: 'Sandwich gà nướng', category: 'Bánh ngọt', salePrice: 79000, qtyOnHand: 20 },
  { id: '', name: 'Trà đào cam sả', category: 'Đồ uống', salePrice: 49000, qtyOnHand: 99 },
];

export const PosTerminalModal: React.FC<PosTerminalModalProps> = ({
  register,
  session,
  uid,
  cashierName,
  products,
  contacts,
  configs,
  existingOrdersCount,
  settings,
  onClose,
  onOrderSaved,
}) => {
  const [search, setSearch] = useState('');
  const [activeCat, setActiveCat] = useState('Tất cả');
  const [cart, setCart] = useState<PosOrderItem[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [customerName, setCustomerName] = useState('Khách lẻ');
  const [presetLabel, setPresetLabel] = useState('Dùng tại chỗ');
  const [tableName, setTableName] = useState(register.hasFloorPlan ? 'Bàn 01' : '');
  const [orderNotes, setOrderNotes] = useState('');
  const [tipAmount, setTipAmount] = useState(0);
  const [step, setStep] = useState<'cart' | 'payment' | 'receipt'>('cart');
  const [paymentMethod, setPaymentMethod] = useState('Tiền mặt');
  const [amountPaid, setAmountPaid] = useState(0);
  const [createInvoice, setCreateInvoice] = useState(settings.autoInvoice);
  const [busy, setBusy] = useState(false);
  const [lastSavedOrder, setLastSavedOrder] = useState<Omit<PosOrder, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> | null>(null);

  const presets = filterConfigsByType(configs, 'preset');
  const noteModels = filterConfigsByType(configs, 'note_model');
  const paymentMethods = filterConfigsByType(configs, 'payment_method');
  const coins = filterConfigsByType(configs, 'coin');
  const floors = filterConfigsByType(configs, 'floor');
  const combos = filterConfigsByType(configs, 'combo');
  const posCategories = filterConfigsByType(configs, 'category');

  const catalog = useMemo(() => {
    const base = products
      .filter((p) => p.status === 'active')
      .map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category || 'POS',
        salePrice: p.salePrice,
        qtyOnHand: p.qtyOnHand,
      }));
    const comboItems = combos.map((c) => ({
      id: '',
      name: `Combo: ${c.name}`,
      category: 'Combo',
      salePrice: c.numericValue,
      qtyOnHand: 99,
    }));
    const list = base.length > 0 ? [...base, ...comboItems] : [...DEFAULT_FALLBACK_PRODUCTS, ...comboItems];
    return list;
  }, [products, combos]);

  const categoryTabs = useMemo(() => {
    const set = new Set<string>(['Tất cả']);
    posCategories.forEach((c) => set.add(c.name));
    catalog.forEach((p) => set.add(p.category));
    return Array.from(set);
  }, [catalog, posCategories]);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((p) => {
      if (activeCat !== 'Tất cả' && p.category !== activeCat) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [catalog, activeCat, search]);

  const tableOptions = useMemo(() => {
    const out: string[] = [];
    floors.forEach((f) => {
      if (f.secondaryValue.trim()) {
        f.secondaryValue.split(',').forEach((t) => {
          const label = t.trim();
          if (label) out.push(`${f.name} - ${label}`);
        });
      } else {
        const count = Math.max(1, Math.min(20, Math.round(f.numericValue || 4)));
        for (let i = 1; i <= count; i++) out.push(`${f.name} - Bàn ${String(i).padStart(2, '0')}`);
      }
    });
    if (out.length === 0) {
      return ['Bàn 01', 'Bàn 02', 'Bàn 03', 'Bàn 04', 'Bàn 05', 'Quầy bar'];
    }
    return out;
  }, [floors]);

  const effectivePaymentMethods =
    paymentMethods.length > 0
      ? paymentMethods.map((m) => m.name)
      : ['Tiền mặt', 'Ngân hàng / VietQR', 'Thẻ tín dụng / POS'];

  const quickCashValues =
    coins.length > 0
      ? coins.map((c) => c.numericValue).filter((n) => n >= 1000).slice(0, 6)
      : [50000, 100000, 200000, 500000];

  const totals = useMemo(() => {
    const subtotal = cart.reduce((s, it) => s + it.qty * it.unitPrice, 0);
    const discount = cart.reduce((s, it) => s + Math.round((it.qty * it.unitPrice * it.discountPercent) / 100), 0);
    const afterDiscount = Math.max(0, subtotal - discount);
    const tax = Math.round((afterDiscount * (settings.defaultTaxPercent || 0)) / 100);
    const tip = Math.max(0, Number(tipAmount) || 0);
    const total = afterDiscount + tax + tip;
    return { subtotal, discount, tax, tip, total };
  }, [cart, settings.defaultTaxPercent, tipAmount]);

  const addToCart = (item: { id: string; name: string; category: string; salePrice: number }) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.productName === item.name && c.discountPercent === 0 && !c.note);
      if (idx >= 0) {
        const next = [...prev];
        const qty = next[idx].qty + 1;
        next[idx] = { ...next[idx], qty, subtotal: Math.round(qty * next[idx].unitPrice) };
        setSelectedIdx(idx);
        return next;
      }
      const next = [
        ...prev,
        {
          productId: item.id.slice(0, 128),
          productName: item.name.slice(0, 120),
          category: item.category.slice(0, 60),
          qty: 1,
          unitPrice: Math.max(0, item.salePrice),
          discountPercent: 0,
          subtotal: Math.max(0, item.salePrice),
          note: '',
          course: '',
        },
      ];
      setSelectedIdx(next.length - 1);
      return next;
    });
  };

  const updateCartItem = (idx: number, patch: Partial<PosOrderItem>) => {
    setCart((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const merged = { ...it, ...patch };
        const qty = Math.max(1, merged.qty);
        const disc = Math.max(0, Math.min(100, merged.discountPercent));
        return {
          ...merged,
          qty,
          discountPercent: disc,
          subtotal: Math.round(qty * merged.unitPrice * (1 - disc / 100)),
        };
      })
    );
  };

  const removeCartItem = (idx: number) => {
    setCart((prev) => prev.filter((_, i) => i !== idx));
    setSelectedIdx(null);
  };

  const openPayment = () => {
    if (cart.length === 0) return;
    setAmountPaid(totals.total);
    setPaymentMethod(effectivePaymentMethods[0]);
    setStep('payment');
  };

  const handleConfirmOrder = async (mode: 'paid' | 'kitchen') => {
    if (cart.length === 0) return;
    setBusy(true);
    try {
      const seq = String(existingOrdersCount + 1).padStart(4, '0');
      const orderNumber = `POS/${seq}`.slice(0, 40);
      const receiptNumber = `${session.sessionCode.slice(-3)}-${seq}`.slice(0, 40);
      const paidVal = mode === 'paid' ? Math.max(totals.total, Number(amountPaid) || totals.total) : 0;
      const changeVal = mode === 'paid' ? Math.max(0, paidVal - totals.total) : 0;
      const orderId = sanitizeId('poso');
      const orderPayload = {
        orderNumber,
        receiptNumber,
        sessionId: session.id.slice(0, 128),
        sessionCode: session.sessionCode.slice(0, 40),
        registerId: register.id.slice(0, 128),
        registerName: register.name.slice(0, 120),
        orderDate: nowDateTimeISO(),
        customerName: (customerName.trim() || 'Khách lẻ').slice(0, 120),
        cashierName: (cashierName || 'Thu ngân').slice(0, 120),
        tableName: tableName.slice(0, 60),
        presetLabel: presetLabel.slice(0, 60),
        paymentMethod: (mode === 'paid' ? paymentMethod : 'Chưa thanh toán').slice(0, 60),
        subtotalAmount: totals.subtotal,
        discountAmount: totals.discount,
        taxAmount: totals.tax,
        tipAmount: totals.tip,
        totalAmount: totals.total,
        amountPaid: paidVal,
        changeAmount: changeVal,
        status: (mode === 'paid' ? (createInvoice ? 'invoiced' : 'paid') : 'draft') as 'draft' | 'paid' | 'done' | 'invoiced' | 'cancelled',
        invoiceStatus: (mode === 'paid' && createInvoice ? 'invoiced' : 'not_invoiced') as 'invoiced' | 'not_invoiced',
        prepStatus: 'waiting' as const,
        prepTimeMinutes: 0,
        items: cart.slice(0, 40),
        notes: orderNotes.trim().slice(0, 500),
        scope: 'company' as const,
      };

      await setDoc(doc(db, 'posOrders', orderId), {
        ...orderPayload,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (mode === 'paid') {
        await setDoc(doc(db, 'posPayments', sanitizeId('posp')), {
          paymentDate: orderPayload.orderDate,
          paymentMethod: orderPayload.paymentMethod,
          orderId,
          orderNumber,
          sessionCode: session.sessionCode.slice(0, 40),
          cashierName: orderPayload.cashierName,
          amount: totals.total,
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await updateDoc(doc(db, 'posSessions', session.id), {
          totalSales: (session.totalSales || 0) + totals.total,
          orderCount: (session.orderCount || 0) + 1,
          expectedBalance: (session.expectedBalance || session.openingBalance) + totals.total,
          updatedAt: serverTimestamp(),
        });

        if (createInvoice) {
          await setDoc(doc(db, 'invoices', sanitizeId('inv')), {
            invoiceNumber: `INV-${orderNumber.replace('/', '-')}`.slice(0, 40),
            type: 'customer_invoice',
            partnerName: orderPayload.customerName,
            sourceOrderNumber: orderNumber,
            invoiceDate: todayISO(),
            dueDate: plusDaysISO(0),
            untaxedAmount: Math.max(0, totals.subtotal - totals.discount),
            taxAmount: totals.tax,
            totalAmount: totals.total,
            amountPaid: totals.total,
            status: 'paid',
            paymentMethod: paymentMethod.toLowerCase().includes('tiền mặt') ? 'cash' : 'bank',
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        setLastSavedOrder(orderPayload);
        setStep('receipt');
        onOrderSaved(`Đã thanh toán ${orderNumber} (${formatVND(totals.total)}).`);
      } else {
        setCart([]);
        setSelectedIdx(null);
        setOrderNotes('');
        onOrderSaved(`Đã gửi ${orderNumber} xuống Màn hình bếp (KDS).`);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'posOrders');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-100 flex flex-col">
      {/* Terminal Top Bar */}
      <div className="h-14 bg-[#714B67] text-white px-4 flex items-center justify-between shrink-0 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            onClick={onClose}
            className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium flex items-center gap-1.5"
          >
            <ArrowLeft size={14} />
            Đóng giao diện
          </button>
          <div>
            <div className="text-sm font-semibold leading-tight">{register.name}</div>
            <div className="text-[11px] text-white/75">
              Phiên {session.sessionCode} • Thu ngân: {cashierName}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {register.hasFloorPlan && (
            <select
              value={tableName}
              onChange={(e) => setTableName(e.target.value)}
              className="bg-white/15 text-white text-xs px-2.5 py-1.5 rounded-lg border border-white/20 focus:outline-none"
            >
              <option value="" className="text-slate-800">Không chọn bàn</option>
              {tableOptions.map((t) => (
                <option key={t} value={t} className="text-slate-800">
                  {t}
                </option>
              ))}
            </select>
          )}
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/15"
            title="Quay lại bảng điều khiển POS"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {/* Main Body */}
      {step === 'receipt' && lastSavedOrder ? (
        <div className="flex-1 flex items-center justify-center p-6 overflow-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-lg max-w-md w-full p-6 space-y-4">
            <div className="text-center border-b border-dashed border-slate-300 pb-4">
              <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-2">
                <CheckCircle2 size={26} />
              </div>
              <div className="text-base font-bold text-slate-800">{settings.receiptHeader}</div>
              <div className="text-xs text-slate-500 mt-0.5">{register.name}</div>
              <div className="text-xs text-slate-500">
                Biên lai: {lastSavedOrder.receiptNumber} • {lastSavedOrder.orderDate}
              </div>
            </div>

            <div className="space-y-2 text-xs border-b border-dashed border-slate-300 pb-4">
              {lastSavedOrder.items.map((it, i) => (
                <div key={i} className="flex justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-800">
                      {it.qty} × {it.productName}
                    </div>
                    {it.discountPercent > 0 && (
                      <div className="text-[11px] text-amber-600">Giảm {it.discountPercent}%</div>
                    )}
                  </div>
                  <div className="font-semibold tabular-nums text-slate-800">{formatVND(it.subtotal)}</div>
                </div>
              ))}
            </div>

            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Tạm tính</span>
                <span className="tabular-nums">{formatVND(lastSavedOrder.subtotalAmount)}</span>
              </div>
              {lastSavedOrder.discountAmount > 0 && (
                <div className="flex justify-between text-amber-700">
                  <span>Chiết khấu</span>
                  <span className="tabular-nums">-{formatVND(lastSavedOrder.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Thuế ({settings.defaultTaxPercent}%)</span>
                <span className="tabular-nums">{formatVND(lastSavedOrder.taxAmount)}</span>
              </div>
              {lastSavedOrder.tipAmount > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Tip</span>
                  <span className="tabular-nums">{formatVND(lastSavedOrder.tipAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-200">
                <span>Tổng cộng</span>
                <span className="tabular-nums text-[#714B67]">{formatVND(lastSavedOrder.totalAmount)}</span>
              </div>
              <div className="flex justify-between text-slate-600 pt-1">
                <span>Khách đưa ({lastSavedOrder.paymentMethod})</span>
                <span className="tabular-nums">{formatVND(lastSavedOrder.amountPaid)}</span>
              </div>
              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>Tiền thối lại</span>
                <span className="tabular-nums">{formatVND(lastSavedOrder.changeAmount)}</span>
              </div>
            </div>

            <div className="text-center text-xs text-slate-500 pt-2 border-t border-dashed border-slate-300">
              {settings.receiptFooter}
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => window.print()}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50 flex items-center justify-center gap-1.5"
              >
                <Printer size={15} />
                In biên lai
              </button>
              <button
                onClick={() => {
                  setCart([]);
                  setSelectedIdx(null);
                  setTipAmount(0);
                  setOrderNotes('');
                  setLastSavedOrder(null);
                  setStep('cart');
                }}
                className="flex-1 py-2.5 rounded-xl bg-[#00A09D] text-white text-sm font-semibold hover:opacity-95"
              >
                Đơn hàng mới
              </button>
            </div>
          </div>
        </div>
      ) : step === 'payment' ? (
        <div className="flex-1 flex items-center justify-center p-6 overflow-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-lg max-w-2xl w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-800 flex items-center gap-2">
                <CreditCard size={18} className="text-[#714B67]" />
                Thanh toán đơn hàng
              </h3>
              <button
                onClick={() => setStep('cart')}
                className="text-xs text-slate-600 hover:text-slate-900 flex items-center gap-1"
              >
                <ArrowLeft size={14} /> Quay lại giỏ hàng
              </button>
            </div>

            <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-3">
                <div className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                  Phương thức thanh toán
                </div>
                <div className="space-y-2">
                  {effectivePaymentMethods.map((m) => (
                    <button
                      key={m}
                      onClick={() => setPaymentMethod(m)}
                      className={`w-full px-4 py-3 rounded-xl border text-left text-sm font-medium transition ${
                        paymentMethod === m
                          ? 'border-[#00A09D] bg-[#00A09D]/10 text-[#007a78]'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>

                <label className="flex items-center gap-2 text-sm text-slate-700 pt-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createInvoice}
                    onChange={(e) => setCreateInvoice(e.target.checked)}
                    className="accent-[#714B67] w-4 h-4"
                  />
                  Xuất hóa đơn sang phân hệ Kế toán
                </label>
              </div>

              <div className="space-y-4">
                <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
                  <div className="text-xs text-slate-500">Tổng phải thanh toán</div>
                  <div className="text-3xl font-bold text-[#714B67] tabular-nums mt-1">
                    {formatVND(totals.total)}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Số tiền khách đưa</label>
                  <input
                    type="number"
                    min={0}
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2.5 text-lg font-semibold tabular-nums border border-slate-300 rounded-xl focus:outline-none focus:border-[#00A09D]"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <button
                      onClick={() => setAmountPaid(totals.total)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700"
                    >
                      Vừa đủ
                    </button>
                    {quickCashValues.map((v) => (
                      <button
                        key={v}
                        onClick={() => setAmountPaid(v)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700 tabular-nums"
                      >
                        {formatVND(v)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-sm px-1">
                  <span className="text-slate-600">Tiền thối lại</span>
                  <span className="font-bold text-emerald-700 tabular-nums">
                    {formatVND(Math.max(0, amountPaid - totals.total))}
                  </span>
                </div>

                <button
                  disabled={busy}
                  onClick={() => handleConfirmOrder('paid')}
                  className="w-full py-3 rounded-xl bg-[#00A09D] text-white text-sm font-semibold hover:opacity-95 disabled:opacity-50"
                >
                  {busy ? 'Đang xử lý...' : 'Xác nhận thanh toán'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
          {/* Left Panel: Order Cart */}
          <div className="w-full lg:w-[400px] bg-white border-r border-slate-200 flex flex-col shrink-0">
            {/* Preset + Customer */}
            <div className="p-3 border-b border-slate-200 space-y-2">
              <div className="flex gap-1.5 flex-wrap">
                {(presets.length > 0 ? presets.map((p) => p.name) : ['Dùng tại chỗ', 'Mang đi', 'Giao hàng']).map(
                  (label) => (
                    <button
                      key={label}
                      onClick={() => setPresetLabel(label)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium border transition ${
                        presetLabel === label
                          ? 'bg-[#714B67] border-[#714B67] text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {label}
                    </button>
                  )
                )}
              </div>
              <div className="flex items-center gap-2">
                <User size={14} className="text-slate-400 shrink-0" />
                <select
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="flex-1 text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:border-[#00A09D]"
                >
                  <option value="Khách lẻ">Khách lẻ</option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Cart Items */}
            <div className="flex-1 overflow-auto divide-y divide-slate-100">
              {cart.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 p-6 text-center">
                  <ShoppingBag size={36} className="mb-2 opacity-40" />
                  <div className="text-sm font-medium text-slate-500">Giỏ hàng trống</div>
                  <div className="text-xs mt-1">Chạm vào sản phẩm bên phải để thêm vào đơn</div>
                </div>
              ) : (
                cart.map((it, idx) => (
                  <div
                    key={idx}
                    onClick={() => setSelectedIdx(idx)}
                    className={`p-3 cursor-pointer transition ${
                      selectedIdx === idx ? 'bg-[#00A09D]/10' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-800 truncate">{it.productName}</div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          {formatVND(it.unitPrice)} × {it.qty}
                          {it.discountPercent > 0 && ` (-${it.discountPercent}%)`}
                        </div>
                        {it.note && (
                          <div className="text-[11px] text-[#714B67] mt-0.5 italic">Ghi chú: {it.note}</div>
                        )}
                      </div>
                      <div className="text-sm font-semibold tabular-nums text-slate-800 shrink-0">
                        {formatVND(it.subtotal)}
                      </div>
                    </div>

                    {selectedIdx === idx && (
                      <div className="mt-2 pt-2 border-t border-slate-200/70 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                updateCartItem(idx, { qty: Math.max(1, it.qty - 1) });
                              }}
                              className="w-7 h-7 rounded-md bg-white border border-slate-300 flex items-center justify-center hover:bg-slate-50"
                            >
                              <Minus size={13} />
                            </button>
                            <span className="w-8 text-center text-xs font-semibold tabular-nums">{it.qty}</span>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                updateCartItem(idx, { qty: it.qty + 1 });
                              }}
                              className="w-7 h-7 rounded-md bg-white border border-slate-300 flex items-center justify-center hover:bg-slate-50"
                            >
                              <Plus size={13} />
                            </button>
                          </div>

                          {settings.allowDiscount && (
                            <div className="flex items-center gap-1 text-xs">
                              <span className="text-slate-500">CK%</span>
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={it.discountPercent}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) =>
                                  updateCartItem(idx, { discountPercent: Number(e.target.value) || 0 })
                                }
                                className="w-12 px-1.5 py-1 border border-slate-300 rounded text-right tabular-nums"
                              />
                            </div>
                          )}

                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              removeCartItem(idx);
                            }}
                            className="p-1.5 rounded-md text-rose-500 hover:bg-rose-50"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>

                        {noteModels.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {noteModels.slice(0, 6).map((n) => (
                              <button
                                key={n.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  updateCartItem(idx, { note: n.name });
                                }}
                                className="px-2 py-0.5 rounded-full text-[10px] font-medium border border-slate-200 bg-white hover:bg-slate-100"
                                style={{ color: n.color || '#334155' }}
                              >
                                {n.name}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Cart Summary & Actions */}
            <div className="border-t border-slate-200 p-3 bg-slate-50 space-y-2">
              {settings.allowTips && (
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="text-slate-500">Tiền tip (VNĐ)</span>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={tipAmount}
                    onChange={(e) => setTipAmount(Math.max(0, Number(e.target.value) || 0))}
                    className="w-28 px-2 py-1 border border-slate-200 rounded bg-white text-right tabular-nums"
                  />
                </div>
              )}
              <input
                type="text"
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                placeholder="Ghi chú đơn hàng..."
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#00A09D]"
              />
              <div className="text-xs space-y-0.5 pt-1">
                <div className="flex justify-between text-slate-500">
                  <span>Thuế ({settings.defaultTaxPercent}%)</span>
                  <span className="tabular-nums">{formatVND(totals.tax)}</span>
                </div>
                <div className="flex justify-between text-base font-bold text-slate-900">
                  <span>Tổng cộng</span>
                  <span className="tabular-nums text-[#714B67]">{formatVND(totals.total)}</span>
                </div>
              </div>

              <div className="flex gap-2 pt-1">
                {register.hasKitchenDisplay && (
                  <button
                    disabled={cart.length === 0 || busy}
                    onClick={() => handleConfirmOrder('kitchen')}
                    className="px-3 py-2.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100 disabled:opacity-40 flex items-center gap-1"
                  >
                    <ChefHat size={15} />
                    Gửi bếp
                  </button>
                )}
                <button
                  disabled={cart.length === 0 || busy}
                  onClick={openPayment}
                  className="flex-1 py-2.5 rounded-xl bg-[#00A09D] text-white text-sm font-semibold hover:opacity-95 disabled:opacity-40"
                >
                  Thanh toán
                </button>
              </div>
            </div>
          </div>

          {/* Right Panel: Product Catalog */}
          <div className="flex-1 flex flex-col overflow-hidden bg-slate-100">
            <div className="p-3 bg-white border-b border-slate-200 flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm sản phẩm..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#00A09D]"
                />
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {categoryTabs.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setActiveCat(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                      activeCat === cat
                        ? 'bg-[#714B67] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-auto p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 content-start">
              {filteredCatalog.map((item, idx) => (
                <button
                  key={`${item.id}-${item.name}-${idx}`}
                  onClick={() => addToCart(item)}
                  className="bg-white rounded-xl border border-slate-200 p-3.5 text-left hover:border-[#00A09D] hover:shadow-sm transition flex flex-col justify-between min-h-[112px]"
                >
                  <div>
                    <div className="w-8 h-8 rounded-lg bg-[#714B67]/10 text-[#714B67] flex items-center justify-center mb-2">
                      <UtensilsCrossed size={15} />
                    </div>
                    <div className="text-sm font-semibold text-slate-800 line-clamp-2 leading-snug">
                      {item.name}
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-[#00A09D] tabular-nums">
                      {formatVND(item.salePrice)}
                    </span>
                    <span className="text-[10px] text-slate-400">{item.category}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
