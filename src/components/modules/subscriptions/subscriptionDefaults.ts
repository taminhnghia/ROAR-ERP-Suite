import {
  Subscription,
  SubscriptionCloseReason,
  SubscriptionInvoiceStatus,
  SubscriptionMrrEventType,
  SubscriptionPlan,
  SubscriptionStage,
} from '../../../types/erp';

export const SUBSCRIPTION_STAGE_META: Record<
  SubscriptionStage,
  { label: string; badgeClass: string; dotColor: string; order: number }
> = {
  draft: {
    label: 'Báo giá',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    dotColor: '#64748b',
    order: 0,
  },
  sent: {
    label: 'Báo giá đã gửi',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    dotColor: '#0284c7',
    order: 1,
  },
  in_progress: {
    label: 'Đang thực hiện',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotColor: '#059669',
    order: 2,
  },
  paused: {
    label: 'Đã tạm ngừng',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    dotColor: '#d97706',
    order: 3,
  },
  upsell: {
    label: 'Đơn bán thêm',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
    dotColor: '#7c3aed',
    order: 4,
  },
  renewal: {
    label: 'Báo giá gia hạn',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
    dotColor: '#0d9488',
    order: 5,
  },
  churned: {
    label: 'Đã ngừng đăng ký',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotColor: '#e11d48',
    order: 6,
  },
};

export const SUBSCRIPTION_INVOICE_STATUS_META: Record<
  SubscriptionInvoiceStatus,
  { label: string; badgeClass: string }
