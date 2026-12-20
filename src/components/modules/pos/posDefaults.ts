import {
  PosConfigItem,
  PosConfigType,
  PosInvoiceStatus,
  PosOrder,
  PosOrderStatus,
  PosPrepStatus,
  PosRegister,
  PosRegisterType,
  PosSessionStatus,
} from '../../../types/erp';

export interface PosShopPreset {
  type: PosRegisterType;
  label: string;
  description: string;
  hasFloorPlan: boolean;
  hasKitchenDisplay: boolean;
  hasSelfOrder: boolean;
  accentColor: string;
  bgTint: string;
}

export const POS_SHOP_PRESETS: PosShopPreset[] = [
  {
    type: 'clothing',
    label: 'Quần áo',
    description: 'Nhiều màu sắc và kích thước',
    hasFloorPlan: false,
    hasKitchenDisplay: false,
    hasSelfOrder: false,
    accentColor: '#6366f1',
    bgTint: 'bg-indigo-50',
  },
  {
    type: 'furniture',
    label: 'Đồ nội thất',
    description: 'Tồn kho, cấu hình sản phẩm, bổ sung hàng, chiết khấu',
    hasFloorPlan: false,
    hasKitchenDisplay: false,
    hasSelfOrder: false,
    accentColor: '#0284c7',
    bgTint: 'bg-sky-50',
  },
  {
    type: 'bakery',
    label: 'Tiệm bánh mì',
    description: 'Food, but over the counter',
    hasFloorPlan: false,
    hasKitchenDisplay: true,
    hasSelfOrder: true,
    accentColor: '#d97706',
    bgTint: 'bg-amber-50',
  },
  {
    type: 'restaurant',
    label: 'Nhà hàng',
    description: 'Bàn, thực đơn, màn hình nhà bếp,...',
    hasFloorPlan: true,
    hasKitchenDisplay: true,
    hasSelfOrder: true,
    accentColor: '#714B67',
    bgTint: 'bg-fuchsia-50',
  },
  {
    type: 'bar',
    label: 'Bar',
    description: 'Sơ đồ tầng, tip, đơn tự phục vụ,...',
    hasFloorPlan: true,
    hasKitchenDisplay: true,
    hasSelfOrder: true,
    accentColor: '#00A09D',
    bgTint: 'bg-teal-50',
  },
  {
    type: 'retail',
    label: 'Bán lẻ',
    description: 'Bất kỳ cửa hàng nào',
    hasFloorPlan: false,
    hasKitchenDisplay: false,
    hasSelfOrder: false,
    accentColor: '#475569',
    bgTint: 'bg-slate-100',
  },
];

export const POS_SESSION_STATUS_META: Record<
  PosSessionStatus,
  { label: string; badgeClass: string }
