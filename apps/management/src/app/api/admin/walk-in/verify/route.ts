import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  supabaseAdmin,
  dispatchNotificationEvent,
  NOTIFICATION_EVENTS,
  resolveRealSrn,
} from '@newsim/database';
import {
  isAdminContext,
  requestMeta,
  requireAdmin,
  writeAdminAudit,
} from '@/lib/admin-api';

export const dynamic = 'force-dynamic';

function generateReceiptNo(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `OR-WKI-${datePart}-${rand}`;
}

export async function GET(request: NextRequest) {
  const ctx = await requireAdmin(request, { permission: 'PAYMENT_VERIFY', requireFinancial: true });
  if (!isAdminContext(ctx)) return ctx;

  try {
    const { searchParams } = new URL(request.url);
    const enrollmentId = searchParams.get('enrollmentId') || searchParams.get('enrollment_id') || '';
    const paymentId = searchParams.get('paymentId') || searchParams.get('payment_id') || '';
    const sessionId = searchParams.get('sessionId') || searchParams.get('session_id') || '';
    const { ip, userAgent } = requestMeta(request);

    if (!enrollmentId && !paymentId && !sessionId) {
      return NextResponse.json(
        { success: false, error: 'enrollmentId, paymentId, or sessionId is required.' },
        { status: 400 }
      );
    }

    const baseSelect = `
      *,
      enrollments (
        id,
        course_id,
        package_id,
        batch_id,
        status,
        enrollment_channel,
        batches (id, batch_code, start_date, end_date, capacity, enrolled_count, status),
        courses (id, code, name),
        course_packages (id, package_code, name)
      )
    `;

    let query = supabaseAdmin.from('payments').select(baseSelect);
    if (paymentId) query = query.eq('id', paymentId);
    else if (sessionId) query = query.eq('paymongo_checkout_id', sessionId);
    else query = query.eq('enrollment_id', enrollmentId);

    const { data: payment, error: pErr } = await query
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (pErr || !payment) {
      return NextResponse.json(
        { success: false, error: 'Walk-in payment record not found.' },
        { status: 404 }
      );
    }

    const cashierName =
      `${ctx.user.firstName || ''} ${ctx.user.lastName || ''}`.trim() || ctx.user.email || 'Authorized Registrar';

    const buildReceipt = async (payRow: any) => {
      const [{ data: profile }, { data: trainee }] = await Promise.all([
        supabaseAdmin
          .from('profiles')
          .select('first_name, last_name, email, phone')
          .eq('id', payRow.trainee_id)
          .maybeSingle(),
        supabaseAdmin
          .from('trainees')
          .select('trainee_number, srn, address, city, province, nationality')
          .eq('profile_id', payRow.trainee_id)
          .maybeSingle(),
      ]);

      const enr = Array.isArray(payRow.enrollments) ? payRow.enrollments[0] : payRow.enrollments;
      const course = enr?.courses || {};
      const pkg = enr?.course_packages || {};
      const batch = enr?.batches || {};

      return {
        receiptNo:
          payRow.receipt_number || `OR-WKI-${String(payRow.id).slice(0, 8).toUpperCase()}`,
        referenceNumber:
          payRow.reference_number || `WKI-${String(payRow.id).slice(0, 8).toUpperCase()}`,
        paymongoCheckoutId: payRow.paymongo_checkout_id || null,
        paymongoPaymentId: payRow.paymongo_payment_id || null,
        amount: Number(payRow.amount) || 0,
        paymentMethod: payRow.payment_method || 'GCASH',
        paymentChannel: payRow.payment_channel || 'WALK_IN',
        environment: payRow.payment_environment || 'TEST',
        status: payRow.status,
        paidAt: payRow.paid_at || payRow.verified_at || payRow.created_at,
        collectedBy: cashierName,
        notes: payRow.notes || '',
        trainee: {
          fullName: `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim() || 'Maritime Trainee',
          email: profile?.email || '',
          phone: profile?.phone || 'N/A',
          srn: resolveRealSrn(trainee) || trainee?.srn || 'SRN-PENDING',
          traineeNumber: trainee?.trainee_number || 'TRN-PENDING',
          address: [trainee?.address, trainee?.city, trainee?.province].filter(Boolean).join(', ') || 'N/A',
          nationality: trainee?.nationality || 'Filipino',
        },
        course: {
          title: pkg?.name || course?.name || 'Maritime Training Program',
          code: pkg?.package_code || course?.code || 'STCW',
          batchCode: batch?.batch_code || 'Assigned Cohort',
          startDate: batch?.start_date || '',
          endDate: batch?.end_date || '',
          centerName: 'NEWSIM Maritime Training Center',
        },
      };
    };

    // Already paid/verified — idempotent return!
    if (payment.status === 'PAID' || payment.status === 'VERIFIED') {
      return NextResponse.json({
        success: true,
        isPaid: true,
        paymentStatus: payment.status,
        receipt: await buildReceipt(payment),
      });
    }

    // Server-side PayMongo verification (NEVER trust client claims)
    const secretKey = process.env.PAYMONGO_SECRET_KEY;
    if (!secretKey || !secretKey.startsWith('sk_test_')) {
      return NextResponse.json(
        { success: false, error: 'Payment gateway TEST MODE key is not configured.' },
        { status: 503 }
      );
    }

    const targetSessionId = sessionId || payment.paymongo_checkout_id;
    if (!targetSessionId) {
      return NextResponse.json(
        { success: false, error: 'No PayMongo checkout session is associated with this payment.' },
        { status: 400 }
      );
    }

    const authHeader = 'Basic ' + Buffer.from(`${secretKey}:`).toString('base64');
    const pmRes = await fetch(`https://api.paymongo.com/v1/checkout_sessions/${targetSessionId}`, {
      method: 'GET',
      headers: { Authorization: authHeader },
    });
    const pmData = await pmRes.json();

    if (!pmRes.ok || !pmData.data) {
      return NextResponse.json(
        { success: false, error: 'Could not verify payment status with PayMongo gateway.' },
        { status: 502 }
      );
    }

    const attrs = pmData.data.attributes || {};
    const pmPayments: any[] = Array.isArray(attrs.payments) ? attrs.payments : [];
    const succeededPm = pmPayments.find(
      (p) =>
        String(p?.attributes?.status || '').toLowerCase() === 'paid' ||
        String(p?.attributes?.status || '').toLowerCase() === 'succeeded'
    );
    const isPaid =
      String(attrs.payment_status || '').toLowerCase() === 'paid' || Boolean(succeededPm);

    if (!isPaid) {
      return NextResponse.json({
        success: true,
        isPaid: false,
        paymentStatus: 'PENDING',
        message: 'Payment has not yet been confirmed by PayMongo. Please complete the e-wallet checkout and check again.',
      });
    }

    const now = new Date().toISOString();
    const receiptNumber = payment.receipt_number || generateReceiptNo();
    const paymongoPaymentId = succeededPm?.id || payment.paymongo_payment_id || null;

    // Atomic conditional update to prevent double processing
    const { data: updatedPayment, error: upErr } = await supabaseAdmin
      .from('payments')
      .update({
        status: 'PAID',
        receipt_number: receiptNumber,
        paymongo_payment_id: paymongoPaymentId,
        verified_by: ctx.user.id,
        verified_at: now,
        paid_at: now,
        updated_at: now,
      })
      .eq('id', payment.id)
      .neq('status', 'PAID')
      .neq('status', 'VERIFIED')
      .select(baseSelect)
      .maybeSingle();

    if (upErr) throw upErr;
    const finalPayment = updatedPayment || { ...payment, status: 'PAID', receipt_number: receiptNumber };

    const enr = Array.isArray(finalPayment.enrollments)
      ? finalPayment.enrollments[0]
      : finalPayment.enrollments;
    const targetEnrollmentId = finalPayment.enrollment_id || enr?.id;

    if (targetEnrollmentId) {
      await supabaseAdmin
        .from('enrollments')
        .update({
          status: 'ENROLLED',
          enrolled_at: now,
          reviewed_by: ctx.user.id,
          reviewed_at: now,
          review_notes: `Walk-in ${finalPayment.payment_method} payment verified via PayMongo (${receiptNumber})`,
          updated_at: now,
        })
        .eq('id', targetEnrollmentId);

      await supabaseAdmin
        .from('trainees')
        .update({ enrollment_status: 'ACTIVE', updated_at: now })
        .eq('profile_id', finalPayment.trainee_id);

      if (enr?.batch_id) {
        const { count: newCount } = await supabaseAdmin
          .from('enrollments')
          .select('id', { count: 'exact', head: true })
          .eq('batch_id', enr.batch_id)
          .in('status', ['ENROLLED', 'ACTIVE', 'APPROVED', 'PENDING_REVIEW', 'PAYMENT_PENDING']);
        const cap = Math.min(Math.max(1, Number(enr.batches?.capacity) || 24), 24);
        await supabaseAdmin
          .from('batches')
          .update({
            enrolled_count: newCount || 1,
            status: (newCount || 1) >= cap ? 'FULL' : enr.batches?.status || 'OPEN',
            updated_at: now,
          })
          .eq('id', enr.batch_id);
      }

      try {
        await dispatchNotificationEvent({
          event: NOTIFICATION_EVENTS.PAYMENT_CONFIRMED,
          traineeId: finalPayment.trainee_id,
          courseId: enr?.course_id || undefined,
          batchId: enr?.batch_id || undefined,
          entityType: 'PAYMENT',
          entityId: finalPayment.id,
          metadata: { paymentNumber: receiptNumber, amount: Number(finalPayment.amount) || 0 },
        });
        await dispatchNotificationEvent({
          event: NOTIFICATION_EVENTS.ENROLLMENT_ACTIVATED,
          traineeId: finalPayment.trainee_id,
          courseId: enr?.course_id || undefined,
          batchId: enr?.batch_id || undefined,
          entityType: 'ENROLLMENT',
          entityId: targetEnrollmentId,
        });
      } catch (notifyErr) {
        console.warn('Walk-in e-wallet notification warning:', notifyErr);
      }
    }

    await writeAdminAudit({
      actorId: ctx.user.id,
      action: 'WALK_IN_EWALLET_PAYMENT_VERIFIED',
      entityType: 'PAYMENT',
      entityId: finalPayment.id,
      details: {
        traineeId: finalPayment.trainee_id,
        enrollmentId: targetEnrollmentId,
        amount: finalPayment.amount,
        paymentMethod: finalPayment.payment_method,
        receiptNumber,
        paymongoPaymentId,
        paymentChannel: 'WALK_IN',
      },
      ip,
      userAgent,
    });

    return NextResponse.json({
      success: true,
      isPaid: true,
      paymentStatus: 'PAID',
      receipt: await buildReceipt(finalPayment),
    });
  } catch (error: any) {
    console.error('Walk-in payment verification error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to verify walk-in payment.' },
      { status: 500 }
    );
  }
}
