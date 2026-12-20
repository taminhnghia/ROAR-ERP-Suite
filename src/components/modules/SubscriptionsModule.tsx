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
  Check,
  Clock,
  Columns3,
  Filter,
  Heart,
  List,
  Pause,
  Play,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Sparkles,
  Table2,
  Trash2,
  TrendingUp,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import {
  Contact,
  CrmActivityPlan,
  CrmActivityType,
  Product,
  RoleDefinition,
  SalesOrderItem,
  SalesQuotationTemplate,
  Subscription,
  SubscriptionCloseReason,
  SubscriptionInvoiceStatus,
  SubscriptionMrrEventType,
  SubscriptionPlan,
  SubscriptionRecordType,
  SubscriptionStage,
} from '../../types/erp';
import { formatVND, plusDaysISO, sanitizeId, todayISO } from '../../utils/format';
import { SubscriptionAnalytics } from './subscriptions/SubscriptionAnalytics';
import {
  buildDemoSubscriptions,
  computeMrr,
  DEFAULT_ACTIVITY_TYPE_PRESETS,
  DEFAULT_CLOSE_REASON_PRESETS,
  DEFAULT_PLAN_PRESETS,
  formatShortDateVi,
  loadSubscriptionSettings,
  PERIOD_UNIT_LABELS,
  saveSubscriptionSettings,
  SUBSCRIPTION_INVOICE_STATUS_META,
  SUBSCRIPTION_STAGE_META,
  SubscriptionSettings,
} from './subscriptions/subscriptionDefaults';

interface SubscriptionsModuleProps {
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  uid: string;
  userDisplayName: string;
  isAdmin: boolean;
  role: RoleDefinition;
  subscriptions: Subscription[];
  plans: SubscriptionPlan[];
  closeReasons: SubscriptionCloseReason[];
  products: Product[];
  contacts: Contact[];
  templates: SalesQuotationTemplate[];
  activityTypes: CrmActivityType[];
  activityPlans: CrmActivityPlan[];
  onNavigateModule: (moduleId: string, tab?: string) => void;
}

type MainViewMode = 'list' | 'kanban' | 'calendar' | 'graph' | 'pivot' | 'cohort' | 'activity';

const EMPTY_FORM = {
  refNumber: '',
  recordType: 'subscription' as SubscriptionRecordType,
  parentSubscriptionId: '',
  customerName: '',
  customerEmail: '',
  salespersonName: '',
  planId: '',
  planName: 'Hàng tháng',
  billingInterval: 'month' as 'month' | 'year',
  billingIntervalCount: 1,
  totalAmount: 0,
  nextInvoiceDate: '',
  startDate: todayISO(),
  endDate: '',
  orderDate: todayISO(),
  promisedDelivery: plusDaysISO(7),
  activitySummary: '',
  stage: 'draft' as SubscriptionStage,
  invoiceStatus: 'nothing' as SubscriptionInvoiceStatus,
  mrrEventType: 'new' as SubscriptionMrrEventType,
  closeReason: '',
  templateName: '',
  autoRenew: true,
  notes: '',
  items: [] as SalesOrderItem[],
};

