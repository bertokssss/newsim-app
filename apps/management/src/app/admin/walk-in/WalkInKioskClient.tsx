'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Store,
  UserPlus,
  Search,
  BookOpen,
  Layers,
  CreditCard,
  Banknote,
  Smartphone,
  CheckCircle2,
  Printer,
  RefreshCw,
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  Users,
  Calendar,
  Receipt,
} from 'lucide-react';
import { StatusBadge, UserAvatar, toast, confirmDialog } from '@newsim/ui';

type WalkInTrainee = {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string;
  avatarUrl?: string | null;
  srn: string;
  traineeNumber: string;
  rank: string;
  status: string;
};

type WalkInBatch = {
  id: string;
  batchCode: string;
  courseId: string;
  packageId: string | null;
  startDate: string;
  endDate: string;
  capacity: number;
  enrolledCount: number;
  availableSlots: number;
  isFull: boolean;
  status: string;
};

type WalkInOffering = {
  id: string;
  itemType: 'COURSE' | 'PACKAGE';
  code: string;
  title: string;
  description: string;
  price: number;
  durationDays?: number;
  primaryCourseId?: string | null;
  batches: WalkInBatch[];
  totalAvailableSlots: number;
};

type OfficialReceipt = {
  receiptNo: string;
  referenceNumber: string;
  amount: number;
  paymentMethod: string;
  paymentChannel: string;
  environment: string;
  status: string;
  paidAt: string;
  collectedBy: string;
  notes?: string;
  trainee: {
    fullName: string;
    email: string;
    phone: string;
    srn: string;
    traineeNumber: string;
    address: string;
    nationality: string;
  };
  course: {
    title: string;
    code: string;
    batchCode: string;
    startDate: string;
    endDate: string;
    centerName: string;
  };
};

type StepNumber = 1 | 2 | 3 | 4 | 5;

const STEPS: Array<{ num: StepNumber; label: string }> = [
  { num: 1, label: 'Trainee Info' },
  { num: 2, label: 'Course & Batch' },
  { num: 3, label: 'Payment Method' },
  { num: 4, label: 'Processing' },
  { num: 5, label: 'Official Receipt' },
];