> = {
  opening_control: {
    label: 'Kiểm soát mở phiên',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  opened: {
    label: 'Đang thực hiện',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  closed: {
    label: 'Đã đóng & vào sổ',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

export const POS_ORDER_STATUS_META: Record<
  PosOrderStatus,
  { label: string; badgeClass: string }
> = {
  draft: {
    label: 'Mới',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  paid: {
    label: 'Đã thanh toán',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
  },
  done: {
    label: 'Đã vào sổ',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  invoiced: {
    label: 'Đã xuất hóa đơn',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  cancelled: {
    label: 'Đã hủy',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

export const POS_INVOICE_STATUS_META: Record<
  PosInvoiceStatus,
  { label: string; badgeClass: string }
> = {
  not_invoiced: {
    label: 'Chưa xuất HĐ',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  invoiced: {
    label: 'Đã xuất hoá đơn hết',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
};

export const POS_PREP_STATUS_META: Record<
  PosPrepStatus,
  { label: string; badgeClass: string; color: string; next?: PosPrepStatus }
> = {
  waiting: {
    label: 'Chờ chế biến',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    color: '#f59e0b',
    next: 'preparing',
  },
  preparing: {
    label: 'Đang chuẩn bị',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    color: '#0284c7',
    next: 'ready',
  },
  ready: {
    label: 'Sẵn sàng phục vụ',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    color: '#10b981',
    next: 'served',
  },
  served: {
    label: 'Hoàn tất',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    color: '#64748b',
  },
};

export interface PosGeneralSettings {
  defaultTaxPercent: number;
  allowDiscount: boolean;
  allowTips: boolean;
  autoInvoice: boolean;
  showKitchenDisplay: boolean;
  enableSelfOrderQr: boolean;
  receiptHeader: string;
  receiptFooter: string;
}

export const DEFAULT_POS_GENERAL_SETTINGS: PosGeneralSettings = {
  defaultTaxPercent: 8,
  allowDiscount: true,
  allowTips: true,
  autoInvoice: false,
  showKitchenDisplay: true,
  enableSelfOrderQr: true,
  receiptHeader: 'ROAR ERP — Điểm bán hàng',
  receiptFooter: 'Cảm ơn quý khách và hẹn gặp lại!',
};

const POS_SETTINGS_KEY = 'roar_erp_pos_settings_v1';

export function loadPosSettings(): PosGeneralSettings {
  try {
    const raw = localStorage.getItem(POS_SETTINGS_KEY);
    if (!raw) return DEFAULT_POS_GENERAL_SETTINGS;
    return { ...DEFAULT_POS_GENERAL_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_POS_GENERAL_SETTINGS;
  }
}

export function savePosSettings(settings: PosGeneralSettings): void {
  try {
    localStorage.setItem(POS_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export interface PosConfigPresetDef {
  configType: PosConfigType;
  name: string;
  secondaryValue: string;
  tertiaryValue: string;
  color: string;
  numericValue: number;
  flagValue: boolean;
  linkedPos: string;
  notes: string;
}

export const DEFAULT_POS_CONFIG_SEEDS: Record<string, PosConfigPresetDef[]> = {
  preset: [
    { configType: 'preset', name: 'Dùng tại chỗ', secondaryValue: 'Không yêu cầu', tertiaryValue: '', color: '#3b82f6', numericValue: 0, flagValue: true, linkedPos: 'Tất cả POS', notes: 'Phục vụ tại bàn' },
    { configType: 'preset', name: 'Mang đi', secondaryValue: 'Tên', tertiaryValue: 'manage_order', color: '#eab308', numericValue: 0, flagValue: true, linkedPos: 'Tất cả POS', notes: 'Khách tự lấy tại quầy' },
    { configType: 'preset', name: 'Giao hàng', secondaryValue: 'Địa chỉ', tertiaryValue: '', color: '#d97706', numericValue: 0, flagValue: true, linkedPos: 'Tất cả POS', notes: 'Giao hàng tận nơi' },
  ],
  note_model: [
    { configType: 'note_model', name: 'Wait', secondaryValue: '', tertiaryValue: '', color: '#ef4444', numericValue: 0, flagValue: true, linkedPos: 'Tất cả POS', notes: 'Chờ gọi món tiếp theo' },
    { configType: 'note_model', name: 'To Serve', secondaryValue: '', tertiaryValue: '', color: '#d97706', numericValue: 0, flagValue: true, linkedPos: 'Tất cả POS', notes: 'Ưu tiên phục vụ ngay' },
    { configType: 'note_model', name: 'Emergency', secondaryValue: '', tertiaryValue: '', color: '#eab308', numericValue: 0, flagValue: true, linkedPos: 'Tất cả POS', notes: 'Khẩn cấp' },
    { configType: 'note_model', name: 'No Dressing', secondaryValue: '', tertiaryValue: '', color: '#3b82f6', numericValue: 0, flagValue: true, linkedPos: 'Tất cả POS', notes: 'Không dùng sốt' },
  ],
  payment_method: [
    { configType: 'payment_method', name: 'Tiền mặt', secondaryValue: 'Sổ tiền mặt (CSH1)', tertiaryValue: 'cash', color: '#10b981', numericValue: 0, flagValue: true, linkedPos: 'Tất cả POS', notes: 'Thanh toán trực tiếp bằng tiền mặt' },
    { configType: 'payment_method', name: 'Ngân hàng / VietQR', secondaryValue: 'Sổ ngân hàng (BNK1)', tertiaryValue: 'bank', color: '#0284c7', numericValue: 0, flagValue: true, linkedPos: 'Tất cả POS', notes: 'Chuyển khoản hoặc quét mã QR' },
    { configType: 'payment_method', name: 'Thẻ tín dụng / POS', secondaryValue: 'Sổ ngân hàng (BNK1)', tertiaryValue: 'card', color: '#714B67', numericValue: 0, flagValue: true, linkedPos: 'Tất cả POS', notes: 'Quẹt thẻ Visa / Mastercard / Napas' },
  ],
  coin: [
    { configType: 'coin', name: '1.000', secondaryValue: 'VND', tertiaryValue: '', color: '#64748b', numericValue: 1000, flagValue: true, linkedPos: 'Dành cho tất cả POS.', notes: '' },
    { configType: 'coin', name: '2.000', secondaryValue: 'VND', tertiaryValue: '', color: '#64748b', numericValue: 2000, flagValue: true, linkedPos: 'Dành cho tất cả POS.', notes: '' },
    { configType: 'coin', name: '5.000', secondaryValue: 'VND', tertiaryValue: '', color: '#64748b', numericValue: 5000, flagValue: true, linkedPos: 'Dành cho tất cả POS.', notes: '' },
    { configType: 'coin', name: '10.000', secondaryValue: 'VND', tertiaryValue: '', color: '#0284c7', numericValue: 10000, flagValue: true, linkedPos: 'Dành cho tất cả POS.', notes: '' },
    { configType: 'coin', name: '20.000', secondaryValue: 'VND', tertiaryValue: '', color: '#0284c7', numericValue: 20000, flagValue: true, linkedPos: 'Dành cho tất cả POS.', notes: '' },
    { configType: 'coin', name: '50.000', secondaryValue: 'VND', tertiaryValue: '', color: '#714B67', numericValue: 50000, flagValue: true, linkedPos: 'Dành cho tất cả POS.', notes: '' },
    { configType: 'coin', name: '100.000', secondaryValue: 'VND', tertiaryValue: '', color: '#10b981', numericValue: 100000, flagValue: true, linkedPos: 'Dành cho tất cả POS.', notes: '' },
    { configType: 'coin', name: '200.000', secondaryValue: 'VND', tertiaryValue: '', color: '#d97706', numericValue: 200000, flagValue: true, linkedPos: 'Dành cho tất cả POS.', notes: '' },
    { configType: 'coin', name: '500.000', secondaryValue: 'VND', tertiaryValue: '', color: '#00A09D', numericValue: 500000, flagValue: true, linkedPos: 'Dành cho tất cả POS.', notes: '' },
  ],
  category: [
    { configType: 'category', name: 'Sự kiện', secondaryValue: '', tertiaryValue: '', color: '#714B67', numericValue: 0, flagValue: true, linkedPos: 'Tất cả POS', notes: 'Vé và gói dịch vụ sự kiện' },
    { configType: 'category', name: 'Đồ uống', secondaryValue: '', tertiaryValue: 'Món chính', color: '#00A09D', numericValue: 0, flagValue: true, linkedPos: 'Tất cả POS', notes: 'Cà phê, trà, nước ép' },
    { configType: 'category', name: 'Bánh ngọt', secondaryValue: '', tertiaryValue: 'Tráng miệng', color: '#d97706', numericValue: 0, flagValue: true, linkedPos: 'Tất cả POS', notes: 'Bánh mì, pastry, tráng miệng' },
  ],
  prep_stage: [
    { configType: 'prep_stage', name: 'Chờ chế biến', secondaryValue: '5 phút', tertiaryValue: 'Màn hình bếp chính', color: '#f59e0b', numericValue: 5, flagValue: true, linkedPos: 'Màn hình bếp chính', notes: 'Đơn mới gửi từ quầy' },
    { configType: 'prep_stage', name: 'Đang chuẩn bị', secondaryValue: '10 phút', tertiaryValue: 'Màn hình bếp chính', color: '#0284c7', numericValue: 10, flagValue: true, linkedPos: 'Màn hình bếp chính', notes: 'Bếp đang xử lý' },
    { configType: 'prep_stage', name: 'Sẵn sàng phục vụ', secondaryValue: '2 phút', tertiaryValue: 'Màn hình bếp chính', color: '#10b981', numericValue: 2, flagValue: true, linkedPos: 'Màn hình bếp chính', notes: 'Sẵn sàng mang ra bàn' },
  ],
};

export function nowDateTimeISO(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

export function formatDateTimeVi(raw: string): string {
  if (!raw) return '—';
  const [datePart, timePart] = raw.split(' ');
  if (!datePart) return raw;
  const parts = datePart.split('-');
  if (parts.length !== 3) return raw;
  const day = Number(parts[2]);
  const month = Number(parts[1]);
  const year = parts[0];
  return timePart ? `${timePart} ${day} thg ${month}, ${year}` : `${day} thg ${month}, ${year}`;
}

export function exportPosCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number>>
): void {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export interface DemoPosBundle {
  register: Omit<PosRegister, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>;
  orders: Array<Omit<PosOrder, 'id' | 'registerId' | 'sessionId' | 'ownerId' | 'createdAt' | 'updatedAt'>>;
  configs: PosConfigPresetDef[];
}

export function buildDemoPosBundle(cashierName: string): DemoPosBundle {
  const today = nowDateTimeISO().slice(0, 10);
  const sp = cashierName || 'Minh Nghĩa';
  return {
    register: {
      name: 'ROAR Café & Bakery',
      shopType: 'restaurant',
      description: 'Quầy bán hàng trực tiếp, bàn ăn và màn hình bếp KDS.',
      warehouse: 'Kho trung tâm',
      currency: 'VND',
      hasFloorPlan: true,
      hasKitchenDisplay: true,
      hasSelfOrder: true,
      status: 'active',
      lastSessionId: '',
      scope: 'company',
    },
    orders: [
      {
        orderNumber: 'POS/0001',
        receiptNumber: '00001-001-0001',
        sessionCode: 'POS/SESSION/001',
        registerName: 'ROAR Café & Bakery',
        orderDate: `${today} 08:45`,
        customerName: 'Khách lẻ',
        cashierName: sp,
        tableName: 'Bàn 02',
        presetLabel: 'Dùng tại chỗ',
        paymentMethod: 'Tiền mặt',
        subtotalAmount: 135000,
        discountAmount: 0,
        taxAmount: 10800,
        tipAmount: 10000,
        totalAmount: 155800,
        amountPaid: 200000,
        changeAmount: 44200,
        status: 'done',
        invoiceStatus: 'not_invoiced',
        prepStatus: 'served',
        prepTimeMinutes: 4,
        items: [
          { productId: '', productName: 'Cà phê Latte đá', category: 'Đồ uống', qty: 2, unitPrice: 45000, discountPercent: 0, subtotal: 90000, note: '', course: 'Đồ uống' },
          { productId: '', productName: 'Bánh sừng bò Croissant', category: 'Bánh ngọt', qty: 1, unitPrice: 45000, discountPercent: 0, subtotal: 45000, note: '', course: 'Tráng miệng' },
        ],
        notes: 'Ít đá, ít đường',
        scope: 'company',
      },
      {
        orderNumber: 'POS/0002',
        receiptNumber: '00001-001-0002',
        sessionCode: 'POS/SESSION/001',
        registerName: 'ROAR Café & Bakery',
        orderDate: `${today} 09:20`,
        customerName: 'Công ty Lumina',
        cashierName: sp,
        tableName: '',
        presetLabel: 'Mang đi',
        paymentMethod: 'Ngân hàng / VietQR',
        subtotalAmount: 290000,
        discountAmount: 14500,
        taxAmount: 22040,
        tipAmount: 0,
        totalAmount: 297540,
        amountPaid: 297540,
        changeAmount: 0,
        status: 'invoiced',
        invoiceStatus: 'invoiced',
        prepStatus: 'ready',
        prepTimeMinutes: 6,
        items: [
          { productId: '', productName: 'Cold Brew Cam Sả', category: 'Đồ uống', qty: 3, unitPrice: 55000, discountPercent: 5, subtotal: 156750, note: '', course: 'Đồ uống' },
          { productId: '', productName: 'Tiramisu hộp nhỏ', category: 'Bánh ngọt', qty: 2, unitPrice: 62500, discountPercent: 5, subtotal: 118750, note: '', course: 'Tráng miệng' },
        ],
        notes: 'Khách đặt lấy gấp cho cuộc họp',
        scope: 'company',
      },
      {
        orderNumber: 'POS/0003',
        receiptNumber: '00001-001-0003',
        sessionCode: 'POS/SESSION/001',
        registerName: 'ROAR Café & Bakery',
        orderDate: `${today} 10:15`,
        customerName: 'Anh Hoàng Nam',
        cashierName: sp,
        tableName: 'Bàn 05',
        presetLabel: 'Dùng tại chỗ',
        paymentMethod: 'Thẻ tín dụng / POS',
        subtotalAmount: 210000,
        discountAmount: 0,
        taxAmount: 16800,
        tipAmount: 15000,
        totalAmount: 241800,
        amountPaid: 241800,
        changeAmount: 0,
        status: 'paid',
        invoiceStatus: 'not_invoiced',
        prepStatus: 'preparing',
        prepTimeMinutes: 8,
        items: [
          { productId: '', productName: 'Matcha Latte nóng', category: 'Đồ uống', qty: 2, unitPrice: 60000, discountPercent: 0, subtotal: 120000, note: 'To Serve', course: 'Đồ uống' },
          { productId: '', productName: 'Sandwich gà nướng', category: 'Bánh ngọt', qty: 1, unitPrice: 90000, discountPercent: 0, subtotal: 90000, note: 'No Dressing', course: 'Món chính' },
        ],
        notes: '',
        scope: 'company',
      },
    ],
    configs: [
      ...DEFAULT_POS_CONFIG_SEEDS.payment_method,
      ...DEFAULT_POS_CONFIG_SEEDS.preset,
      ...DEFAULT_POS_CONFIG_SEEDS.note_model,
      ...DEFAULT_POS_CONFIG_SEEDS.category,
      ...DEFAULT_POS_CONFIG_SEEDS.prep_stage,
    ],
  };
}

export const POS_CONFIG_TYPE_LABELS: Record<
  PosConfigType,
  {
    title: string;
    emptyTitle: string;
    emptyDesc: string;
    primaryLabel: string;
    secondaryLabel?: string;
    tertiaryLabel?: string;
    flagLabel?: string;
    numericLabel?: string;
  }
> = {
  payment_method: {
    title: 'Phương thức thanh toán',
    emptyTitle: 'Thêm phương thức thanh toán mới',
    emptyDesc: 'Việc cài đặt sơ đồ tài khoản từ Cài đặt chung của ứng dụng Hóa đơn/Kế toán sẽ tự động tạo phương thức thanh toán qua ngân hàng và bằng tiền mặt.',
    primaryLabel: 'Phương thức',
    secondaryLabel: 'Sổ nhật ký',
    tertiaryLabel: 'Loại (cash / bank / card)',
  },
  preset: {
    title: 'Cài đặt sẵn',
    emptyTitle: 'Thêm cài đặt sẵn đơn hàng',
    emptyDesc: 'Định nghĩa các hình thức phục vụ như Dùng tại chỗ, Mang đi, Giao hàng.',
    primaryLabel: 'Nhãn',
    secondaryLabel: 'Mã định danh',
    flagLabel: 'Có sẵn trong tự phục vụ',
  },
  printer: {
    title: 'Máy in',
    emptyTitle: 'Add a new printer',
    emptyDesc: 'Máy in thường được các nhà hàng và quán bar sử dụng để in đơn hàng tại bếp/quầy bar, hóa đơn hoặc biên lai cho khách hàng.',
    primaryLabel: 'Tên máy in',
    secondaryLabel: 'Loại',
    tertiaryLabel: 'IoT / Obox Device',
  },
  coin: {
    title: 'Tiền xu/tiền giấy',
    emptyTitle: 'Thêm mệnh giá tiền mặt',
    emptyDesc: 'Thiết lập các mệnh giá tiền để đếm tiền nhanh khi mở/đóng phiên và tính tiền thối.',
    primaryLabel: 'Tên mệnh giá',
    numericLabel: 'Giá trị',
  },
  floor: {
    title: 'Sơ đồ tầng',
    emptyTitle: 'Thêm tầng nhà hàng mới',
    emptyDesc: 'Một tầng nhà hàng đại diện cho một nơi mà khách hàng được phục vụ. Đây là nơi mà bạn xác định và định vị các bàn.',
    primaryLabel: 'Tên tầng',
    secondaryLabel: 'Danh sách bàn (cách nhau bởi dấu phẩy)',
    numericLabel: 'Số bàn',
  },
  note_model: {
    title: 'Mô hình ghi chú',
    emptyTitle: 'Thêm mẫu ghi chú nhanh',
    emptyDesc: 'Ghi chú mẫu giúp thu ngân gửi yêu cầu nhanh đến bếp/bar (VD: Wait, To Serve, No Dressing).',
    primaryLabel: 'Tên',
  },
  prep_stage: {
    title: 'Preparation Stages',
    emptyTitle: 'Thêm giai đoạn chuẩn bị',
    emptyDesc: 'Thiết lập các cột trạng thái trên màn hình hiển thị chuẩn bị (KDS).',
    primaryLabel: 'Tên',
    secondaryLabel: 'Thời gian dự kiến',
    tertiaryLabel: 'Preparation displays',
    numericLabel: 'Số phút mục tiêu',
  },
  category: {
    title: 'Danh mục sản phẩm PoS',
    emptyTitle: 'Thêm danh mục PoS',
    emptyDesc: 'Phân nhóm sản phẩm để dễ tìm trên màn hình bán hàng và tự phục vụ.',
    primaryLabel: 'Danh mục sản phẩm PoS',
    secondaryLabel: 'Danh mục chính',
    tertiaryLabel: 'Khóa học',
    flagLabel: 'Có sẵn trong tự phục vụ',
  },
  product_tag: {
    title: 'Thẻ sản phẩm',
    emptyTitle: 'Xác định một thẻ mới',
    emptyDesc: 'Thẻ được sử dụng để tìm kiếm sản phẩm cho một giao diện nhất định.',
    primaryLabel: 'Tên',
    secondaryLabel: 'Mẫu sản phẩm',
    tertiaryLabel: 'Biến thể sản phẩm',
    flagLabel: 'Visible to customers',
  },
  course: {
    title: 'Khóa học',
    emptyTitle: 'Add courses',
    emptyDesc: 'Assign products to courses like starter, main or dessert to ensure dishes are prepared and served in the correct order.',
    primaryLabel: 'Course Name',
    secondaryLabel: 'POS Category',
  },
  combo: {
    title: 'Lựa chọn combo',
    emptyTitle: 'Add combo choices',
    emptyDesc: 'Build flexible product combinations.',
    primaryLabel: 'Tên',
    secondaryLabel: 'Sản phẩm trong combo',
    numericLabel: 'Giá combo',
  },
  prep_display: {
    title: 'Hiển thị chuẩn bị',
    emptyTitle: 'Bạn cần một giao diện màn hình cảm ứng để quản lý đơn hàng?',
    emptyDesc: 'Các sản phẩm và danh mục khác nhau được gửi đến các máy tính bảng và màn hình khác nhau.',
    primaryLabel: 'Tên màn hình',
    secondaryLabel: 'Danh mục theo dõi',
    tertiaryLabel: 'Ghi chú hiển thị',
  },
};

export function filterConfigsByType(configs: PosConfigItem[], type: PosConfigType): PosConfigItem[] {
  return configs.filter((c) => c.configType === type);
}
