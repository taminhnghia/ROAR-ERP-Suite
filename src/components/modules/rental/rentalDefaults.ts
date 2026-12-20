import {
  RentalCategory,
  RentalDurationUnit,
  RentalInvoiceStatus,
  RentalOrder,
  RentalOrderStatus,
} from '../../../types/erp';

export const RENTAL_STATUS_META: Record<
  RentalOrderStatus,
  { label: string; badgeClass: string; barColor: string }
> = {
  draft: {
    label: 'Báo giá',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    barColor: '#94a3b8',
  },
  sent: {
    label: 'Báo giá đã gửi',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    barColor: '#0284c7',
  },
  reserved: {
    label: 'Đã đặt trước',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
    barColor: '#00A09D',
  },
  picked_up: {
    label: 'Đang thuê',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    barColor: '#e69f5c',
  },
  returned: {
    label: 'Đã trả',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    barColor: '#10b981',
  },
  cancelled: {
    label: 'Đã hủy',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    barColor: '#e11d48',
  },
};

export const RENTAL_INVOICE_STATUS_META: Record<
  RentalInvoiceStatus,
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

export const DURATION_UNIT_LABELS: Record<RentalDurationUnit, string> = {
  hour: 'giờ',
  day: 'ngày',
  week: 'tuần',
  month: 'tháng',
};

export const DEFAULT_RENTAL_CATEGORY_PRESETS: Array<
  Pick<RentalCategory, 'name' | 'parentName' | 'description'>
> = [
  { name: 'Deliveries', parentName: '', description: 'Phí vận chuyển và giao nhận thiết bị.' },
  { name: 'Donations', parentName: '', description: 'Khoản tài trợ hoặc đóng góp thiết bị.' },
  { name: 'Dịch vụ', parentName: '', description: 'Dịch vụ kỹ thuật, lắp đặt và bảo trì kèm theo.' },
  { name: 'Dịch vụ / Events', parentName: 'Dịch vụ', description: 'Gói thiết bị phục vụ sự kiện và hội thảo.' },
  { name: 'Expenses', parentName: '', description: 'Chi phí phụ trợ phát sinh khi cho thuê.' },
  { name: 'Hàng hóa', parentName: '', description: 'Máy móc, thiết bị và vật tư cho thuê.' },
  { name: 'Ẩm thực', parentName: '', description: 'Dụng cụ quầy bar, pha chế và thiết bị ẩm thực.' },
];

export interface RentalSettings {
  defaultDepositPercent: number;
  lateFeePerDayPercent: number;
  autoLateFee: boolean;
  onlineBooking: boolean;
  requirePickupSignature: boolean;
  autoInvoiceOnReturn: boolean;
  reminderHoursBeforeReturn: number;
  defaultDurationUnit: RentalDurationUnit;
}

export const DEFAULT_RENTAL_SETTINGS: RentalSettings = {
  defaultDepositPercent: 30,
  lateFeePerDayPercent: 20,
  autoLateFee: true,
  onlineBooking: true,
  requirePickupSignature: true,
  autoInvoiceOnReturn: true,
  reminderHoursBeforeReturn: 24,
  defaultDurationUnit: 'day',
};

const RENTAL_SETTINGS_KEY = 'roar_erp_rental_settings_v1';