function formatPhp(amount: number) {
  return `₱${Number(amount || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function WalkInKioskClient() {
  const searchParams = useSearchParams();
  const [step, setStep] = useState<StepNumber>(1);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [trainees, setTrainees] = useState<WalkInTrainee[]>([]);
  const [courses, setCourses] = useState<WalkInOffering[]>([]);
  const [packages, setPackages] = useState<WalkInOffering[]>([]);
  const [paymongoReady, setPaymongoReady] = useState(false);

  // Step 1: Trainee selection or registration
  const [traineeMode, setTraineeMode] = useState<'SEARCH' | 'REGISTER'>('SEARCH');
  const [traineeSearch, setTraineeSearch] = useState('');
  const [selectedTrainee, setSelectedTrainee] = useState<WalkInTrainee | null>(null);
  const [registering, setRegistering] = useState(false);
  const [newTraineeForm, setNewTraineeForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    srn: '',
    nationality: 'Filipino',
  });

  // Step 2: Course / Package & Batch
  const [offeringTab, setOfferingTab] = useState<'COURSE' | 'PACKAGE'>('COURSE');
  const [offeringSearch, setOfferingSearch] = useState('');
  const [selectedOffering, setSelectedOffering] = useState<WalkInOffering | null>(null);
  const [selectedBatch, setSelectedBatch] = useState<WalkInBatch | null>(null);

  // Step 3: Payment method
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'GCASH' | 'PAYMAYA'>('CASH');
  const [cashAction, setCashAction] = useState<'VERIFY_NOW' | 'RECORD_PENDING'>('VERIFY_NOW');
  const [cashTendered, setCashTendered] = useState('');
  const [notes, setNotes] = useState('');

  // Step 4 & 5: Processing, Gateway Session & Official Receipt
  const [processing, setProcessing] = useState(false);
  const [verifyingGateway, setVerifyingGateway] = useState(false);
  const [pendingCheckout, setPendingCheckout] = useState<{
    paymentId: string;
    enrollmentId: string;
    checkoutSessionId: string;
    checkoutUrl: string;
    referenceNumber: string;
    amount: number;
    paymentMethod: string;
  } | null>(null);
  const [receipt, setReceipt] = useState<OfficialReceipt | null>(null);

  const loadCatalog = useCallback(async (query = '') => {
    try {
      setLoadingCatalog(true);
      const params = new URLSearchParams();
      if (query.trim()) params.set('search', query.trim());
      const res = await fetch(`/api/admin/walk-in/catalog?${params.toString()}`, {
        cache: 'no-store',
      });
      const json = await res.json();
      if (json.success && json.data) {
        setTrainees(json.data.trainees || []);
        setCourses(json.data.courses || []);
        setPackages(json.data.packages || []);
        setPaymongoReady(Boolean(json.data.paymongoTestModeReady));
      } else {
        toast.error(json.error || 'Failed to load walk-in enrollment catalog.');
      }
    } catch {
      toast.error('Network error loading walk-in enrollment catalog.');
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  // Auto-verify returning PayMongo walk-in checkout session
  useEffect(() => {
    const verifyFlag = searchParams.get('verify_session');
    const cancelledFlag = searchParams.get('cancelled');
    const enrId = searchParams.get('enrollment_id');

    if (cancelledFlag === '1') {
      toast.warning('Walk-in e-wallet checkout was cancelled before completion.');
      return;
    }

    if (verifyFlag === '1' && enrId) {
      setStep(4);
      (async () => {
        try {
          setVerifyingGateway(true);
          const res = await fetch(
            `/api/admin/walk-in/verify?enrollment_id=${encodeURIComponent(enrId)}`,
            { cache: 'no-store' }
          );
          const json = await res.json();
          if (json.success && json.isPaid && json.receipt) {
            setReceipt(json.receipt);
            setStep(5);
            toast.success('Walk-in e-wallet payment verified by PayMongo and enrollment activated!');
          } else {
            toast.warning(
              json.message ||
                json.error ||
                'Payment is still pending confirmation from PayMongo.'
            );
          }
        } catch {
          toast.error('Network error verifying walk-in PayMongo session.');
        } finally {
          setVerifyingGateway(false);
        }
      })();
    }
  }, [searchParams]);

  const filteredTrainees = useMemo(() => {
    const q = traineeSearch.trim().toLowerCase();
    if (!q) return trainees;
    return trainees.filter(
      (t) =>
        t.fullName.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q) ||
        (t.srn || '').toLowerCase().includes(q) ||
        (t.phone || '').toLowerCase().includes(q) ||
        (t.traineeNumber || '').toLowerCase().includes(q)
    );
  }, [trainees, traineeSearch]);

  const displayedOfferings = useMemo(() => {
    const list = offeringTab === 'COURSE' ? courses : packages;
    const q = offeringSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (o) =>
        o.title.toLowerCase().includes(q) ||
        o.code.toLowerCase().includes(q) ||
        o.description.toLowerCase().includes(q)
    );
  }, [offeringTab, courses, packages, offeringSearch]);

  const handleRegisterWalkInTrainee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTraineeForm.firstName.trim() || !newTraineeForm.lastName.trim() || !newTraineeForm.email.trim()) {
      toast.warning('First name, last name, and email address are required.');
      return;
    }

    try {
      setRegistering(true);
      // Generate strong temporary password meeting policy (trainee receives invite/reset link)
      const tempPassword = `Newsim@${Math.random().toString(36).slice(2, 8)}9!`;
      const res = await fetch('/api/admin/trainees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: newTraineeForm.firstName.trim(),
          lastName: newTraineeForm.lastName.trim(),
          email: newTraineeForm.email.trim().toLowerCase(),
          phone: newTraineeForm.phone.trim(),
          srn: newTraineeForm.srn.trim() || undefined,
          nationality: newTraineeForm.nationality.trim() || 'Filipino',
          password: tempPassword,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        toast.error(json.error || 'Failed to register walk-in trainee.');
        return;
      }

      const created = json.trainee || json.data;
      const traineeObj: WalkInTrainee = {
        id: created?.id || created?.profileId,
        firstName: created?.firstName || newTraineeForm.firstName.trim(),
        lastName: created?.lastName || newTraineeForm.lastName.trim(),
        fullName: `${newTraineeForm.firstName.trim()} ${newTraineeForm.lastName.trim()}`,
        email: newTraineeForm.email.trim().toLowerCase(),
        phone: newTraineeForm.phone.trim(),
        srn: created?.srn || newTraineeForm.srn.trim() || 'PENDING',
        traineeNumber: created?.traineeNumber || '',
        rank: 'Maritime Trainee',
        status: 'ACTIVE',
      };

      setSelectedTrainee(traineeObj);
      setTrainees((prev) => [traineeObj, ...prev]);
      setTraineeMode('SEARCH');
      setNewTraineeForm({
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        srn: '',
        nationality: 'Filipino',
      });
      toast.success(`Walk-in trainee ${traineeObj.fullName} registered successfully.`);
      setStep(2);
    } catch {
      toast.error('Network error while registering walk-in trainee.');
    } finally {
      setRegistering(false);
    }
  };

  const handleSubmitCheckout = async () => {
    if (!selectedTrainee || !selectedOffering) {
      toast.warning('Please select both a trainee and a training program.');
      return;
    }

    if (selectedOffering.batches.length > 0 && !selectedBatch) {
      toast.warning('Please select an available training batch/cohort.');
      return;
    }

    if (selectedBatch?.isFull) {
      toast.error('The selected batch has no seats remaining. Please choose another batch.');
      return;
    }

    const actionSummary =
      paymentMethod === 'CASH'
        ? cashAction === 'VERIFY_NOW'
          ? `Record and IMMEDIATELY VERIFY a walk-in CASH payment of ${formatPhp(selectedOffering.price)} for ${selectedTrainee.fullName}? This will enroll the trainee immediately and issue an official receipt.`
          : `Generate a PENDING walk-in CASH payment slip of ${formatPhp(selectedOffering.price)} for ${selectedTrainee.fullName}? Cashier verification will be required before enrollment activation.`
        : `Initialize a PayMongo TEST MODE ${paymentMethod} checkout session for ${formatPhp(selectedOffering.price)} (${selectedTrainee.fullName})?`;

    const confirmed = await confirmDialog({
      title: `Confirm Walk-In ${paymentMethod} Transaction`,
      message: actionSummary,
      confirmText: paymentMethod === 'CASH' ? 'Process Cash Settlement' : `Launch ${paymentMethod} Checkout`,
      cancelText: 'Review Details',
      variant: 'primary',
    });
    if (!confirmed) return;

    try {
      setProcessing(true);
      setStep(4);
      const res = await fetch('/api/admin/walk-in/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          traineeId: selectedTrainee.id,
          courseId:
            selectedOffering.itemType === 'COURSE'
              ? selectedOffering.id
              : selectedOffering.primaryCourseId || undefined,
          packageId: selectedOffering.itemType === 'PACKAGE' ? selectedOffering.id : undefined,
          batchId: selectedBatch?.id || undefined,
          paymentMethod,
          cashAction,
          notes,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        toast.error(json.error || 'Failed to process walk-in checkout.');
        setStep(3);
        return;
      }

      if (json.mode === 'CASH') {
        setReceipt(json.receipt);
        setStep(5);
        toast.success(
          json.verified
            ? `Cash payment verified (${json.receiptNumber}). Trainee is now ENROLLED.`
            : `Cash payment reference ${json.referenceNumber} generated. Awaiting cashier verification.`
        );
        void loadCatalog();
      } else {
        setPendingCheckout({
          paymentId: json.paymentId,
          enrollmentId: json.enrollmentId,
          checkoutSessionId: json.checkoutSessionId,
          checkoutUrl: json.checkoutUrl,
          referenceNumber: json.referenceNumber,
          amount: json.amount,
          paymentMethod: json.paymentMethod,
        });
        toast.info(
          `${json.paymentMethod} checkout session ready (TEST MODE). Open the gateway checkout link and click Verify once completed.`
        );
      }
    } catch {
      toast.error('Network error during walk-in checkout.');
      setStep(3);
    } finally {
      setProcessing(false);
    }
  };

  const handleVerifyEwalletPayment = async () => {
    if (!pendingCheckout) return;
    try {
      setVerifyingGateway(true);
      const res = await fetch(
        `/api/admin/walk-in/verify?payment_id=${encodeURIComponent(pendingCheckout.paymentId)}&session_id=${encodeURIComponent(pendingCheckout.checkoutSessionId)}`,
        { cache: 'no-store' }
      );
      const json = await res.json();
      if (json.success && json.isPaid && json.receipt) {
        setReceipt(json.receipt);
        setPendingCheckout(null);
        setStep(5);
        toast.success('E-wallet payment confirmed by PayMongo! Official receipt generated.');
        void loadCatalog();
      } else {
        toast.warning(
          json.message ||
            json.error ||
            'PayMongo reports this session is still unpaid. Complete the test checkout page first.'
        );
      }
    } catch {
      toast.error('Network error verifying e-wallet payment with PayMongo.');
    } finally {
      setVerifyingGateway(false);
    }
  };

  const resetKiosk = () => {
    setStep(1);
    setSelectedTrainee(null);
    setSelectedOffering(null);
    setSelectedBatch(null);
    setPaymentMethod('CASH');
    setCashAction('VERIFY_NOW');
    setCashTendered('');
    setNotes('');
    setPendingCheckout(null);
    setReceipt(null);
    void loadCatalog();
  };

  const changeDue =
    selectedOffering && cashTendered && !isNaN(Number(cashTendered))
      ? Number(cashTendered) - selectedOffering.price
      : null;

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Header Banner */}
      <div className="p-6 rounded-card bg-[var(--color-surface)] border border-[var(--color-border)] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 print:hidden">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-badge text-[11px] font-space-grotesk font-bold uppercase tracking-wider bg-[#1F5F8B]/12 text-[#1F5F8B] dark:text-[#5FA8D3] border border-[#1F5F8B]/25">
              Self-Service Walk-In Kiosk
            </span>
            <span className="px-2.5 py-0.5 rounded-badge text-[11px] font-space-grotesk font-semibold uppercase tracking-wider bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25">
              Cash • GCash • PayMaya
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-heading)] tracking-tight font-heading">
            Walk-In Enrollment &amp; Payment Kiosk
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] max-w-2xl">
            Guided counter enrollment workflow with authoritative server-side pricing, real-time seat checks, Cash counter verification, and PayMongo E-Wallet integration.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/admin/payments"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-button border border-[var(--color-border)] bg-[var(--color-muted-surface)] hover:bg-[var(--color-hover-bg)] text-xs font-semibold text-[var(--color-text-primary)]"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Payments Ledger</span>
          </Link>
          <button
            type="button"
            onClick={resetKiosk}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-button border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-hover-bg)] text-xs font-semibold text-[var(--color-text-secondary)] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Start Over</span>
          </button>
        </div>
      </div>

      {/* Stepper */}
      <div className="p-4 rounded-panel bg-[var(--color-surface)] border border-[var(--color-border)] print:hidden">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {STEPS.map((s) => {
            const isActive = step === s.num;
            const isDone = step > s.num;
            return (
              <button
                key={s.num}
                type="button"
                disabled={s.num > step || step === 5}
                onClick={() => {
                  if (s.num < step && step !== 5) setStep(s.num);
                }}
                className={`flex items-center gap-2.5 p-2.5 rounded-button border text-left transition-colors ${
                  isActive
                    ? 'bg-[#1F5F8B] text-white border-[#1F5F8B] dark:bg-[#D8C4A5] dark:text-[#07111C] dark:border-[#D8C4A5]'
                    : isDone
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 cursor-pointer'
                      : 'bg-[var(--color-muted-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] opacity-75'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-icon flex items-center justify-center text-xs font-bold shrink-0 ${
                    isActive
                      ? 'bg-white/20 text-current'
                      : isDone
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[var(--color-surface)] border border-[var(--color-border)]'
                  }`}
                >
                  {isDone ? <CheckCircle2 className="w-3.5 h-3.5" /> : s.num}
                </span>
                <span className="text-xs font-semibold truncate">{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* STEP 1: TRAINEE INFORMATION */}
      {step === 1 && (
        <div className="p-6 rounded-card bg-[var(--color-surface)] border border-[var(--color-border)] space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--color-border)]">
            <div>
              <h2 className="text-base font-bold font-heading text-[var(--color-heading)]">
                Step 1: Trainee Identification
              </h2>
              <p className="text-xs text-[var(--color-text-muted)]">
                Search for an existing maritime trainee or register a new walk-in enrollee.
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-panel bg-[var(--color-muted-surface)] border border-[var(--color-border)]">
              <button
                type="button"
                onClick={() => setTraineeMode('SEARCH')}
                className={`px-3 py-1.5 rounded-button text-xs font-semibold cursor-pointer ${
                  traineeMode === 'SEARCH'
                    ? 'bg-[#1F5F8B] text-white dark:bg-[#D8C4A5] dark:text-[#07111C]'
                    : 'text-[var(--color-text-secondary)]'
                }`}
              >
                Existing Trainee
              </button>
              <button
                type="button"
                onClick={() => setTraineeMode('REGISTER')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-button text-xs font-semibold cursor-pointer ${
                  traineeMode === 'REGISTER'
                    ? 'bg-[#1F5F8B] text-white dark:bg-[#D8C4A5] dark:text-[#07111C]'
                    : 'text-[var(--color-text-secondary)]'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Register New Trainee</span>
              </button>
            </div>
          </div>

          {traineeMode === 'SEARCH' ? (
            <div className="space-y-4">
              <div className="relative max-w-md">
                <Search className="w-4 h-4 text-[var(--color-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={traineeSearch}
                  onChange={(e) => setTraineeSearch(e.target.value)}
                  placeholder="Search by full name, SRN, email, or phone..."
                  className="w-full pl-9 pr-4 py-2 rounded-search bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-xs text-[var(--color-text-primary)] outline-none focus:border-[#1F5F8B]"
                />
              </div>

              {loadingCatalog ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div
                      key={n}
                      className="h-20 rounded-panel bg-[var(--color-muted-surface)] animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredTrainees.length === 0 ? (
                <div className="p-8 rounded-panel border border-[var(--color-border)] bg-[var(--color-muted-surface)] text-center space-y-2">
                  <p className="text-sm font-semibold text-[var(--color-heading)]">
                    No matching trainee found
                  </p>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    Switch to &ldquo;Register New Trainee&rdquo; to onboard this walk-in enrollee immediately.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[380px] overflow-y-auto pr-1">
                  {filteredTrainees.map((t) => {
                    const isSelected = selectedTrainee?.id === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTrainee(t)}
                        className={`p-3.5 rounded-panel border text-left transition-all cursor-pointer flex items-start gap-3 ${
                          isSelected
                            ? 'border-[#1F5F8B] dark:border-[#D8C4A5] bg-[#1F5F8B]/8 dark:bg-[#D8C4A5]/10'
                            : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-hover-bg)]'
                        }`}
                      >
                        <UserAvatar
                          src={t.avatarUrl}
                          name={t.fullName}
                          alt={t.fullName}
                          className="w-9 h-9 rounded-full shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-[var(--color-heading)] truncate">
                            {t.fullName}
                          </div>
                          <div className="text-[11px] text-[var(--color-text-muted)] truncate">
                            {t.email}
                          </div>
                          <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded-badge text-[10px] font-space-grotesk font-semibold bg-[var(--color-muted-surface)] border border-[var(--color-border)] text-[var(--color-text-secondary)]">
                              SRN: {t.srn || 'Pending'}
                            </span>
                            <StatusBadge status={t.status} />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="pt-4 border-t border-[var(--color-border)] flex items-center justify-between gap-3">
                <div className="text-xs text-[var(--color-text-secondary)]">
                  {selectedTrainee ? (
                    <span>
                      Selected: <strong className="text-[var(--color-heading)]">{selectedTrainee.fullName}</strong> ({selectedTrainee.email})
                    </span>
                  ) : (
                    <span>Select a trainee to continue to course selection.</span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={!selectedTrainee}
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-button bg-[#1F5F8B] hover:bg-[#194E72] dark:bg-[#D8C4A5] dark:hover:bg-[#cbb28d] text-white dark:text-[#07111C] text-xs font-semibold cursor-pointer disabled:opacity-40"
                >
                  <span>Continue to Course Selection</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleRegisterWalkInTrainee} className="space-y-4 max-w-2xl text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[var(--color-text-muted)] mb-1">
                    First Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newTraineeForm.firstName}
                    onChange={(e) =>
                      setNewTraineeForm((f) => ({ ...f, firstName: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-input bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-[var(--color-text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[var(--color-text-muted)] mb-1">
                    Last Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newTraineeForm.lastName}
                    onChange={(e) =>
                      setNewTraineeForm((f) => ({ ...f, lastName: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-input bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-[var(--color-text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[var(--color-text-muted)] mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={newTraineeForm.email}
                    onChange={(e) => setNewTraineeForm((f) => ({ ...f, email: e.target.value }))}
                    className="w-full px-3 py-2 rounded-input bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-[var(--color-text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[var(--color-text-muted)] mb-1">
                    Mobile Phone
                  </label>
                  <input
                    type="text"
                    value={newTraineeForm.phone}
                    onChange={(e) => setNewTraineeForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder="09XXXXXXXXX"
                    className="w-full px-3 py-2 rounded-input bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-[var(--color-text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[var(--color-text-muted)] mb-1">
                    MARINA SRN (Optional)
                  </label>
                  <input
                    type="text"
                    value={newTraineeForm.srn}
                    onChange={(e) => setNewTraineeForm((f) => ({ ...f, srn: e.target.value }))}
                    placeholder="e.g. SRN-2026-00123"
                    className="w-full px-3 py-2 rounded-input bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-[var(--color-text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[var(--color-text-muted)] mb-1">
                    Nationality
                  </label>
                  <input
                    type="text"
                    value={newTraineeForm.nationality}
                    onChange={(e) =>
                      setNewTraineeForm((f) => ({ ...f, nationality: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-input bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-[var(--color-text-primary)]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTraineeMode('SEARCH')}
                  className="px-4 py-2 rounded-button border border-[var(--color-border)] bg-[var(--color-muted-surface)] text-[var(--color-text-secondary)] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={registering}
                  className="px-4 py-2 rounded-button bg-[#1F5F8B] hover:bg-[#194E72] dark:bg-[#D8C4A5] dark:text-[#07111C] text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {registering ? 'Registering Trainee...' : 'Register & Continue'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* STEP 2: COURSE / PACKAGE & BATCH SELECTION */}
      {step === 2 && (
        <div className="p-6 rounded-card bg-[var(--color-surface)] border border-[var(--color-border)] space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--color-border)]">
            <div>
              <h2 className="text-base font-bold font-heading text-[var(--color-heading)]">
                Step 2: Select Training Program &amp; Available Cohort
              </h2>
              <p className="text-xs text-[var(--color-text-muted)]">
                Official tuition fees are enforced server-side. Full batches with 0 open seats cannot be enrolled.
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-panel bg-[var(--color-muted-surface)] border border-[var(--color-border)]">
              <button
                type="button"
                onClick={() => {
                  setOfferingTab('COURSE');
                  setSelectedOffering(null);
                  setSelectedBatch(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-button text-xs font-semibold cursor-pointer ${
                  offeringTab === 'COURSE'
                    ? 'bg-[#1F5F8B] text-white dark:bg-[#D8C4A5] dark:text-[#07111C]'
                    : 'text-[var(--color-text-secondary)]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Courses ({courses.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOfferingTab('PACKAGE');
                  setSelectedOffering(null);
                  setSelectedBatch(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-button text-xs font-semibold cursor-pointer ${
                  offeringTab === 'PACKAGE'
                    ? 'bg-[#1F5F8B] text-white dark:bg-[#D8C4A5] dark:text-[#07111C]'
                    : 'text-[var(--color-text-secondary)]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Packages ({packages.length})</span>
              </button>
            </div>
          </div>

          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-[var(--color-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={offeringSearch}
              onChange={(e) => setOfferingSearch(e.target.value)}
              placeholder={`Search ${offeringTab === 'COURSE' ? 'courses' : 'packages'} by code or title...`}
              className="w-full pl-9 pr-4 py-2 rounded-search bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-xs text-[var(--color-text-primary)] outline-none focus:border-[#1F5F8B]"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[340px] overflow-y-auto pr-1">
            {displayedOfferings.map((item) => {
              const isSelected = selectedOffering?.id === item.id;
              const noPrice = item.price <= 0;
              const hasBatches = item.batches.length > 0;
              const allFull = hasBatches && item.totalAvailableSlots <= 0;

              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={noPrice || allFull}
                  onClick={() => {
                    setSelectedOffering(item);
                    const firstOpen = item.batches.find((b) => !b.isFull) || null;
                    setSelectedBatch(firstOpen);
                  }}
                  className={`p-4 rounded-card border text-left transition-all flex flex-col justify-between gap-2 ${
                    noPrice || allFull
                      ? 'opacity-55 cursor-not-allowed border-[var(--color-border)] bg-[var(--color-muted-surface)]'
                      : isSelected
                        ? 'border-[#1F5F8B] dark:border-[#D8C4A5] bg-[#1F5F8B]/8 dark:bg-[#D8C4A5]/10 cursor-pointer'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-hover-bg)] cursor-pointer'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-badge text-[10px] font-space-grotesk font-bold bg-[#1F5F8B]/10 text-[#1F5F8B] dark:text-[#5FA8D3] border border-[#1F5F8B]/20">
                        {item.code}
                      </span>
                      <span className="text-sm font-extrabold font-space-grotesk text-[var(--color-heading)]">
                        {noPrice ? 'Price Unset' : formatPhp(item.price)}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-[var(--color-heading)] mt-2 line-clamp-2">
                      {item.title}
                    </h3>
                  </div>

                  <div className="pt-2 border-t border-[var(--color-border)] flex items-center justify-between text-[11px]">
                    <span className="text-[var(--color-text-muted)] inline-flex items-center gap-1">
                      <Users className="w-3 h-3" />
                      {hasBatches
                        ? `${item.totalAvailableSlots} seat(s) open`
                        : 'Open walk-in slot'}
                    </span>
                    {allFull && <StatusBadge status="FAILED" label="FULL" />}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Batch selector when selected offering has cohorts */}
          {selectedOffering && selectedOffering.batches.length > 0 && (
            <div className="p-4 rounded-panel bg-[var(--color-muted-surface)] border border-[var(--color-border)] space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] font-space-grotesk flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#1F5F8B] dark:text-[#5FA8D3]" />
                <span>Select Training Batch / Cohort for {selectedOffering.code}</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {selectedOffering.batches.map((b) => {
                  const chosen = selectedBatch?.id === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      disabled={b.isFull}
                      onClick={() => setSelectedBatch(b)}
                      className={`p-3 rounded-panel border text-left text-xs transition-all ${
                        b.isFull
                          ? 'opacity-50 cursor-not-allowed border-rose-500/30 bg-rose-500/5'
                          : chosen
                            ? 'border-[#1F5F8B] dark:border-[#D8C4A5] bg-[var(--color-surface)] cursor-pointer'
                            : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-hover-bg)] cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[var(--color-heading)]">{b.batchCode}</span>
                        <StatusBadge
                          status={b.isFull ? 'REJECTED' : 'ACTIVE'}
                          label={b.isFull ? 'FULL' : `${b.availableSlots}/${b.capacity} OPEN`}
                        />
                      </div>
                      <div className="text-[11px] text-[var(--color-text-muted)] mt-1">
                        {b.startDate ? new Date(b.startDate).toLocaleDateString() : 'Schedule TBA'}
                        {b.endDate ? ` — ${new Date(b.endDate).toLocaleDateString()}` : ''}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-[var(--color-border)] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-button border border-[var(--color-border)] bg-[var(--color-muted-surface)] text-xs font-semibold text-[var(--color-text-secondary)] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Trainee</span>
            </button>

            <button
              type="button"
              disabled={
                !selectedOffering ||
                (selectedOffering.batches.length > 0 && (!selectedBatch || selectedBatch.isFull))
              }
              onClick={() => setStep(3)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-button bg-[#1F5F8B] hover:bg-[#194E72] dark:bg-[#D8C4A5] dark:hover:bg-[#cbb28d] text-white dark:text-[#07111C] text-xs font-semibold cursor-pointer disabled:opacity-40"
            >
              <span>Continue to Payment Method</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: PAYMENT METHOD SELECTION */}
      {step === 3 && selectedTrainee && selectedOffering && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 p-6 rounded-card bg-[var(--color-surface)] border border-[var(--color-border)] space-y-5">
            <div className="pb-3 border-b border-[var(--color-border)]">
              <h2 className="text-base font-bold font-heading text-[var(--color-heading)]">
                Step 3: Select Walk-In Payment Method
              </h2>
              <p className="text-xs text-[var(--color-text-muted)]">
                Choose Cash counter settlement or E-Wallet checkout via PayMongo (TEST MODE).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  {
                    id: 'CASH',
                    title: 'Cash (Counter)',
                    desc: 'Accept counter cash payment with authorized staff verification and official receipt.',
                    icon: Banknote,
                  },
                  {
                    id: 'GCASH',
                    title: 'GCash E-Wallet',
                    desc: 'PayMongo TEST MODE GCash checkout with trusted server-side verification.',
                    icon: Smartphone,
                  },
                  {
                    id: 'PAYMAYA',
                    title: 'PayMaya / Maya',
                    desc: 'PayMongo TEST MODE Maya checkout with trusted server-side verification.',
                    icon: CreditCard,
                  },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                const active = paymentMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id)}
                    className={`p-4 rounded-card border text-left transition-all cursor-pointer space-y-2 ${
                      active
                        ? 'border-[#1F5F8B] dark:border-[#D8C4A5] bg-[#1F5F8B]/8 dark:bg-[#D8C4A5]/10'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-hover-bg)]'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-icon bg-[#1F5F8B]/12 dark:bg-[#5FA8D3]/15 text-[#1F5F8B] dark:text-[#5FA8D3] flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="text-sm font-bold text-[var(--color-heading)]">{m.title}</div>
                    <p className="text-[11px] text-[var(--color-text-muted)] leading-relaxed">
                      {m.desc}
                    </p>
                  </button>
                );
              })}
            </div>

            {paymentMethod === 'CASH' ? (
              <div className="p-4 rounded-panel bg-[var(--color-muted-surface)] border border-[var(--color-border)] space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label
                    className={`p-3 rounded-panel border cursor-pointer flex items-start gap-2.5 ${
                      cashAction === 'VERIFY_NOW'
                        ? 'border-[#1F5F8B] bg-[var(--color-surface)]'
                        : 'border-[var(--color-border)]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="cashAction"
                      checked={cashAction === 'VERIFY_NOW'}
                      onChange={() => setCashAction('VERIFY_NOW')}
                      className="mt-0.5 accent-[#1F5F8B]"
                    />
                    <div>
                      <div className="font-bold text-[var(--color-heading)]">
                        Verify &amp; Issue Receipt Now
                      </div>
                      <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
                        Authorized staff confirms cash received and activates enrollment immediately.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`p-3 rounded-panel border cursor-pointer flex items-start gap-2.5 ${
                      cashAction === 'RECORD_PENDING'
                        ? 'border-[#1F5F8B] bg-[var(--color-surface)]'
                        : 'border-[var(--color-border)]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="cashAction"
                      checked={cashAction === 'RECORD_PENDING'}
                      onChange={() => setCashAction('RECORD_PENDING')}
                      className="mt-0.5 accent-[#1F5F8B]"
                    />
                    <div>
                      <div className="font-bold text-[var(--color-heading)]">
                        Generate Pending Cash Slip
                      </div>
                      <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
                        Issues reference number for later verification in the Payments Ledger.
                      </p>
                    </div>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[var(--color-text-muted)] mb-1">
                      Cash Tendered (Change Calculator Only)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={cashTendered}
                      onChange={(e) => setCashTendered(e.target.value)}
                      placeholder={`e.g. ${selectedOffering.price}`}
                      className="w-full px-3 py-2 rounded-input bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-[var(--color-text-primary)]"
                    />
                  </div>
                  <div className="p-2.5 rounded-panel bg-[var(--color-surface)] border border-[var(--color-border)] flex flex-col justify-center">
                    <span className="text-[10px] uppercase text-[var(--color-text-muted)]">
                      Computed Change Due
                    </span>
                    <strong
                      className={`text-sm font-space-grotesk ${
                        changeDue !== null && changeDue < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {changeDue === null
                        ? '—'
                        : changeDue < 0
                          ? `Short by ${formatPhp(Math.abs(changeDue))}`
                          : formatPhp(changeDue)}
                    </strong>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-panel bg-[var(--color-muted-surface)] border border-[var(--color-border)] text-xs space-y-2">
                <div className="flex items-center gap-2 font-bold text-[var(--color-heading)]">
                  <ShieldCheck className="w-4 h-4 text-[#1F5F8B] dark:text-[#5FA8D3]" />
                  <span>PayMongo Gateway Verification (TEST MODE)</span>
                </div>
                <p className="text-[var(--color-text-secondary)]">
                  Clicking &ldquo;Proceed to Payment&rdquo; initializes an official PayMongo {paymentMethod} checkout session. Enrollment is only activated after trusted server-side gateway confirmation.
                </p>
                {!paymongoReady && (
                  <div className="p-2.5 rounded-panel bg-amber-500/12 border border-amber-500/30 text-amber-800 dark:text-amber-300 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      PAYMONGO_SECRET_KEY (sk_test_...) is not detected in the management app environment. Add it to enable live test-mode e-wallet sessions.
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="text-xs">
              <label className="block text-[10px] font-bold uppercase text-[var(--color-text-muted)] mb-1">
                Counter / Cashier Remarks (Optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Paid at Talisay Registrar Counter Window 2"
                className="w-full px-3 py-2 rounded-input bg-[var(--color-input-bg)] border border-[var(--color-input-border)] text-[var(--color-text-primary)]"
              />
            </div>

            <div className="pt-4 border-t border-[var(--color-border)] flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-button border border-[var(--color-border)] bg-[var(--color-muted-surface)] text-xs font-semibold text-[var(--color-text-secondary)] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Courses</span>
              </button>

              <button
                type="button"
                disabled={processing || (paymentMethod === 'CASH' && changeDue !== null && changeDue < 0)}
                onClick={() => void handleSubmitCheckout()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-button bg-[#1F5F8B] hover:bg-[#194E72] dark:bg-[#D8C4A5] dark:hover:bg-[#cbb28d] text-white dark:text-[#07111C] text-xs font-bold cursor-pointer disabled:opacity-45"
              >
                <Store className="w-4 h-4" />
                <span>
                  {processing
                    ? 'Processing...'
                    : paymentMethod === 'CASH'
                      ? 'Process Walk-In Cash Settlement'
                      : `Initialize ${paymentMethod} Checkout`}
                </span>
              </button>
            </div>
          </div>

          {/* Order Summary Sidebar */}
          <div className="p-5 rounded-card bg-[var(--color-surface)] border border-[var(--color-border)] space-y-4 h-fit">
            <h3 className="text-sm font-bold font-heading text-[var(--color-heading)] pb-2 border-b border-[var(--color-border)]">
              Walk-In Enrollment Summary
            </h3>
            <div className="space-y-3 text-xs">
              <div>
                <span className="text-[10px] uppercase text-[var(--color-text-muted)] block">
                  Trainee
                </span>
                <strong className="text-[var(--color-heading)]">{selectedTrainee.fullName}</strong>
                <div className="text-[11px] text-[var(--color-text-muted)]">
                  {selectedTrainee.email}
                </div>
              </div>
              <div>
                <span className="text-[10px] uppercase text-[var(--color-text-muted)] block">
                  Program ({selectedOffering.itemType})
                </span>
                <strong className="text-[var(--color-heading)]">
                  {selectedOffering.code} — {selectedOffering.title}
                </strong>
              </div>
              <div>
                <span className="text-[10px] uppercase text-[var(--color-text-muted)] block">
                  Assigned Cohort
                </span>
                <strong className="text-[var(--color-heading)]">
                  {selectedBatch ? selectedBatch.batchCode : 'Standard Open Intake'}
                </strong>
              </div>
              <div>
                <span className="text-[10px] uppercase text-[var(--color-text-muted)] block">
                  Channel &amp; Method
                </span>
                <div className="flex items-center gap-1.5 mt-1">
                  <StatusBadge status="ACTIVE" label="WALK-IN" />
                  <StatusBadge status="PENDING" label={paymentMethod} />
                </div>
              </div>
              <div className="pt-3 border-t border-[var(--color-border)] flex items-baseline justify-between">
                <span className="text-[11px] uppercase font-bold text-[var(--color-text-muted)]">
                  Official Tuition Due
                </span>
                <span className="text-xl font-extrabold font-space-grotesk text-[#1F5F8B] dark:text-[#D8C4A5]">
                  {formatPhp(selectedOffering.price)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: E-WALLET PROCESSING / GATEWAY VERIFICATION */}
      {step === 4 && (
        <div className="p-6 rounded-card bg-[var(--color-surface)] border border-[var(--color-border)] max-w-2xl mx-auto space-y-5 text-center">
          <div className="w-12 h-12 rounded-icon bg-[#1F5F8B]/12 dark:bg-[#5FA8D3]/15 text-[#1F5F8B] dark:text-[#5FA8D3] flex items-center justify-center mx-auto">
            {verifyingGateway || processing ? (
              <RefreshCw className="w-6 h-6 animate-spin" />
            ) : (
              <Smartphone className="w-6 h-6" />
            )}
          </div>

          <div className="space-y-1">
            <h2 className="text-lg font-bold font-heading text-[var(--color-heading)]">
              {processing
                ? 'Initializing Walk-In Transaction...'
                : verifyingGateway
                  ? 'Verifying Payment with PayMongo Gateway...'
                  : `${pendingCheckout?.paymentMethod || 'E-Wallet'} Checkout Ready (TEST MODE)`}
            </h2>
            <p className="text-xs text-[var(--color-text-muted)]">
              Complete the payment in PayMongo Checkout, then click Verify below to confirm server-side and issue the Official Receipt.
            </p>
          </div>

          {pendingCheckout && (
            <div className="p-4 rounded-panel bg-[var(--color-muted-surface)] border border-[var(--color-border)] text-left text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-[var(--color-text-muted)]">Reference Number:</span>
                <strong className="font-mono text-[var(--color-heading)]">
                  {pendingCheckout.referenceNumber}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--color-text-muted)]">Official Amount:</span>
                <strong className="font-space-grotesk text-[var(--color-heading)]">
                  {formatPhp(pendingCheckout.amount)}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--color-text-muted)]">Gateway Environment:</span>
                <StatusBadge status="PENDING" label="PAYMONGO TEST MODE" />
              </div>
            </div>
          )}

          {pendingCheckout && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <a
                href={pendingCheckout.checkoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-button bg-[#1F5F8B] hover:bg-[#194E72] text-white text-xs font-bold"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Open PayMongo {pendingCheckout.paymentMethod} Checkout</span>
              </a>
              <button
                type="button"
                disabled={verifyingGateway}
                onClick={() => void handleVerifyEwalletPayment()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-button bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {verifyingGateway ? 'Checking Gateway...' : 'Verify Gateway Confirmation'}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* STEP 5: OFFICIAL RECEIPT & CONFIRMATION */}
      {step === 5 && receipt && (
        <div className="max-w-2xl mx-auto space-y-4">
          <div className="p-6 sm:p-8 rounded-card bg-[var(--color-surface)] border border-[var(--color-border)] shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[var(--color-border)]">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#1F5F8B] dark:text-[#5FA8D3]" />
                  <span className="text-[11px] font-space-grotesk font-bold uppercase tracking-wider text-[#1F5F8B] dark:text-[#5FA8D3]">
                    NEWSIM Official Walk-In Payment Receipt
                  </span>
                </div>
                <h2 className="text-xl font-extrabold font-heading text-[var(--color-heading)]">
                  {receipt.receiptNo}
                </h2>
                <p className="text-xs text-[var(--color-text-muted)]">
                  New Simulator Center of the Philippines Inc. (NEWSIM)
                </p>
              </div>
              <div className="text-left sm:text-right space-y-1">
                <StatusBadge
                  status={receipt.status === 'PAID' || receipt.status === 'VERIFIED' ? 'VERIFIED' : 'PENDING'}
                  label={receipt.status === 'PAID' || receipt.status === 'VERIFIED' ? 'VERIFIED & ENROLLED' : 'PENDING CASHIER VERIFICATION'}
                  dot
                />
                <div className="text-[11px] font-space-grotesk text-[var(--color-text-muted)]">
                  {new Date(receipt.paidAt).toLocaleString()}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-panel bg-[var(--color-muted-surface)] border border-[var(--color-border)] space-y-1.5">
                <span className="text-[10px] font-bold uppercase text-[var(--color-text-muted)] block">
                  Trainee Details
                </span>
                <div className="font-bold text-[var(--color-heading)]">
                  {receipt.trainee.fullName}
                </div>
                <div className="text-[var(--color-text-secondary)]">SRN: {receipt.trainee.srn}</div>
                <div className="text-[var(--color-text-muted)]">{receipt.trainee.email}</div>
                <div className="text-[var(--color-text-muted)]">{receipt.trainee.phone}</div>
              </div>

              <div className="p-3.5 rounded-panel bg-[var(--color-muted-surface)] border border-[var(--color-border)] space-y-1.5">
                <span className="text-[10px] font-bold uppercase text-[var(--color-text-muted)] block">
                  Enrollment &amp; Transaction
                </span>
                <div className="font-bold text-[var(--color-heading)]">
                  {receipt.course.code} — {receipt.course.title}
                </div>
                <div className="text-[var(--color-text-secondary)]">
                  Cohort: {receipt.course.batchCode}
                </div>
                <div className="text-[var(--color-text-muted)]">
                  Ref: <span className="font-mono">{receipt.referenceNumber}</span>
                </div>
                <div className="text-[var(--color-text-muted)]">
                  Channel: <strong>WALK-IN</strong> • Method: <strong>{receipt.paymentMethod}</strong>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-panel bg-[#1F5F8B]/8 dark:bg-[#D8C4A5]/10 border border-[#1F5F8B]/25 dark:border-[#D8C4A5]/30 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase text-[var(--color-text-muted)] block">
                  Total Amount Settled
                </span>
                <span className="text-xs text-[var(--color-text-secondary)]">
                  Assisted by: {receipt.collectedBy}
                </span>
              </div>
              <div className="text-2xl font-extrabold font-space-grotesk text-[#1F5F8B] dark:text-[#D8C4A5]">
                {formatPhp(receipt.amount)}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--color-border)] print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-button border border-[var(--color-border)] bg-[var(--color-muted-surface)] hover:bg-[var(--color-hover-bg)] text-xs font-semibold text-[var(--color-text-primary)] cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Official Receipt</span>
              </button>

              <div className="flex items-center gap-2">
                <Link
                  href="/admin/payments"
                  className="px-4 py-2 rounded-button border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-hover-bg)]"
                >
                  Open Payments Ledger
                </Link>
                <button
                  type="button"
                  onClick={resetKiosk}
                  className="px-4 py-2 rounded-button bg-[#1F5F8B] hover:bg-[#194E72] dark:bg-[#D8C4A5] dark:text-[#07111C] text-white text-xs font-semibold cursor-pointer"
                >
                  Next Walk-In Enrollee
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