export const SubscriptionsModule: React.FC<SubscriptionsModuleProps> = ({
  activeTab,
  onSelectTab,
  uid,
  userDisplayName,
  isAdmin,
  role,
  subscriptions,
  plans,
  closeReasons,
  products,
  contacts,
  templates,
  activityTypes,
  activityPlans,
  onNavigateModule,
}) => {
  const canCreate = isAdmin || role.salesCreate || role.salesEdit;
  const canEdit = isAdmin || role.salesEdit;
  const canDelete = isAdmin || role.salesDelete;

  const [viewMode, setViewMode] = useState<MainViewMode>('list');
  const [productViewMode, setProductViewMode] = useState<'kanban' | 'list' | 'activity'>('kanban');
  const [customerViewMode, setCustomerViewMode] = useState<'list' | 'kanban'>('list');
  const [search, setSearch] = useState('');
  const [filterChipActive, setFilterChipActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    setFilterChipActive(true);
    setSelectedIds([]);
    setSearch('');
    setFeedback(null);
  }, [activeTab]);

  // Form modal
  const [showSubModal, setShowSubModal] = useState(false);
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });

  // Close reason dialog
  const [closingSub, setClosingSub] = useState<Subscription | null>(null);
  const [selectedCloseReason, setSelectedCloseReason] = useState('');

  // Config modals
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [planForm, setPlanForm] = useState({
    name: '',
    billingPeriodCount: 1,
    billingPeriodUnit: 'month' as 'day' | 'week' | 'month' | 'year',
    autoCloseDays: 15,
    portalRenew: true,
    portalClose: true,
    portalPause: true,
  });

  const [showReasonModal, setShowReasonModal] = useState(false);
  const [reasonName, setReasonName] = useState('');
  const [reasonVisiblePortal, setReasonVisiblePortal] = useState(true);

  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [templateValidityDays, setTemplateValidityDays] = useState(30);
  const [templateNotes, setTemplateNotes] = useState('');

  const [showActTypeModal, setShowActTypeModal] = useState(false);
  const [actTypeName, setActTypeName] = useState('');
  const [actTypeSummary, setActTypeSummary] = useState('');
  const [actTypeDelay, setActTypeDelay] = useState(3);

  const [showActPlanModal, setShowActPlanModal] = useState(false);
  const [actPlanName, setActPlanName] = useState('');
  const [actPlanActivities, setActPlanActivities] = useState('Báo giá gia hạn, Kiểm tra hài lòng');

  const [showProductModal, setShowProductModal] = useState(false);
  const [prodName, setProdName] = useState('');
  const [prodPrice, setProdPrice] = useState(1000000);
  const [prodSku, setProdSku] = useState('');

  // Settings (persisted cleanly in localStorage)
  const [settings, setSettings] = useState<SubscriptionSettings>(() => loadSubscriptionSettings());

  const showToast = (msg: string) => {
    setFeedback(msg);
  };

  // Filtered subscriptions per active tab
  const filteredSubs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const today = todayISO();
    return subscriptions.filter((s) => {
      if (activeTab === 'subscriptions') {
        if (filterChipActive && s.stage !== 'in_progress' && s.stage !== 'paused') {
          return false;
        }
      } else if (activeTab === 'quotations') {
        if (s.recordType !== 'quotation' && s.stage !== 'draft' && s.stage !== 'sent') {
          return false;
        }
        if (filterChipActive && userDisplayName && s.salespersonName && s.salespersonName !== userDisplayName) {
          return false;
        }
      } else if (activeTab === 'renewals') {
        const isDue =
          s.invoiceStatus === 'to_invoice' ||
          s.stage === 'renewal' ||
          (s.stage === 'in_progress' && s.nextInvoiceDate && s.nextInvoiceDate <= today);
        if (filterChipActive && !isDue) return false;
        if (!filterChipActive && s.recordType === 'quotation') return false;
      } else if (activeTab === 'upsells') {
        if (s.recordType !== 'upsell' && s.stage !== 'upsell') return false;
      }

      if (!q) return true;
      return (
        s.refNumber.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        s.salespersonName.toLowerCase().includes(q) ||
        s.planName.toLowerCase().includes(q) ||
        s.activitySummary.toLowerCase().includes(q)
      );
    });
  }, [subscriptions, activeTab, filterChipActive, search, userDisplayName]);

  const effectivePlans = plans.length > 0 ? plans : [];
  const effectiveCloseReasons = useMemo(
    () => [...closeReasons].sort((a, b) => a.sortOrder - b.sortOrder),
    [closeReasons]
  );

  const openNewSubscription = (
    recordType: SubscriptionRecordType = activeTab === 'quotations'
      ? 'quotation'
      : activeTab === 'upsells'
      ? 'upsell'
      : 'subscription',
    parent?: Subscription
  ) => {
    const defaultPlan = plans[0];
    const seq = String(subscriptions.length + 1).padStart(4, '0');
    const prefix = recordType === 'quotation' ? 'QUO-SUB' : recordType === 'upsell' ? 'UPS' : 'SUB';
    setEditingSubId(null);
    setForm({
      ...EMPTY_FORM,
      refNumber: `${prefix}${seq}`,
      recordType,
      parentSubscriptionId: parent ? parent.id : '',
      customerName: parent ? parent.customerName : '',
      customerEmail: parent ? parent.customerEmail : '',
      salespersonName: userDisplayName || 'Quản trị viên',
      planId: defaultPlan?.id || '',
      planName: parent?.planName || defaultPlan?.name || 'Hàng tháng',
      billingInterval: parent?.billingInterval || (defaultPlan?.billingPeriodUnit === 'year' ? 'year' : 'month'),
      billingIntervalCount: defaultPlan?.billingPeriodCount || 1,
      nextInvoiceDate: plusDaysISO(30),
      startDate: todayISO(),
      orderDate: todayISO(),
      promisedDelivery: plusDaysISO(7),
      stage: recordType === 'quotation' ? 'draft' : recordType === 'upsell' ? 'upsell' : 'in_progress',
      invoiceStatus: recordType === 'upsell' ? 'upsell' : recordType === 'subscription' ? 'to_invoice' : 'nothing',
      mrrEventType: recordType === 'upsell' ? 'expansion' : 'new',
      totalAmount: 0,
      items: [],
    });
    setShowSubModal(true);
  };

  const openEditSubscription = (sub: Subscription) => {
    setEditingSubId(sub.id);
    setForm({
      refNumber: sub.refNumber,
      recordType: sub.recordType,
      parentSubscriptionId: sub.parentSubscriptionId,
      customerName: sub.customerName,
      customerEmail: sub.customerEmail,
      salespersonName: sub.salespersonName,
      planId: sub.planId,
      planName: sub.planName,
      billingInterval: sub.billingInterval,
      billingIntervalCount: sub.billingIntervalCount,
      totalAmount: sub.totalAmount,
      nextInvoiceDate: sub.nextInvoiceDate,
      startDate: sub.startDate,
      endDate: sub.endDate,
      orderDate: sub.orderDate,
      promisedDelivery: sub.promisedDelivery,
      activitySummary: sub.activitySummary,
      stage: sub.stage,
      invoiceStatus: sub.invoiceStatus,
      mrrEventType: sub.mrrEventType,
      closeReason: sub.closeReason,
      templateName: sub.templateName,
      autoRenew: sub.autoRenew,
      notes: sub.notes,
      items: sub.items || [],
    });
    setShowSubModal(true);
  };

  const handleAddLineItem = () => {
    if (form.items.length >= 20) return;
    const prod = products[0];
    setForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          productId: prod?.id || '',
          productName: prod?.name || 'Dịch vụ định kỳ',
          qty: 1,
          unitPrice: prod?.salePrice || 1000000,
          subtotal: prod?.salePrice || 1000000,
        },
      ],
    }));
  };

  const handleSaveSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.customerName.trim() || !form.refNumber.trim()) return;
    const itemsTotal = form.items.reduce((acc, it) => acc + (Number(it.subtotal) || 0), 0);
    const totalAmount = itemsTotal > 0 ? itemsTotal : Math.max(0, Number(form.totalAmount) || 0);
    const mrrAmount = computeMrr(totalAmount, form.billingInterval, form.billingIntervalCount);

    const payload = {
      refNumber: form.refNumber.trim().slice(0, 40),
      recordType: form.recordType,
      parentSubscriptionId: form.parentSubscriptionId.slice(0, 128),
      customerName: form.customerName.trim().slice(0, 120),
      customerEmail: form.customerEmail.trim().slice(0, 160),
      salespersonName: (form.salespersonName || userDisplayName).trim().slice(0, 120),
      planId: form.planId.slice(0, 128),
      planName: form.planName.trim().slice(0, 100),
      billingInterval: form.billingInterval,
      billingIntervalCount: Math.max(1, Math.min(120, Number(form.billingIntervalCount) || 1)),
      mrrAmount,
      totalAmount,
      nextInvoiceDate: form.nextInvoiceDate.slice(0, 20),
      startDate: form.startDate.slice(0, 20),
      endDate: form.endDate.slice(0, 20),
      orderDate: form.orderDate.slice(0, 20),
      promisedDelivery: form.promisedDelivery.slice(0, 20),
      activitySummary: form.activitySummary.trim().slice(0, 200),
      stage: form.stage,
      invoiceStatus: form.invoiceStatus,
      mrrEventType: form.mrrEventType,
      closeReason: form.closeReason.trim().slice(0, 160),
      templateName: form.templateName.trim().slice(0, 120),
      autoRenew: Boolean(form.autoRenew),
      notes: form.notes.trim().slice(0, 500),
      items: form.items.slice(0, 20),
      scope: 'company' as const,
    };

    setBusy(true);
    try {
      if (editingSubId) {
        await updateDoc(doc(db, 'subscriptions', editingSubId), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        showToast(`Đã cập nhật đăng ký ${payload.refNumber}.`);
      } else {
        const newId = sanitizeId('sub');
        await setDoc(doc(db, 'subscriptions', newId), {
          ...payload,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast(`Đã tạo mới ${payload.refNumber}.`);
      }
      setShowSubModal(false);
    } catch (err) {
      handleFirestoreError(
        err,
        editingSubId ? OperationType.UPDATE : OperationType.CREATE,
        editingSubId ? `subscriptions/${editingSubId}` : 'subscriptions'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSubscription = async (sub: Subscription) => {
    if (!canDelete && sub.ownerId !== uid) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'subscriptions', sub.id));
      setShowSubModal(false);
      showToast(`Đã xóa đăng ký ${sub.refNumber}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `subscriptions/${sub.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleQuickStageChange = async (
    sub: Subscription,
    nextStage: SubscriptionStage,
    extra: Record<string, unknown> = {}
  ) => {
    setBusy(true);
    try {
      await updateDoc(doc(db, 'subscriptions', sub.id), {
        stage: nextStage,
        ...extra,
        updatedAt: serverTimestamp(),
      });
      showToast(`Đã chuyển ${sub.refNumber} sang "${SUBSCRIPTION_STAGE_META[nextStage].label}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `subscriptions/${sub.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateInvoice = async (sub: Subscription) => {
    setBusy(true);
    try {
      const invId = sanitizeId('inv');
      const untaxed = Math.round(sub.totalAmount);
      const tax = Math.round(untaxed * 0.1);
      await setDoc(doc(db, 'invoices', invId), {
        invoiceNumber: `INV-${sub.refNumber}`,
        type: 'customer_invoice',
        partnerName: sub.customerName,
        sourceOrderNumber: sub.refNumber,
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
      await updateDoc(doc(db, 'subscriptions', sub.id), {
        invoiceStatus: 'invoiced',
        nextInvoiceDate: plusDaysISO(sub.billingInterval === 'year' ? 365 : 30),
        updatedAt: serverTimestamp(),
      });
      showToast(`Đã tạo hóa đơn nháp INV-${sub.refNumber} sang phân hệ Kế toán.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'invoices');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmCloseSubscription = async () => {
    if (!closingSub) return;
    await handleQuickStageChange(closingSub, 'churned', {
      closeReason: (selectedCloseReason || 'Khác').slice(0, 160),
      endDate: todayISO(),
      mrrEventType: 'churn',
      invoiceStatus: 'nothing',
      autoRenew: false,
    });
    setClosingSub(null);
    setSelectedCloseReason('');
  };

  // Explicit user-triggered demo seeding (guarded <= 10 docs per collection)
  const handleSeedDemoData = async () => {
    if (!canCreate) return;
    setBusy(true);
    try {
      if (plans.length === 0) {
        for (const p of DEFAULT_PLAN_PRESETS) {
          const id = sanitizeId('plan');
          await setDoc(doc(db, 'subscriptionPlans', id), {
            ...p,
            scope: 'company',
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      if (subscriptions.length === 0) {
        const demos = buildDemoSubscriptions(userDisplayName);
        for (const d of demos) {
          const id = sanitizeId('sub');
          await setDoc(doc(db, 'subscriptions', id), {
            ...d,
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      showToast('Đã khởi tạo dữ liệu mẫu cho phân hệ Đăng ký.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'subscriptions');
    } finally {
      setBusy(false);
    }
  };

  const handleSeedDefaultPlans = async () => {
    setBusy(true);
    try {
      for (const p of DEFAULT_PLAN_PRESETS) {
        await setDoc(doc(db, 'subscriptionPlans', sanitizeId('plan')), {
          ...p,
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      showToast('Đã khởi tạo 2 kế hoạch định kỳ mặc định (Hàng tháng, Hàng năm).');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'subscriptionPlans');
    } finally {
      setBusy(false);
    }
  };

  const handleSeedDefaultReasons = async () => {
    setBusy(true);
    try {
      for (const r of DEFAULT_CLOSE_REASON_PRESETS) {
        await setDoc(doc(db, 'subscriptionCloseReasons', sanitizeId('rsn')), {
          ...r,
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      showToast('Đã khởi tạo 10 lý do đóng mặc định.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'subscriptionCloseReasons');
    } finally {
      setBusy(false);
    }
  };

  const handleSeedDefaultActivityTypes = async () => {
    setBusy(true);
    try {
      for (const t of DEFAULT_ACTIVITY_TYPE_PRESETS) {
        await setDoc(doc(db, 'crmActivityTypes', sanitizeId('act')), {
          ...t,
          scope: 'company',
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      showToast('Đã khởi tạo 6 loại hoạt động mặc định.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'crmActivityTypes');
    } finally {
      setBusy(false);
    }
  };

  // Config CRUD handlers
  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planForm.name.trim()) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'subscriptionPlans', sanitizeId('plan')), {
        name: planForm.name.trim().slice(0, 100),
        billingPeriodCount: Math.max(1, Math.min(120, Number(planForm.billingPeriodCount) || 1)),
        billingPeriodUnit: planForm.billingPeriodUnit,
        autoCloseDays: Math.max(0, Math.min(365, Number(planForm.autoCloseDays) || 15)),
        portalRenew: planForm.portalRenew,
        portalClose: planForm.portalClose,
        portalPause: planForm.portalPause,
        isActive: true,
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowPlanModal(false);
      setPlanForm({
        name: '',
        billingPeriodCount: 1,
        billingPeriodUnit: 'month',
        autoCloseDays: 15,
        portalRenew: true,
        portalClose: true,
        portalPause: true,
      });
      showToast('Đã tạo kế hoạch định kỳ mới.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'subscriptionPlans');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCloseReason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reasonName.trim()) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'subscriptionCloseReasons', sanitizeId('rsn')), {
        name: reasonName.trim().slice(0, 160),
        visibleOnPortal: reasonVisiblePortal,
        isActive: true,
        sortOrder: closeReasons.length + 1,
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowReasonModal(false);
      setReasonName('');
      showToast('Đã thêm lý do đóng mới.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'subscriptionCloseReasons');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleReasonPortal = async (reason: SubscriptionCloseReason) => {
    setBusy(true);
    try {
      await updateDoc(doc(db, 'subscriptionCloseReasons', reason.id), {
        visibleOnPortal: !reason.visibleOnPortal,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `subscriptionCloseReasons/${reason.id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!templateName.trim()) return;
    setBusy(true);
    try {
      await addDoc(collection(db, 'salesQuotationTemplates'), {
        name: templateName.trim().slice(0, 120),
        templateType: 'quotation',
        validityDays: Math.max(0, Math.min(365, Number(templateValidityDays) || 30)),
        onlineSignature: true,
        onlinePayment: true,
        notes: templateNotes.trim().slice(0, 500),
        items: [],
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowTemplateModal(false);
      setTemplateName('');
      setTemplateNotes('');
      showToast('Đã tạo mẫu báo giá đăng ký mới.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'salesQuotationTemplates');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateActType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actTypeName.trim()) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'crmActivityTypes', sanitizeId('act')), {
        name: actTypeName.trim().slice(0, 80),
        defaultSummary: (actTypeSummary || actTypeName).trim().slice(0, 120),
        delayCount: Math.max(0, Math.min(365, Number(actTypeDelay) || 0)),
        delayUnit: 'days',
        category: 'default',
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowActTypeModal(false);
      setActTypeName('');
      setActTypeSummary('');
      showToast('Đã thêm loại hoạt động mới.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'crmActivityTypes');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateActPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actPlanName.trim()) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'crmActivityPlans', sanitizeId('ap')), {
        name: actPlanName.trim().slice(0, 120),
        assignedUsers: userDisplayName || 'Nhóm Sales',
        activitiesSummary: actPlanActivities.trim().slice(0, 200),
        stepsCount: actPlanActivities.split(',').filter((x) => x.trim()).length || 1,
        scope: 'company',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowActPlanModal(false);
      setActPlanName('');
      showToast('Đã tạo kế hoạch hoạt động mới.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'crmActivityPlans');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSubProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim()) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'products', sanitizeId('prd')), {
        sku: (prodSku || `SUB-${Date.now().toString().slice(-4)}`).slice(0, 40),
        name: prodName.trim().slice(0, 120),
        category: 'Đăng ký định kỳ',
        unit: 'Gói',
        costPrice: 0,
        salePrice: Math.max(0, Number(prodPrice) || 0),
        qtyOnHand: 0,
        qtyReserved: 0,
        minStock: 0,
        warehouse: 'Dịch vụ',
        status: 'active',
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowProductModal(false);
      setProdName('');
      setProdSku('');
      showToast('Đã tạo sản phẩm đăng ký mới.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'products');
    } finally {
      setBusy(false);
    }
  };

  // Report Tabs delegation
  if (
    activeTab === 'report_subscriptions' ||
    activeTab === 'report_retention' ||
    activeTab === 'report_mrr_breakdown' ||
    activeTab === 'report_mrr_timeline'
  ) {
    return (
      <>
        <SubscriptionAnalytics
          reportTab={activeTab}
          subscriptions={subscriptions}
          onOpenSubscription={openEditSubscription}
        />
        {renderSubModal()}
      </>
    );
  }

  // Helper: Empty state illustration mimicking Odoo friendly doc icon
  const renderEmptyState = (
    heading: string,
    body: string,
    ctaLabel?: string,
    onCta?: () => void,
    extraCta?: React.ReactNode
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
      <h3 className="text-base font-bold text-slate-900">{heading}</h3>
      <p className="text-xs sm:text-sm text-slate-500 mt-1.5 max-w-lg leading-relaxed">{body}</p>
      <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
        {ctaLabel && onCta && (
          <button
            type="button"
            onClick={onCta}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{ctaLabel}</span>
          </button>
        )}
        {extraCta}
      </div>
    </div>
  );

  // 1. Onboarding card for main Đăng ký empty state (matches Screenshot 1)
  const renderMainOnboarding = () => (
    <div className="py-12 px-6 flex flex-col items-center justify-center text-center">
      <div className="w-full max-w-xl bg-slate-100/90 border border-slate-200 rounded-2xl p-6 mb-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
          <div className="space-y-3 text-left">
            <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs px-3.5 py-2.5 text-xs text-slate-700">
              <span className="font-semibold text-teal-700">John Miller</span> đã đăng ký{' '}
              <span className="underline decoration-dotted">gói cơ bản</span>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs px-4 py-3 flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-slate-900">Office Cleaning</div>
                <div className="text-[11px] text-slate-500">Basic Plan</div>
              </div>
              <div className="text-right">
                <div className="text-base font-bold text-slate-900 tabular-nums">$245</div>
                <div className="text-[10px] text-slate-500">mỗi tháng</div>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs p-4 text-left">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-bold text-slate-900">MRR</span>
              <span className="text-xs font-bold text-emerald-600">+700%</span>
            </div>
            <svg viewBox="0 0 180 80" className="w-full h-20">
              <path
                d="M 10 30 Q 60 65 95 62 T 170 15 L 170 76 L 10 76 Z"
                fill="#3b82f6"
                fillOpacity="0.16"
              />
              <path
                d="M 10 30 Q 60 65 95 62 T 170 15"
                fill="none"
                stroke="#60a5fa"
                strokeWidth="2.5"
              />
              <circle cx="30" cy="40" r="3.5" fill="#60a5fa" />
              <circle cx="105" cy="61" r="3.5" fill="#60a5fa" />
              <circle cx="160" cy="20" r="3.5" fill="#60a5fa" />
            </svg>
          </div>
        </div>
      </div>
      <h3 className="text-base font-bold text-slate-900">Tạo một đăng ký mới</h3>
      <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-lg leading-relaxed">
        Tự động hóa hóa đơn và thanh toán, đơn giản hóa báo giá bán thêm, giảm tỷ lệ ngừng đăng ký và có được thông tin chi tiết (MRR, tỷ lệ ngừng đăng ký, CLTV,...)
      </p>
      {canCreate && (
        <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
          <button
            type="button"
            onClick={() => openNewSubscription('subscription')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tạo đăng ký mới</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleSeedDemoData}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer disabled:opacity-60"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#00A09D]" />
            <span>Khởi tạo dữ liệu mẫu</span>
          </button>
        </div>
      )}
    </div>
  );

  // Modal renderer
  function renderSubModal() {
    if (!showSubModal) return null;
    const itemsTotal = form.items.reduce((acc, it) => acc + (Number(it.subtotal) || 0), 0);
    const displayTotal = itemsTotal > 0 ? itemsTotal : form.totalAmount;
    const previewMrr = computeMrr(displayTotal, form.billingInterval, form.billingIntervalCount);
    const editingSub = editingSubId ? subscriptions.find((s) => s.id === editingSubId) : null;

    return (
      <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {editingSubId ? `Chi tiết ${form.refNumber}` : 'Tạo đăng ký mới'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {form.recordType === 'quotation'
                  ? 'Báo giá đăng ký định kỳ'
                  : form.recordType === 'upsell'
                  ? 'Đơn bán thêm (Upsell)'
                  : 'Hợp đồng đăng ký định kỳ'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSubModal(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {editingSub && (
            <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {editingSub.stage === 'draft' || editingSub.stage === 'sent' ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleQuickStageChange(editingSub, 'in_progress', {
                        recordType: 'subscription',
                        invoiceStatus: 'to_invoice',
                        mrrEventType: 'new',
                      }).then(() => setShowSubModal(false))
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#714B67] rounded-lg cursor-pointer"
                  >
                    <Play className="w-3 h-3" /> Xác nhận kích hoạt
                  </button>
                ) : null}
                {(editingSub.stage === 'in_progress' || editingSub.stage === 'renewal') && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleCreateInvoice(editingSub)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#00A09D] rounded-lg cursor-pointer"
                    >
                      <Receipt className="w-3 h-3" /> Xuất hóa đơn
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setShowSubModal(false);
                        openNewSubscription('upsell', editingSub);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-violet-700 bg-violet-50 border border-violet-200 rounded-lg cursor-pointer"
                    >
                      <TrendingUp className="w-3 h-3" /> Bán thêm
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handleQuickStageChange(editingSub, 'paused', {
                          mrrEventType: 'contraction',
                        }).then(() => setShowSubModal(false))
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg cursor-pointer"
                    >
                      <Pause className="w-3 h-3" /> Tạm ngừng
                    </button>
                  </>
                )}
                {editingSub.stage === 'paused' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleQuickStageChange(editingSub, 'in_progress', {
                        mrrEventType: 'reactivation',
                        invoiceStatus: 'to_invoice',
                      }).then(() => setShowSubModal(false))
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Khôi phục
                  </button>
                )}
                {editingSub.stage !== 'churned' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setShowSubModal(false);
                      setClosingSub(editingSub);
                      setSelectedCloseReason(effectiveCloseReasons[0]?.name || 'Khác');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg cursor-pointer"
                  >
                    <XCircle className="w-3 h-3" /> Đóng đăng ký
                  </button>
                )}
              </div>
              <span className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-semibold border ${SUBSCRIPTION_STAGE_META[editingSub.stage].badgeClass}`}>
                {SUBSCRIPTION_STAGE_META[editingSub.stage].label}
              </span>
            </div>
          )}

          <form onSubmit={handleSaveSubscription} className="overflow-y-auto p-6 space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Số tham chiếu *</label>
                <input
                  required
                  value={form.refNumber}
                  onChange={(e) => setForm({ ...form, refNumber: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Phân loại</label>
                <select
                  value={form.recordType}
                  onChange={(e) => setForm({ ...form, recordType: e.target.value as SubscriptionRecordType })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="subscription">Hợp đồng đăng ký</option>
                  <option value="quotation">Báo giá đăng ký</option>
                  <option value="upsell">Đơn bán thêm</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Khách hàng *</label>
                <input
                  required
                  list="sub-contacts-list"
                  value={form.customerName}
                  onChange={(e) => {
                    const matched = contacts.find((c) => c.name === e.target.value);
                    setForm({
                      ...form,
                      customerName: e.target.value,
                      customerEmail: matched?.email || form.customerEmail,
                    });
                  }}
                  placeholder="Chọn hoặc nhập tên khách hàng"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
                <datalist id="sub-contacts-list">
                  {contacts.map((c) => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Email khách hàng</label>
                <input
                  type="email"
                  value={form.customerEmail}
                  onChange={(e) => setForm({ ...form, customerEmail: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Gói cước định kỳ</label>
                <select
                  value={form.planName}
                  onChange={(e) => {
                    const p = plans.find((x) => x.name === e.target.value);
                    setForm({
                      ...form,
                      planId: p?.id || '',
                      planName: e.target.value,
                      billingInterval:
                        p?.billingPeriodUnit === 'year' || e.target.value.toLowerCase().includes('năm')
                          ? 'year'
                          : 'month',
                      billingIntervalCount: p?.billingPeriodCount || 1,
                    });
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Hàng tháng">Hàng tháng</option>
                  <option value="Hàng năm">Hàng năm</option>
                  {plans
                    .filter((p) => p.name !== 'Hàng tháng' && p.name !== 'Hàng năm')
                    .map((p) => (
                      <option key={p.id} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Chuyên viên sales</label>
                <input
                  value={form.salespersonName}
                  onChange={(e) => setForm({ ...form, salespersonName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Ngày bắt đầu</label>
                <input
                  type="date"
                  value={form.startDate}
                  onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Hóa đơn tiếp theo</label>
                <input
                  type="date"
                  value={form.nextInvoiceDate}
                  onChange={(e) => setForm({ ...form, nextInvoiceDate: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tổng giá trị kỳ (VND)</label>
                <input
                  type="number"
                  min={0}
                  disabled={form.items.length > 0}
                  value={displayTotal}
                  onChange={(e) => setForm({ ...form, totalAmount: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums disabled:bg-slate-50"
                />
                <p className="text-[11px] text-teal-700 mt-1">
                  MRR quy đổi: <strong className="tabular-nums">{formatVND(previewMrr)} / tháng</strong>
                </p>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Trạng thái đăng ký</label>
                <select
                  value={form.stage}
                  onChange={(e) => setForm({ ...form, stage: e.target.value as SubscriptionStage })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {(Object.keys(SUBSCRIPTION_STAGE_META) as SubscriptionStage[]).map((k) => (
                    <option key={k} value={k}>
                      {SUBSCRIPTION_STAGE_META[k].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Trạng thái hóa đơn</label>
                <select
                  value={form.invoiceStatus}
                  onChange={(e) =>
                    setForm({ ...form, invoiceStatus: e.target.value as SubscriptionInvoiceStatus })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {(Object.keys(SUBSCRIPTION_INVOICE_STATUS_META) as SubscriptionInvoiceStatus[]).map(
                    (k) => (
                      <option key={k} value={k}>
                        {SUBSCRIPTION_INVOICE_STATUS_META[k].label}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Hoạt động tiếp theo</label>
                <input
                  value={form.activitySummary}
                  onChange={(e) => setForm({ ...form, activitySummary: e.target.value })}
                  placeholder="VD: Gọi nhắc gia hạn"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            {/* Line items */}
            <div className="border border-slate-200 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800">Chi tiết dòng sản phẩm / gói dịch vụ</span>
                <button
                  type="button"
                  onClick={handleAddLineItem}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#714B67] hover:underline cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Thêm dòng
                </button>
              </div>
              {form.items.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Chưa có dòng sản phẩm (có thể nhập trực tiếp tổng giá trị kỳ ở trên).
                </p>
              ) : (
                <div className="space-y-2">
                  {form.items.map((item, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        className="col-span-5 px-2.5 py-1.5 border border-slate-200 rounded-md"
                        value={item.productName}
                        onChange={(e) => {
                          const next = [...form.items];
                          next[idx] = { ...next[idx], productName: e.target.value };
                          setForm({ ...form, items: next });
                        }}
                      />
                      <input
                        type="number"
                        min={1}
                        className="col-span-2 px-2 py-1.5 border border-slate-200 rounded-md tabular-nums"
                        value={item.qty}
                        onChange={(e) => {
                          const qty = Math.max(1, Number(e.target.value) || 1);
                          const next = [...form.items];
                          next[idx] = { ...next[idx], qty, subtotal: qty * next[idx].unitPrice };
                          setForm({ ...form, items: next });
                        }}
                      />
                      <input
                        type="number"
                        min={0}
                        className="col-span-3 px-2 py-1.5 border border-slate-200 rounded-md tabular-nums"
                        value={item.unitPrice}
                        onChange={(e) => {
                          const unitPrice = Math.max(0, Number(e.target.value) || 0);
                          const next = [...form.items];
                          next[idx] = { ...next[idx], unitPrice, subtotal: next[idx].qty * unitPrice };
                          setForm({ ...form, items: next });
                        }}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setForm({ ...form, items: form.items.filter((_, i) => i !== idx) })
                        }
                        className="col-span-2 text-rose-600 hover:underline text-right cursor-pointer"
                      >
                        Xóa
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">Ghi chú hợp đồng</label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200">
              <div>
                {editingSub && (canDelete || editingSub.ownerId === uid) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDeleteSubscription(editingSub)}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Xóa
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowSubModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {busy ? 'Đang lưu...' : 'Lưu'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // ========== CUSTOMERS VIEW (reuses live contacts) ==========
  if (activeTab === 'customers') {
    const filteredContacts = contacts.filter((c) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
      );
    });
    return (
      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigateModule('contacts')}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
            >
              Mới
            </button>
            <h1 className="text-lg font-bold text-slate-900">Khách hàng</h1>
          </div>

          <div className="flex-1 max-w-md flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-lg">
            <Search className="w-4 h-4 text-slate-400" />
            {filterChipActive && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#714B67]/10 text-[#714B67] text-[11px] font-medium whitespace-nowrap">
                Hóa đơn bán hàng
                <button type="button" onClick={() => setFilterChipActive(false)} className="cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm kiếm..."
              className="flex-1 text-xs outline-none bg-transparent"
            />
          </div>

          <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setCustomerViewMode('list')}
              className={`p-1.5 rounded-md cursor-pointer ${customerViewMode === 'list' ? 'bg-teal-50 text-teal-700' : 'text-slate-500'}`}
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setCustomerViewMode('kanban')}
              className={`p-1.5 rounded-md cursor-pointer ${customerViewMode === 'kanban' ? 'bg-teal-50 text-teal-700' : 'text-slate-500'}`}
            >
              <Columns3 className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filteredContacts.length === 0 ? (
            renderEmptyState(
              'Tạo một khách hàng mới trong sổ địa chỉ của bạn',
              'ROAR ERP giúp bạn dễ dàng theo dõi tất cả hợp đồng đăng ký và hóa đơn liên quan đến khách hàng.',
              'Mở danh bạ Liên hệ',
              () => onNavigateModule('contacts')
            )
          ) : customerViewMode === 'kanban' ? (
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredContacts.map((c) => (
                <div key={c.id} className="p-4 border border-slate-200 rounded-xl hover:border-[#714B67]/50 transition-colors">
                  <div className="flex items-center gap-3 mb-2">
                    <div
                      className="w-9 h-9 rounded-lg flex items-center justify-center text-white font-bold text-sm shrink-0"
                      style={{ backgroundColor: c.avatarColor || '#714B67' }}
                    >
                      {c.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">{c.name}</div>
                      <div className="text-xs text-slate-500 truncate">{c.email || 'Chưa có email'}</div>
                    </div>
                  </div>
                  <div className="text-xs text-slate-600 flex items-center justify-between pt-2 border-t border-slate-100">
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

  // ========== PRODUCTS VIEW (matches Screenshot 10: Recurring Donation card) ==========
  if (activeTab === 'products') {
    const subProducts = products.filter((p) => {
      const matchSub =
        !filterChipActive ||
        p.category.toLowerCase().includes('đăng ký') ||
        p.name.toLowerCase().includes('định kỳ') ||
        p.name.toLowerCase().includes('recurring');
      const q = search.trim().toLowerCase();
      return matchSub && (!q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q));
    });

    const displayCards =
      subProducts.length > 0
        ? subProducts.map((p) => ({ id: p.id, name: p.name, priceLabel: `${formatVND(p.salePrice)} trên tháng`, sku: p.sku, isRef: false }))
        : [{ id: 'ref_donation', name: 'Recurring Donation', priceLabel: '1,00 đ trên tháng', sku: 'DONATE', isRef: true }];

    return (
      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {canCreate && (
              <button
                type="button"
                onClick={() => setShowProductModal(true)}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
              >
                Mới
              </button>
            )}
            <h1 className="text-lg font-bold text-slate-900">Sản phẩm</h1>
          </div>

          <div className="flex-1 max-w-md flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-lg">
            <Search className="w-4 h-4 text-slate-400" />
            {filterChipActive && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#714B67]/10 text-[#714B67] text-[11px] font-medium whitespace-nowrap">
                Đăng ký
                <button type="button" onClick={() => setFilterChipActive(false)} className="cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm kiếm..."
              className="flex-1 text-xs outline-none bg-transparent"
            />
          </div>

          <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setProductViewMode('kanban')}
              className={`p-1.5 rounded-md cursor-pointer ${productViewMode === 'kanban' ? 'bg-teal-50 text-teal-700' : 'text-slate-500'}`}
            >
              <Columns3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setProductViewMode('list')}
              className={`p-1.5 rounded-md cursor-pointer ${productViewMode === 'list' ? 'bg-teal-50 text-teal-700' : 'text-slate-500'}`}
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setProductViewMode('activity')}
              className={`p-1.5 rounded-md cursor-pointer ${productViewMode === 'activity' ? 'bg-teal-50 text-teal-700' : 'text-slate-500'}`}
            >
              <Clock className="w-4 h-4" />
            </button>
          </div>
        </div>

        {feedback && (
          <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center justify-between">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
          </div>
        )}

        {productViewMode === 'kanban' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {displayCards.map((c) => (
              <div key={c.id} className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-4 shadow-xs">
                <div>
                  <div className="text-sm font-bold text-slate-900">{c.name}</div>
                  <div className="text-xs font-semibold text-slate-600 mt-1 tabular-nums">{c.priceLabel}</div>
                  {c.isRef && <div className="text-[11px] text-slate-400 mt-1">Gợi ý mặc định · nhấn Mới để tạo</div>}
                </div>
                <div className="w-14 h-14 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                  <div className="relative flex items-center justify-center">
                    <RefreshCw className="w-8 h-8 text-slate-400" />
                    <Heart className="w-3.5 h-3.5 text-slate-600 fill-slate-600 absolute" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-3 px-4 font-medium">Mã SKU</th>
                  <th className="py-3 px-4 font-medium">Tên sản phẩm</th>
                  <th className="py-3 px-4 font-medium">Giá định kỳ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayCards.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 px-4 font-mono text-slate-600">{c.sku}</td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{c.name}</td>
                    <td className="py-3 px-4 tabular-nums">{c.priceLabel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {showProductModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <form onSubmit={handleCreateSubProduct} className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4 text-xs">
              <h3 className="text-base font-bold text-slate-900">Tạo sản phẩm đăng ký mới</h3>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tên gói sản phẩm *</label>
                <input required value={prodName} onChange={(e) => setProdName(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Mã SKU</label>
                  <input value={prodSku} onChange={(e) => setProdSku(e.target.value)} placeholder="VD: SUB-PRO" className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Giá mỗi tháng (VND)</label>
                  <input type="number" min={0} value={prodPrice} onChange={(e) => setProdPrice(Number(e.target.value) || 0)} className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums" />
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

  // ========== CONFIG: SETTINGS ==========
  if (activeTab === 'config_settings') {
    const updateSetting = <K extends keyof SubscriptionSettings>(key: K, val: SubscriptionSettings[K]) => {
      const next = { ...settings, [key]: val };
      setSettings(next);
      saveSubscriptionSettings(next);
      showToast('Đã lưu cài đặt phân hệ Đăng ký.');
    };
    return (
      <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-5">
        <h1 className="text-xl font-bold text-slate-900">Cài đặt Đăng ký</h1>
        {feedback && (
          <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center justify-between">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
          </div>
        )}
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {[
            {
              key: 'autoInvoice' as const,
              title: 'Tự động tạo hóa đơn định kỳ',
              desc: 'Đề xuất xuất hóa đơn tự động vào phân hệ Kế toán khi tới ngày lập hóa đơn.',
            },
            {
              key: 'autoCloseOverdue' as const,
              title: 'Tự động đóng gói quá hạn',
              desc: 'Đóng hợp đồng định kỳ nếu khách chưa thanh toán sau số ngày quy định.',
            },
            {
              key: 'onlinePayment' as const,
              title: 'Thanh toán trực tuyến trên cổng khách hàng',
              desc: 'Cho phép khách hàng thanh toán và gia hạn trực tiếp từ đường dẫn báo giá.',
            },
            {
              key: 'onlineSignature' as const,
              title: 'Chữ ký số trực tuyến',
              desc: 'Yêu cầu xác nhận chữ ký trước khi kích hoạt hợp đồng đăng ký.',
            },
          ].map((item) => (
            <label key={item.key} className="p-4 flex items-start justify-between gap-4 cursor-pointer">
              <div>
                <div className="text-sm font-semibold text-slate-900">{item.title}</div>
                <div className="text-xs text-slate-500 mt-0.5">{item.desc}</div>
              </div>
              <input
                type="checkbox"
                checked={settings[item.key]}
                onChange={(e) => updateSetting(item.key, e.target.checked)}
                className="w-4 h-4 accent-[#714B67] mt-1"
              />
            </label>
          ))}
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Số ngày đóng tự động mặc định</label>
              <input
                type="number"
                min={0}
                max={365}
                value={settings.defaultAutoCloseDays}
                onChange={(e) => updateSetting('defaultAutoCloseDays', Number(e.target.value) || 0)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Gửi nhắc gia hạn trước (ngày)</label>
              <input
                type="number"
                min={1}
                max={90}
                value={settings.renewalReminderDays}
                onChange={(e) => updateSetting('renewalReminderDays', Number(e.target.value) || 1)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ========== CONFIG: RECURRING PLANS (Screenshot 16) ==========
  if (activeTab === 'config_plans') {
    const displayPlans = effectivePlans.length > 0 ? effectivePlans : [];
    return (
      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {canCreate && (
              <button
                type="button"
                onClick={() => setShowPlanModal(true)}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
              >
                Mới
              </button>
            )}
            <h1 className="text-lg font-bold text-slate-900">Kế hoạch định kỳ</h1>
          </div>
          {canCreate && displayPlans.length === 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={handleSeedDefaultPlans}
              className="px-3 py-1.5 text-xs font-semibold text-[#00A09D] bg-teal-50 border border-teal-200 rounded-lg cursor-pointer"
            >
              Khởi tạo mặc định (Hàng tháng, Hàng năm)
            </button>
          )}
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
                <th className="py-3 px-4 font-medium">Tên</th>
                <th className="py-3 px-4 font-medium">Chu kỳ thanh toán</th>
                <th className="py-3 px-4 font-medium">Đóng tự động sau</th>
                <th className="py-3 px-4 font-medium text-right">Đăng ký</th>
                <th className="py-3 px-4 font-medium w-16" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(displayPlans.length > 0 ? displayPlans : DEFAULT_PLAN_PRESETS.map((p, i) => ({ ...p, id: `preview_${i}` }))).map((p) => {
                const subCount = subscriptions.filter((s) => s.planName === p.name).length;
                const isPreview = p.id.startsWith('preview_');
                return (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {p.name}
                      {isPreview && <span className="ml-2 text-[10px] text-slate-400 font-normal">(mẫu)</span>}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{`${p.billingPeriodCount} ${PERIOD_UNIT_LABELS[p.billingPeriodUnit]}`}</td>
                    <td className="py-3 px-4 text-slate-700">{`${p.autoCloseDays} ngày`}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-700">{subCount}</td>
                    <td className="py-3 px-4 text-right">
                      {!isPreview && canDelete && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteDoc(doc(db, 'subscriptionPlans', p.id));
                            showToast(`Đã xóa kế hoạch "${p.name}".`);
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

        {showPlanModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <form onSubmit={handleCreatePlan} className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4 text-xs">
              <h3 className="text-base font-bold text-slate-900">Tạo kế hoạch định kỳ</h3>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tên kế hoạch *</label>
                <input required value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} placeholder="VD: Hàng quý" className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Số kỳ</label>
                  <input type="number" min={1} max={120} value={planForm.billingPeriodCount} onChange={(e) => setPlanForm({ ...planForm, billingPeriodCount: Number(e.target.value) || 1 })} className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Đơn vị</label>
                  <select value={planForm.billingPeriodUnit} onChange={(e) => setPlanForm({ ...planForm, billingPeriodUnit: e.target.value as 'day' | 'week' | 'month' | 'year' })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
                    <option value="day">ngày</option>
                    <option value="week">tuần</option>
                    <option value="month">Tháng</option>
                    <option value="year">năm</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Đóng sau (ngày)</label>
                  <input type="number" min={0} max={365} value={planForm.autoCloseDays} onChange={(e) => setPlanForm({ ...planForm, autoCloseDays: Number(e.target.value) || 0 })} className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums" />
                </div>
              </div>
              <div className="flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={planForm.portalRenew} onChange={(e) => setPlanForm({ ...planForm, portalRenew: e.target.checked })} className="accent-[#714B67]" /> Gia hạn</label>
                <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={planForm.portalPause} onChange={(e) => setPlanForm({ ...planForm, portalPause: e.target.checked })} className="accent-[#714B67]" /> Tạm ngừng</label>
                <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={planForm.portalClose} onChange={(e) => setPlanForm({ ...planForm, portalClose: e.target.checked })} className="accent-[#714B67]" /> Đóng</label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowPlanModal(false)} className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold cursor-pointer">Hủy</button>
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#714B67] text-white font-semibold cursor-pointer">Lưu</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // ========== CONFIG: QUOTATION TEMPLATES (Screenshot 17) ==========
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
            <h1 className="text-lg font-bold text-slate-900">Mẫu báo giá</h1>
          </div>
          <div className="flex-1 max-w-md flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-lg">
            <Search className="w-4 h-4 text-slate-400" />
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#714B67]/10 text-[#714B67] text-[11px] font-medium whitespace-nowrap">Đăng ký</span>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm kiếm..." className="flex-1 text-xs outline-none bg-transparent" />
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filteredTemplates.length === 0 ? (
            renderEmptyState(
              'Tạo một mẫu đăng ký mới',
              'Mẫu được dùng để cấu hình sẵn đăng ký có thể được chọn bởi nhân viên kinh doanh để thực hiện nhanh việc cấu hình các điều khoản và điều kiện đăng ký.',
              canCreate ? 'Tạo mẫu mới' : undefined,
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
                    <td className="py-3 px-4 text-slate-600">{t.templateType === 'quotation' ? 'Đăng ký / Báo giá' : 'Đơn hàng'}</td>
                    <td className="py-3 px-4 text-slate-600">{t.validityDays} ngày</td>
                    <td className="py-3 px-4 text-right">
                      {canDelete && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteDoc(doc(db, 'salesQuotationTemplates', t.id));
                            showToast(`Đã xóa mẫu "${t.name}".`);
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
              <h3 className="text-base font-bold text-slate-900">Tạo mẫu báo giá đăng ký</h3>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tên mẫu *</label>
                <input required value={templateName} onChange={(e) => setTemplateName(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Hiệu lực (ngày)</label>
                <input type="number" min={0} max={365} value={templateValidityDays} onChange={(e) => setTemplateValidityDays(Number(e.target.value) || 0)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Điều khoản ghi chú</label>
                <textarea rows={2} value={templateNotes} onChange={(e) => setTemplateNotes(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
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

  // ========== CONFIG: CLOSE REASONS (Screenshot 18) ==========
  if (activeTab === 'config_close_reasons') {
    const list =
      effectiveCloseReasons.length > 0
        ? effectiveCloseReasons
        : DEFAULT_CLOSE_REASON_PRESETS.map((r, i) => ({ ...r, id: `preview_${i}`, scope: 'company' as const, ownerId: '' }));
    return (
      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {canCreate && (
              <button type="button" onClick={() => setShowReasonModal(true)} className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] rounded-lg cursor-pointer">Mới</button>
            )}
            <h1 className="text-lg font-bold text-slate-900">Các lý do đóng</h1>
          </div>
          {canCreate && effectiveCloseReasons.length === 0 && (
            <button type="button" disabled={busy} onClick={handleSeedDefaultReasons} className="px-3 py-1.5 text-xs font-semibold text-[#00A09D] bg-teal-50 border border-teal-200 rounded-lg cursor-pointer">
              Khởi tạo 10 lý do mặc định
            </button>
          )}
        </div>
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="py-3 px-4 font-medium">Lý do</th>
                <th className="py-3 px-4 font-medium text-right">Hiện trên cổng</th>
                <th className="py-3 px-4 font-medium w-16" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((r) => {
                const isPreview = r.id.startsWith('preview_');
                return (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-medium text-slate-800">{r.name}</td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        disabled={isPreview || !canEdit || busy}
                        onClick={() => handleToggleReasonPortal(r as SubscriptionCloseReason)}
                        className={`inline-flex w-4 h-4 items-center justify-center rounded border cursor-pointer disabled:cursor-default ${
                          r.visibleOnPortal ? 'bg-[#00A09D] border-[#00A09D] text-white' : 'bg-white border-slate-300'
                        }`}
                      >
                        {r.visibleOnPortal && <Check className="w-3 h-3" />}
                      </button>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {!isPreview && canDelete && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteDoc(doc(db, 'subscriptionCloseReasons', r.id));
                            showToast(`Đã xóa lý do "${r.name}".`);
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
        {showReasonModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <form onSubmit={handleCreateCloseReason} className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4 text-xs">
              <h3 className="text-base font-bold text-slate-900">Thêm lý do đóng đăng ký</h3>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Nội dung lý do *</label>
                <input required value={reasonName} onChange={(e) => setReasonName(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={reasonVisiblePortal} onChange={(e) => setReasonVisiblePortal(e.target.checked)} className="accent-[#00A09D]" />
                Hiện trên cổng khách hàng
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowReasonModal(false)} className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold cursor-pointer">Hủy</button>
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#714B67] text-white font-semibold cursor-pointer">Lưu</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // ========== CONFIG: ACTIVITY TYPES (Screenshot 19) ==========
  if (activeTab === 'config_activity_types') {
    const list =
      activityTypes.length > 0
        ? activityTypes
        : DEFAULT_ACTIVITY_TYPE_PRESETS.map((t, i) => ({ ...t, id: `preview_${i}`, scope: 'company' as const, ownerId: '' }));
    return (
      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {canCreate && (
              <button type="button" onClick={() => setShowActTypeModal(true)} className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] rounded-lg cursor-pointer">Mới</button>
            )}
            <h1 className="text-lg font-bold text-slate-900">Loại hoạt động</h1>
          </div>
          {canCreate && activityTypes.length === 0 && (
            <button type="button" disabled={busy} onClick={handleSeedDefaultActivityTypes} className="px-3 py-1.5 text-xs font-semibold text-[#00A09D] bg-teal-50 border border-teal-200 rounded-lg cursor-pointer">
              Khởi tạo 6 loại mặc định
            </button>
          )}
        </div>
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="py-3 px-4 font-medium">Tên</th>
                <th className="py-3 px-4 font-medium">Tóm tắt mặc định</th>
                <th className="py-3 px-4 font-medium text-right">Đã lên kế hoạch trong</th>
                <th className="py-3 px-4 font-medium">Loại</th>
                <th className="py-3 px-4 font-medium">Người dùng mặc định</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-semibold text-slate-900">{t.name}</td>
                  <td className="py-2.5 px-4 text-slate-700">{t.defaultSummary}</td>
                  <td className="py-2.5 px-4 text-right tabular-nums text-slate-700">{t.delayCount} ngày</td>
                  <td className="py-2.5 px-4 text-slate-600">sau thời hạn hoạt động trước</td>
                  <td className="py-2.5 px-4 text-slate-400">—</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {showActTypeModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <form onSubmit={handleCreateActType} className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4 text-xs">
              <h3 className="text-base font-bold text-slate-900">Tạo loại hoạt động</h3>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tên *</label>
                <input required value={actTypeName} onChange={(e) => setActTypeName(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tóm tắt mặc định</label>
                <input value={actTypeSummary} onChange={(e) => setActTypeSummary(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Số ngày lên kế hoạch</label>
                <input type="number" min={0} max={365} value={actTypeDelay} onChange={(e) => setActTypeDelay(Number(e.target.value) || 0)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowActTypeModal(false)} className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold cursor-pointer">Hủy</button>
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#714B67] text-white font-semibold cursor-pointer">Lưu</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // ========== CONFIG: ACTIVITY PLANS (Screenshot 20) ==========
  if (activeTab === 'config_activity_plans') {
    return (
      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {canCreate && (
              <button type="button" onClick={() => setShowActPlanModal(true)} className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] rounded-lg cursor-pointer">Mới</button>
            )}
            <h1 className="text-lg font-bold text-slate-900">Kế hoạch hoạt động</h1>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {activityPlans.length === 0 ? (
            renderEmptyState(
              'Tạo một kế hoạch hoạt động đăng ký',
              'Kế hoạch hoạt động được sử dụng để chỉ định danh sách hoạt động chỉ trong vài cú nhấp chuột (VD: "Báo giá gia hạn", "Nhận xét mức độ hài lòng hàng năm", ...)',
              canCreate ? 'Tạo kế hoạch mới' : undefined,
              () => setShowActPlanModal(true)
            )
          ) : (
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-3 px-4 font-medium">Tên</th>
                  <th className="py-3 px-4 font-medium">Người dùng</th>
                  <th className="py-3 px-4 font-medium">Hoạt động</th>
                  <th className="py-3 px-4 font-medium w-16" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activityPlans.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-semibold text-slate-900">{p.name}</td>
                    <td className="py-3 px-4 text-slate-600">{p.assignedUsers}</td>
                    <td className="py-3 px-4 text-slate-600">{p.activitiesSummary}</td>
                    <td className="py-3 px-4 text-right">
                      {canDelete && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteDoc(doc(db, 'crmActivityPlans', p.id));
                            showToast(`Đã xóa kế hoạch "${p.name}".`);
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
        {showActPlanModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <form onSubmit={handleCreateActPlan} className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4 text-xs">
              <h3 className="text-base font-bold text-slate-900">Tạo kế hoạch hoạt động</h3>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tên kế hoạch *</label>
                <input required value={actPlanName} onChange={(e) => setActPlanName(e.target.value)} placeholder="VD: Quy trình gia hạn quý" className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Các hoạt động (phân cách bằng dấu phẩy)</label>
                <textarea rows={2} value={actPlanActivities} onChange={(e) => setActPlanActivities(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowActPlanModal(false)} className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold cursor-pointer">Hủy</button>
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-[#714B67] text-white font-semibold cursor-pointer">Lưu</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // ========== MAIN SUBSCRIPTIONS / QUOTATIONS / RENEWALS / UPSELLS VIEWS ==========
  const pageTitle =
    activeTab === 'quotations'
      ? 'Báo giá'
      : activeTab === 'renewals'
      ? 'Cần gia hạn'
      : activeTab === 'upsells'
      ? 'Đơn bán thêm'
      : 'Đăng ký';

  const filterLabel =
    activeTab === 'quotations'
      ? 'Đăng ký của tôi'
      : activeTab === 'renewals'
      ? 'Cần xuất hoá đơn'
      : activeTab === 'subscriptions'
      ? 'Đang thực hiện hay Đã tạm ngừng'
      : '';

  const totalMrr = filteredSubs
    .filter((s) => s.stage !== 'churned')
    .reduce((acc, s) => acc + s.mrrAmount, 0);

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-4">
      {/* Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {canCreate && activeTab !== 'upsells' && (
            <button
              type="button"
              onClick={() => openNewSubscription()}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5e3d55] rounded-lg cursor-pointer"
            >
              Mới
            </button>
          )}
          <h1 className="text-lg font-bold text-slate-900">{pageTitle}</h1>
          {filteredSubs.length > 0 && (
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-50 border border-teal-200/80 text-[11px] font-semibold text-teal-800 tabular-nums">
              MRR: {formatVND(totalMrr)}
            </span>
          )}
        </div>

        <div className="flex-1 max-w-md flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-lg">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          {filterLabel && filterChipActive && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#714B67]/10 text-[#714B67] text-[11px] font-medium whitespace-nowrap">
              <Filter className="w-2.5 h-2.5" />
              {filterLabel}
              <button
                type="button"
                onClick={() => setFilterChipActive(false)}
                className="cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm kiếm..."
            className="flex-1 min-w-[80px] text-xs outline-none bg-transparent text-slate-800"
          />
        </div>

        {/* View switchers (List, Kanban, Calendar, Graph, Pivot, Cohort, Activity) */}
        <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg p-0.5">
          {[
            { id: 'list' as const, icon: List, title: 'Danh sách' },
            { id: 'kanban' as const, icon: Columns3, title: 'Kanban' },
            { id: 'calendar' as const, icon: Calendar, title: 'Lịch hóa đơn' },
            { id: 'graph' as const, icon: BarChart3, title: 'Biểu đồ MRR' },
            { id: 'pivot' as const, icon: Table2, title: 'Bảng tổng hợp' },
            { id: 'cohort' as const, icon: Users, title: 'Tỷ lệ giữ chân' },
            { id: 'activity' as const, icon: Activity, title: 'Hoạt động' },
          ].map((v) => {
            const Icon = v.icon;
            return (
              <button
                key={v.id}
                type="button"
                title={v.title}
                onClick={() => {
                  if (v.id === 'graph') onSelectTab('report_subscriptions');
                  else if (v.id === 'cohort') onSelectTab('report_retention');
                  else setViewMode(v.id);
                }}
                className={`p-1.5 rounded-md cursor-pointer ${
                  viewMode === v.id ? 'bg-teal-50 text-teal-700' : 'text-slate-500 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>
            );
          })}
        </div>
      </div>

      {feedback && (
        <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Content */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredSubs.length === 0 ? (
          activeTab === 'subscriptions' ? (
            subscriptions.length > 0 && filterChipActive ? (
              renderEmptyState(
                'Không có gói đăng ký nào khớp bộ lọc hiện tại',
                'Bỏ bộ lọc "Đang thực hiện hay Đã tạm ngừng" để xem toàn bộ hợp đồng, báo giá và lịch sử.',
                'Xem tất cả đăng ký',
                () => setFilterChipActive(false)
              )
            ) : (
              renderMainOnboarding()
            )
          ) : activeTab === 'quotations' ? (
            renderEmptyState(
              'Tạo báo giá đăng ký',
              'Tạo đăng ký để quản lý việc lập hóa đơn định kỳ và thanh toán từ khách hàng của bạn.',
              canCreate ? 'Tạo báo giá mới' : undefined,
              () => openNewSubscription('quotation'),
              filterChipActive ? (
                <button
                  type="button"
                  onClick={() => setFilterChipActive(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Hiển thị tất cả
                </button>
              ) : null
            )
          ) : activeTab === 'renewals' ? (
            renderEmptyState(
              'Tuyệt vời, không có gói đăng ký nào cần gia hạn!',
              'Bạn sẽ tìm thấy các đăng ký đã quá hạn cần gia hạn tại đây. Có thể do thanh toán tự động không thành công hoặc do hóa đơn mới chưa được xuất.',
              filterChipActive ? 'Xem tất cả hợp đồng' : undefined,
              () => setFilterChipActive(false)
            )
          ) : (
            renderEmptyState(
              'Không tìm thấy đơn bán thêm nào',
              'Đơn bán thêm cho phép bạn thêm hoặc xóa sản phẩm khỏi các đăng ký hiện tại. Bạn có thể tạo đơn bán thêm bằng cách nhấp vào nút Bán thêm từ một đăng ký đang hoạt động.',
              canCreate ? 'Tạo đơn bán thêm' : undefined,
              () => openNewSubscription('upsell')
            )
          )
        ) : viewMode === 'kanban' ? (
          <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 bg-slate-50/60">
            {(['draft', 'in_progress', 'paused', 'renewal', 'upsell', 'churned'] as SubscriptionStage[])
              .filter((st) => filteredSubs.some((s) => s.stage === st) || ['in_progress', 'paused', 'draft', 'churned'].includes(st))
              .slice(0, 4)
              .map((stageKey) => {
                const items = filteredSubs.filter((s) => s.stage === stageKey);
                const stageMrr = items.reduce((acc, s) => acc + s.mrrAmount, 0);
                return (
                  <div key={stageKey} className="space-y-2.5">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-xs font-bold text-slate-800">{SUBSCRIPTION_STAGE_META[stageKey].label}</span>
                      <span className="text-[11px] font-semibold text-slate-500 tabular-nums">{formatVND(stageMrr)}</span>
                    </div>
                    <div className="space-y-2">
                      {items.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => openEditSubscription(s)}
                          className="w-full text-left bg-white border border-slate-200 rounded-xl p-3.5 hover:border-[#714B67]/50 shadow-xs cursor-pointer space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-[#714B67]">{s.refNumber}</span>
                            <span className="text-[11px] text-slate-500">{s.planName}</span>
                          </div>
                          <div className="text-xs font-semibold text-slate-900 truncate">{s.customerName}</div>
                          <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[11px]">
                            <span className="text-slate-500">{formatShortDateVi(s.nextInvoiceDate)}</span>
                            <span className="font-bold text-slate-900 tabular-nums">{formatVND(s.mrrAmount)}</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
          </div>
        ) : viewMode === 'calendar' ? (
          <div className="p-4 space-y-2">
            <div className="text-xs font-semibold text-slate-600 mb-2">Lịch xuất hóa đơn định kỳ sắp tới</div>
            {[...filteredSubs]
              .sort((a, b) => (a.nextInvoiceDate || '9999').localeCompare(b.nextInvoiceDate || '9999'))
              .map((s) => (
                <div
                  key={s.id}
                  onClick={() => openEditSubscription(s)}
                  className="p-3 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span className="px-2.5 py-1 rounded-md bg-teal-50 text-teal-800 font-semibold tabular-nums">
                      {formatShortDateVi(s.nextInvoiceDate)}
                    </span>
                    <span className="font-mono font-bold text-[#714B67]">{s.refNumber}</span>
                    <span className="font-semibold text-slate-900">{s.customerName}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold tabular-nums">{formatVND(s.totalAmount)}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${SUBSCRIPTION_STAGE_META[s.stage].badgeClass}`}>
                      {SUBSCRIPTION_STAGE_META[s.stage].label}
                    </span>
                  </div>
                </div>
              ))}
          </div>
        ) : viewMode === 'pivot' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-3 px-4 font-medium">Trạng thái</th>
                  <th className="py-3 px-4 font-medium text-right">Số lượng</th>
                  <th className="py-3 px-4 font-medium text-right">Tổng MRR</th>
                  <th className="py-3 px-4 font-medium text-right">ARR dự kiến</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(Object.keys(SUBSCRIPTION_STAGE_META) as SubscriptionStage[]).map((st) => {
                  const rows = filteredSubs.filter((s) => s.stage === st);
                  if (rows.length === 0) return null;
                  const mrr = rows.reduce((a, b) => a + b.mrrAmount, 0);
                  return (
                    <tr key={st}>
                      <td className="py-3 px-4 font-semibold text-slate-900">{SUBSCRIPTION_STAGE_META[st].label}</td>
                      <td className="py-3 px-4 text-right tabular-nums">{rows.length}</td>
                      <td className="py-3 px-4 text-right tabular-nums font-semibold text-[#00A09D]">{formatVND(mrr)}</td>
                      <td className="py-3 px-4 text-right tabular-nums">{formatVND(mrr * 12)}</td>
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
                  <th className="py-3 px-4 font-medium">Đăng ký</th>
                  <th className="py-3 px-4 font-medium">Khách hàng</th>
                  <th className="py-3 px-4 font-medium">Hoạt động kế tiếp</th>
                  <th className="py-3 px-4 font-medium">Chuyên viên sales</th>
                  <th className="py-3 px-4 font-medium">Hóa đơn tiếp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSubs.map((s) => (
                  <tr key={s.id} onClick={() => openEditSubscription(s)} className="hover:bg-slate-50 cursor-pointer">
                    <td className="py-3 px-4 font-mono font-bold text-[#714B67]">{s.refNumber}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">{s.customerName}</td>
                    <td className="py-3 px-4 text-amber-700">{s.activitySummary || 'Chưa lên lịch hoạt động'}</td>
                    <td className="py-3 px-4 text-slate-600">{s.salespersonName}</td>
                    <td className="py-3 px-4 tabular-nums text-slate-600">{formatShortDateVi(s.nextInvoiceDate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : activeTab === 'upsells' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-3 px-4 font-medium">Số</th>
                  <th className="py-3 px-4 font-medium">Ngày đặt hàng</th>
                  <th className="py-3 px-4 font-medium">Promised Delivery</th>
                  <th className="py-3 px-4 font-medium">Khách hàng</th>
                  <th className="py-3 px-4 font-medium text-right">Tổng</th>
                  <th className="py-3 px-4 font-medium">Trạng thái</th>
                  <th className="py-3 px-4 font-medium">Trạng thái hóa đơn</th>
                  <th className="py-3 px-4 font-medium">Hoạt động</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSubs.map((s) => (
                  <tr key={s.id} onClick={() => openEditSubscription(s)} className="hover:bg-slate-50 cursor-pointer">
                    <td className="py-3 px-4 font-mono font-bold text-[#714B67]">{s.refNumber}</td>
                    <td className="py-3 px-4 text-slate-600">{formatShortDateVi(s.orderDate)}</td>
                    <td className="py-3 px-4 text-slate-600">{formatShortDateVi(s.promisedDelivery)}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">{s.customerName}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-semibold">{formatVND(s.totalAmount)}</td>
                    <td className="py-3 px-4">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium border ${SUBSCRIPTION_STAGE_META[s.stage].badgeClass}`}>
                        {SUBSCRIPTION_STAGE_META[s.stage].label}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium border ${SUBSCRIPTION_INVOICE_STATUS_META[s.invoiceStatus].badgeClass}`}>
                        {SUBSCRIPTION_INVOICE_STATUS_META[s.invoiceStatus].label}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-500">{s.activitySummary || '—'}</td>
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
                      checked={selectedIds.length === filteredSubs.length && filteredSubs.length > 0}
                      onChange={(e) =>
                        setSelectedIds(e.target.checked ? filteredSubs.map((s) => s.id) : [])
                      }
                      className="accent-[#714B67]"
                    />
                  </th>
                  <th className="py-3 px-3 font-medium">Số</th>
                  <th className="py-3 px-3 font-medium">Khách hàng</th>
                  {activeTab !== 'quotations' && <th className="py-3 px-3 font-medium">Hóa đơn tiếp</th>}
                  <th className="py-3 px-3 font-medium">Chuyên viên sales</th>
                  <th className="py-3 px-3 font-medium">Hoạt động</th>
                  <th className="py-3 px-3 font-medium text-right">Định kỳ</th>
                  <th className="py-3 px-3 font-medium">Gói cước định kỳ</th>
                  {activeTab === 'quotations' && <th className="py-3 px-3 font-medium text-right">Tổng</th>}
                  <th className="py-3 px-3 font-medium">Trạng thái đăng ký</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSubs.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => openEditSubscription(s)}>
                    <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(s.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id)
                          )
                        }
                        className="accent-[#714B67]"
                      />
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-[#714B67]">{s.refNumber}</td>
                    <td className="py-3 px-3 font-medium text-slate-900">{s.customerName}</td>
                    {activeTab !== 'quotations' && (
                      <td className="py-3 px-3 tabular-nums text-slate-600">{formatShortDateVi(s.nextInvoiceDate)}</td>
                    )}
                    <td className="py-3 px-3 text-slate-700">{s.salespersonName}</td>
                    <td className="py-3 px-3 text-slate-500 max-w-[180px] truncate">{s.activitySummary || '—'}</td>
                    <td className="py-3 px-3 text-right tabular-nums font-semibold text-slate-900">{formatVND(s.mrrAmount)}</td>
                    <td className="py-3 px-3 text-slate-600">{s.planName || '—'}</td>
                    {activeTab === 'quotations' && (
                      <td className="py-3 px-3 text-right tabular-nums text-slate-700">{formatVND(s.totalAmount)}</td>
                    )}
                    <td className="py-3 px-3">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${SUBSCRIPTION_STAGE_META[s.stage].badgeClass}`}>
                        {SUBSCRIPTION_STAGE_META[s.stage].label}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Close reason dialog */}
      {closingSub && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4 text-xs">
            <h3 className="text-base font-bold text-slate-900">Đóng đăng ký {closingSub.refNumber}</h3>
            <p className="text-slate-600">
              Vui lòng chọn lý do ngừng đăng ký để cập nhật báo cáo giữ chân và biến động MRR.
            </p>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Lý do đóng</label>
              <select
                value={selectedCloseReason}
                onChange={(e) => setSelectedCloseReason(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                {(effectiveCloseReasons.length > 0 ? effectiveCloseReasons : DEFAULT_CLOSE_REASON_PRESETS).map((r) => (
                  <option key={r.name} value={r.name}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setClosingSub(null)} className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold cursor-pointer">Hủy</button>
              <button type="button" disabled={busy} onClick={handleConfirmCloseSubscription} className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer">
                Xác nhận đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {renderSubModal()}
    </div>
  );
};