> = {
  to_invoice: {
    label: 'Cần xuất hoá đơn',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  invoiced: {
    label: 'Đã xuất hoá đơn hết',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  upsell: {
    label: 'Cơ hội bán thêm',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
  },
  nothing: {
    label: 'Không có hóa đơn cần xuất',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

export const MRR_EVENT_META: Record<
  SubscriptionMrrEventType,
  { label: string; color: string }
> = {
  new: { label: 'Mới', color: '#714B67' },
  expansion: { label: 'Mở rộng', color: '#00A09D' },
  reactivation: { label: 'Kích hoạt lại', color: '#0284c7' },
  contraction: { label: 'Thu hẹp', color: '#f59e0b' },
  churn: { label: 'Ngừng đăng ký', color: '#e11d48' },
};

export const PERIOD_UNIT_LABELS: Record<'day' | 'week' | 'month' | 'year', string> = {
  day: 'ngày',
  week: 'tuần',
  month: 'Tháng',
  year: 'năm',
};

export const DEFAULT_PLAN_PRESETS: Array<
  Pick<
    SubscriptionPlan,
    | 'name'
    | 'billingPeriodCount'
    | 'billingPeriodUnit'
    | 'autoCloseDays'
    | 'portalRenew'
    | 'portalClose'
    | 'portalPause'
    | 'isActive'
  >
> = [
  {
    name: 'Hàng tháng',
    billingPeriodCount: 1,
    billingPeriodUnit: 'month',
    autoCloseDays: 15,
    portalRenew: true,
    portalClose: true,
    portalPause: true,
    isActive: true,
  },
  {
    name: 'Hàng năm',
    billingPeriodCount: 1,
    billingPeriodUnit: 'year',
    autoCloseDays: 15,
    portalRenew: true,
    portalClose: false,
    portalPause: false,
    isActive: true,
  },
];

export const DEFAULT_CLOSE_REASON_PRESETS: Array<
  Pick<SubscriptionCloseReason, 'name' | 'visibleOnPortal' | 'isActive' | 'sortOrder'>
> = [
  { name: 'Gói đăng ký quá đắt đỏ', visibleOnPortal: true, isActive: true, sortOrder: 1 },
  { name: 'Gói đăng ký không đáp ứng yêu cầu của tôi', visibleOnPortal: true, isActive: true, sortOrder: 2 },
  { name: 'Đã hủy', visibleOnPortal: true, isActive: true, sortOrder: 3 },
  { name: 'Tôi không dùng nó', visibleOnPortal: true, isActive: true, sortOrder: 4 },
  { name: 'Khác', visibleOnPortal: true, isActive: true, sortOrder: 5 },
  { name: 'Gói đăng ký đã được gia hạn với một gói cước mới', visibleOnPortal: false, isActive: true, sortOrder: 6 },
  { name: 'Kết thúc hợp đồng', visibleOnPortal: false, isActive: true, sortOrder: 7 },
  { name: 'Gia hạn tự động không thành công', visibleOnPortal: false, isActive: true, sortOrder: 8 },
  { name: 'Đăng ký chưa thanh toán', visibleOnPortal: false, isActive: true, sortOrder: 9 },
  { name: 'Không xác định', visibleOnPortal: false, isActive: true, sortOrder: 10 },
];

export const DEFAULT_ACTIVITY_TYPE_PRESETS = [
  { name: 'Việc cần làm', defaultSummary: 'Việc cần làm', delayCount: 5, delayUnit: 'days' as const, category: 'default' },
  { name: 'Email', defaultSummary: 'Email', delayCount: 0, delayUnit: 'days' as const, category: 'default' },
  { name: 'Gọi', defaultSummary: 'Gọi', delayCount: 2, delayUnit: 'days' as const, category: 'phonecall' },
  { name: 'Cuộc họp', defaultSummary: 'Cuộc họp', delayCount: 0, delayUnit: 'days' as const, category: 'meeting' },
  { name: 'Tài liệu', defaultSummary: 'Tài liệu', delayCount: 5, delayUnit: 'days' as const, category: 'upload_file' },
  { name: 'Chữ ký', defaultSummary: 'Chữ ký', delayCount: 7, delayUnit: 'days' as const, category: 'sign' },
];

export function computeMrr(
  totalAmount: number,
  billingInterval: 'month' | 'year',
  billingIntervalCount: number
): number {
  const safeCount = Math.max(1, billingIntervalCount || 1);
  if (billingInterval === 'year') {
    return Math.round(totalAmount / (safeCount * 12));
  }
  return Math.round(totalAmount / safeCount);
}

export function formatShortDateVi(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!year || !month || !day) return isoDate;
  const nowYear = new Date().getFullYear();
  return year === nowYear ? `${day} thg ${month}` : `${day} thg ${month}, ${year}`;
}

export function getMonthKey(isoDate: string): string {
  if (!isoDate || isoDate.length < 7) return new Date().toISOString().slice(0, 7);
  return isoDate.slice(0, 7);
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  if (!y || !m) return monthKey;
  return `T${Number(m)}/${y}`;
}

export function formatMonthLongVi(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  if (!y || !m) return monthKey;
  return `tháng ${Number(m)} ${y}`;
}

export function monthDiff(fromKey: string, toKey: string): number {
  const [fy, fm] = fromKey.split('-').map(Number);
  const [ty, tm] = toKey.split('-').map(Number);
  if (!fy || !fm || !ty || !tm) return 0;
  return (ty - fy) * 12 + (tm - fm);
}

export function addMonthsToKey(monthKey: string, offset: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + offset, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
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

export interface SubscriptionSettings {
  autoCloseOverdue: boolean;
  defaultAutoCloseDays: number;
  onlinePayment: boolean;
  onlineSignature: boolean;
  autoInvoice: boolean;
  renewalReminderDays: number;
  defaultPlanName: string;
}

export const DEFAULT_SUBSCRIPTION_SETTINGS: SubscriptionSettings = {
  autoCloseOverdue: true,
  defaultAutoCloseDays: 15,
  onlinePayment: true,
  onlineSignature: true,
  autoInvoice: true,
  renewalReminderDays: 7,
  defaultPlanName: 'Hàng tháng',
};

const SETTINGS_STORAGE_KEY = 'roar_erp_subscription_settings_v1';

export function loadSubscriptionSettings(): SubscriptionSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SUBSCRIPTION_SETTINGS;
    return { ...DEFAULT_SUBSCRIPTION_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SUBSCRIPTION_SETTINGS;
  }
}

export function saveSubscriptionSettings(settings: SubscriptionSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function buildDemoSubscriptions(
  userDisplayName: string
): Array<Omit<Subscription, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>> {
  const now = new Date();
  const isoOffsetDays = (days: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  };
  return [
    {
      refNumber: 'SUB0001',
      recordType: 'subscription',
      parentSubscriptionId: '',
      customerName: 'Công ty TNHH Cà phê Highlands Demo',
      customerEmail: 'muahang@highlands.demo',
      salespersonName: userDisplayName || 'Minh Nghĩa',
      planId: '',
      planName: 'Hàng tháng',
      billingInterval: 'month',
      billingIntervalCount: 1,
      mrrAmount: 18500000,
      totalAmount: 18500000,
      nextInvoiceDate: isoOffsetDays(12),
      startDate: isoOffsetDays(-120),
      endDate: '',
      orderDate: isoOffsetDays(-120),
      promisedDelivery: isoOffsetDays(-115),
      activitySummary: 'Gọi chăm sóc quý IV',
      stage: 'in_progress',
      invoiceStatus: 'invoiced',
      mrrEventType: 'new',
      closeReason: '',
      templateName: 'Gói cung ứng hạt định kỳ',
      autoRenew: true,
      notes: 'Giao 50kg Arabica rang mộc vào ngày 01 hàng tháng.',
      items: [
        { productId: '', productName: 'Cung ứng Arabica rang mộc 50kg/tháng', qty: 1, unitPrice: 18500000, subtotal: 18500000 },
      ],
      scope: 'company',
    },
    {
      refNumber: 'SUB0002',
      recordType: 'subscription',
      parentSubscriptionId: '',
      customerName: 'Chuỗi Bistro Sài Gòn',
      customerEmail: 'ketoan@bistrosaigon.vn',
      salespersonName: userDisplayName || 'Minh Nghĩa',
      planId: '',
      planName: 'Hàng tháng',
      billingInterval: 'month',
      billingIntervalCount: 1,
      mrrAmount: 12000000,
      totalAmount: 12000000,
      nextInvoiceDate: isoOffsetDays(-3),
      startDate: isoOffsetDays(-90),
      endDate: '',
      orderDate: isoOffsetDays(-90),
      promisedDelivery: isoOffsetDays(-85),
      activitySummary: 'Nhắc thanh toán hóa đơn kỳ này',
      stage: 'renewal',
      invoiceStatus: 'to_invoice',
      mrrEventType: 'expansion',
      closeReason: '',
      templateName: 'Gói bảo trì máy pha',
      autoRenew: true,
      notes: 'Đến hạn xuất hóa đơn định kỳ tháng này.',
      items: [
        { productId: '', productName: 'Bảo trì máy pha Espresso & vật tư lọc', qty: 1, unitPrice: 12000000, subtotal: 12000000 },
      ],
      scope: 'company',
    },
    {
      refNumber: 'SUB0003',
      recordType: 'subscription',
      parentSubscriptionId: '',
      customerName: 'Khách sạn Sunrise Đà Nẵng',
      customerEmail: 'fb@sunrisedanang.vn',
      salespersonName: 'Thomas Passot',
      planId: '',
      planName: 'Hàng năm',
      billingInterval: 'year',
      billingIntervalCount: 1,
      mrrAmount: 9500000,
      totalAmount: 114000000,
      nextInvoiceDate: isoOffsetDays(45),
      startDate: isoOffsetDays(-60),
      endDate: isoOffsetDays(305),
      orderDate: isoOffsetDays(-60),
      promisedDelivery: isoOffsetDays(-55),
      activitySummary: 'Kiểm tra chất lượng mẻ rang',
      stage: 'in_progress',
      invoiceStatus: 'invoiced',
      mrrEventType: 'new',
      closeReason: '',
      templateName: 'Hợp đồng khách sạn 12 tháng',
      autoRenew: true,
      notes: 'Thanh toán trọn gói năm, chiết khấu 10%.',
      items: [
        { productId: '', productName: 'Gói cung ứng Cà phê & Trà khách sạn (Năm)', qty: 1, unitPrice: 114000000, subtotal: 114000000 },
      ],
      scope: 'company',
    },
    {
      refNumber: 'SUB0004',
      recordType: 'subscription',
      parentSubscriptionId: '',
      customerName: 'Văn phòng Lumina Tech',
      customerEmail: 'admin@luminatech.vn',
      salespersonName: 'Henry Campbell',
      planId: '',
      planName: 'Hàng tháng',
      billingInterval: 'month',
      billingIntervalCount: 1,
      mrrAmount: 6500000,
      totalAmount: 6500000,
      nextInvoiceDate: isoOffsetDays(20),
      startDate: isoOffsetDays(-150),
      endDate: '',
      orderDate: isoOffsetDays(-150),
      promisedDelivery: isoOffsetDays(-148),
      activitySummary: 'Khách tạm hoãn do sửa văn phòng',
      stage: 'paused',
      invoiceStatus: 'nothing',
      mrrEventType: 'contraction',
      closeReason: '',
      templateName: '',
      autoRenew: false,
      notes: 'Dự kiến mở lại vào đầu tháng sau.',
      items: [
        { productId: '', productName: 'Gói cà phê văn phòng 20kg/tháng', qty: 1, unitPrice: 6500000, subtotal: 6500000 },
      ],
      scope: 'company',
    },
    {
      refNumber: 'SUB0005',
      recordType: 'subscription',
      parentSubscriptionId: '',
      customerName: 'Tiệm Bánh Mây Trắng',
      customerEmail: 'owner@maytrang.vn',
      salespersonName: 'Carrie Helle',
      planId: '',
      planName: 'Hàng tháng',
      billingInterval: 'month',
      billingIntervalCount: 1,
      mrrAmount: 4200000,
      totalAmount: 4200000,
      nextInvoiceDate: '',
      startDate: isoOffsetDays(-180),
      endDate: isoOffsetDays(-30),
      orderDate: isoOffsetDays(-180),
      promisedDelivery: isoOffsetDays(-175),
      activitySummary: 'Đã thu hồi máy cho thuê',
      stage: 'churned',
      invoiceStatus: 'nothing',
      mrrEventType: 'churn',
      closeReason: 'Gói đăng ký quá đắt đỏ',
      templateName: '',
      autoRenew: false,
      notes: 'Khách ngừng dịch vụ sau 5 tháng.',
      items: [
        { productId: '', productName: 'Gói cà phê phin đặc sản', qty: 1, unitPrice: 4200000, subtotal: 4200000 },
      ],
      scope: 'company',
    },
    {
      refNumber: 'QUO-SUB01',
      recordType: 'quotation',
      parentSubscriptionId: '',
      customerName: 'Tập đoàn Bất động sản Nam Á',
      customerEmail: 'procurement@nama.vn',
      salespersonName: userDisplayName || 'Minh Nghĩa',
      planId: '',
      planName: 'Hàng tháng',
      billingInterval: 'month',
      billingIntervalCount: 1,
      mrrAmount: 15000000,
      totalAmount: 15000000,
      nextInvoiceDate: isoOffsetDays(7),
      startDate: isoOffsetDays(1),
      endDate: '',
      orderDate: isoOffsetDays(-2),
      promisedDelivery: isoOffsetDays(7),
      activitySummary: 'Gửi mẫu thử rang đậm',
      stage: 'draft',
      invoiceStatus: 'nothing',
      mrrEventType: 'new',
      closeReason: '',
      templateName: 'Gói cung ứng văn phòng VIP',
      autoRenew: true,
      notes: 'Báo giá 3 tầng văn phòng tại Quận 1.',
      items: [
        { productId: '', productName: 'Gói cà phê hạt văn phòng VIP', qty: 3, unitPrice: 5000000, subtotal: 15000000 },
      ],
      scope: 'company',
    },
    {
      refNumber: 'UPS0001',
      recordType: 'upsell',
      parentSubscriptionId: '',
      customerName: 'Công ty TNHH Cà phê Highlands Demo',
      customerEmail: 'muahang@highlands.demo',
      salespersonName: userDisplayName || 'Minh Nghĩa',
      planId: '',
      planName: 'Hàng tháng',
      billingInterval: 'month',
      billingIntervalCount: 1,
      mrrAmount: 5500000,
      totalAmount: 5500000,
      nextInvoiceDate: isoOffsetDays(10),
      startDate: isoOffsetDays(-5),
      endDate: '',
      orderDate: isoOffsetDays(-5),
      promisedDelivery: isoOffsetDays(3),
      activitySummary: 'Xác nhận thêm gói máy xay',
      stage: 'upsell',
      invoiceStatus: 'upsell',
      mrrEventType: 'expansion',
      closeReason: '',
      templateName: '',
      autoRenew: true,
      notes: 'Bổ sung 15kg Robusta Honey mỗi tháng.',
      items: [
        { productId: '', productName: 'Bổ sung Robusta Honey 15kg/tháng', qty: 1, unitPrice: 5500000, subtotal: 5500000 },
      ],
      scope: 'company',
    },
  ];
}