export function loadRentalSettings(): RentalSettings {
  try {
    const raw = localStorage.getItem(RENTAL_SETTINGS_KEY);
    if (!raw) return DEFAULT_RENTAL_SETTINGS;
    return { ...DEFAULT_RENTAL_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_RENTAL_SETTINGS;
  }
}

export function saveRentalSettings(settings: RentalSettings): void {
  try {
    localStorage.setItem(RENTAL_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function diffDaysISO(startIso: string, endIso: string): number {
  if (!startIso || !endIso) return 1;
  const s = new Date(`${startIso}T00:00:00`).getTime();
  const e = new Date(`${endIso}T00:00:00`).getTime();
  if (Number.isNaN(s) || Number.isNaN(e)) return 1;
  return Math.max(1, Math.round((e - s) / 86400000));
}

export function isRentalLate(order: RentalOrder, today: string): boolean {
  if (order.status === 'picked_up' && order.returnDate && order.returnDate < today) {
    return true;
  }
  if (order.status === 'reserved' && order.pickupDate && order.pickupDate < today) {
    return true;
  }
  return false;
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

export function formatDateDMY(isoDate: string): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export function addDaysISO(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function computeLateFee(
  order: RentalOrder,
  actualReturnIso: string,
  lateFeePerDayPercent: number
): number {
  if (!order.returnDate || !actualReturnIso || actualReturnIso <= order.returnDate) return 0;
  const lateDays = diffDaysISO(order.returnDate, actualReturnIso);
  const dailyBase = order.durationUnit === 'day' ? order.unitPrice : order.totalAmount / Math.max(1, diffDaysISO(order.pickupDate, order.returnDate));
  return Math.round(dailyBase * order.quantity * (lateFeePerDayPercent / 100) * lateDays);
}

export function exportRentalCsv(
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

export function buildDemoRentalOrders(
  userDisplayName: string
): Array<Omit<RentalOrder, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>> {
  const now = new Date();
  const isoOffset = (days: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + days);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  };
  const sp = userDisplayName || 'Minh Nghĩa';
  return [
    {
      orderNumber: 'RNT0001',
      customerName: 'Wood Corner Events',
      customerEmail: 'events@woodcorner.vn',
      customerPhone: '0901234567',
      salespersonName: sp,
      productId: '',
      productName: 'Máy chiếu 4K Epson Laser',
      quantity: 2,
      pickupDate: isoOffset(0),
      returnDate: isoOffset(4),
      actualReturnDate: '',
      durationUnit: 'day',
      durationCount: 4,
      unitPrice: 850000,
      depositAmount: 2040000,
      lateFee: 0,
      totalAmount: 6800000,
      status: 'reserved',
      invoiceStatus: 'to_invoice',
      templateName: 'Gói thiết bị sự kiện',
      notes: 'Giao kèm màn chiếu 150 inch và dây HDMI 15m.',
      items: [
        { productId: '', productName: 'Máy chiếu 4K Epson Laser (4 ngày)', qty: 2, unitPrice: 3400000, subtotal: 6800000 },
      ],
      scope: 'company',
    },
    {
      orderNumber: 'RNT0002',
      customerName: 'Công ty Truyền thông Lumina',
      customerEmail: 'ops@luminatech.vn',
      customerPhone: '0908765432',
      salespersonName: sp,
      productId: '',
      productName: 'Máy pha Espresso La Marzocco 2 Group',
      quantity: 1,
      pickupDate: isoOffset(-5),
      returnDate: isoOffset(2),
      actualReturnDate: '',
      durationUnit: 'day',
      durationCount: 7,
      unitPrice: 1200000,
      depositAmount: 5000000,
      lateFee: 0,
      totalAmount: 8400000,
      status: 'picked_up',
      invoiceStatus: 'invoiced',
      templateName: '',
      notes: 'Phục vụ gian hàng triển lãm SECC Quận 7.',
      items: [
        { productId: '', productName: 'Máy pha Espresso La Marzocco 2 Group (7 ngày)', qty: 1, unitPrice: 8400000, subtotal: 8400000 },
      ],
      scope: 'company',
    },
    {
      orderNumber: 'RNT0003',
      customerName: 'Khách sạn Sunrise Đà Nẵng',
      customerEmail: 'fb@sunrisedanang.vn',
      customerPhone: '0913456789',
      salespersonName: 'Henry Campbell',
      productId: '',
      productName: 'Máy in thẻ & badge sự kiện',
      quantity: 3,
      pickupDate: isoOffset(-6),
      returnDate: isoOffset(-1),
      actualReturnDate: '',
      durationUnit: 'day',
      durationCount: 5,
      unitPrice: 400000,
      depositAmount: 1800000,
      lateFee: 0,
      totalAmount: 6000000,
      status: 'picked_up',
      invoiceStatus: 'to_invoice',
      templateName: '',
      notes: 'Quá hạn trả 1 ngày — cần liên hệ thu hồi thiết bị.',
      items: [
        { productId: '', productName: 'Máy in thẻ & badge sự kiện (5 ngày)', qty: 3, unitPrice: 2000000, subtotal: 6000000 },
      ],
      scope: 'company',
    },
    {
      orderNumber: 'RNT0004',
      customerName: 'Bistro Sài Gòn',
      customerEmail: 'ketoan@bistrosaigon.vn',
      customerPhone: '0987654321',
      salespersonName: 'Thomas Passot',
      productId: '',
      productName: 'Máy xay cà phê Mahlkönig E65S',
      quantity: 1,
      pickupDate: isoOffset(3),
      returnDate: isoOffset(10),
      actualReturnDate: '',
      durationUnit: 'week',
      durationCount: 1,
      unitPrice: 2500000,
      depositAmount: 2000000,
      lateFee: 0,
      totalAmount: 2500000,
      status: 'draft',
      invoiceStatus: 'nothing',
      templateName: '',
      notes: 'Báo giá thuê dự phòng trong thời gian bảo dưỡng máy chính.',
      items: [
        { productId: '', productName: 'Máy xay cà phê Mahlkönig E65S (1 tuần)', qty: 1, unitPrice: 2500000, subtotal: 2500000 },
      ],
      scope: 'company',
    },
    {
      orderNumber: 'RNT0005',
      customerName: 'Tập đoàn Nam Á',
      customerEmail: 'admin@nama.vn',
      customerPhone: '0933221100',
      salespersonName: sp,
      productId: '',
      productName: 'Bộ loa hội nghị JBL PartyBox',
      quantity: 2,
      pickupDate: isoOffset(-14),
      returnDate: isoOffset(-11),
      actualReturnDate: isoOffset(-11),
      durationUnit: 'day',
      durationCount: 3,
      unitPrice: 600000,
      depositAmount: 1000000,
      lateFee: 0,
      totalAmount: 3600000,
      status: 'returned',
      invoiceStatus: 'invoiced',
      templateName: 'Gói thiết bị sự kiện',
      notes: 'Đã nghiệm thu trả đủ thiết bị nguyên vẹn.',
      items: [
        { productId: '', productName: 'Bộ loa hội nghị JBL PartyBox (3 ngày)', qty: 2, unitPrice: 1800000, subtotal: 3600000 },
      ],
      scope: 'company',
    },
  ];
}
