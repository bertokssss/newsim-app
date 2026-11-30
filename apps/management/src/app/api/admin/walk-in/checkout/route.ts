import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  supabaseAdmin,
  dispatchNotificationEvent,
  NOTIFICATION_EVENTS,
  resolveRealSrn,
} from '@newsim/database';
import { resolveSafeAppOrigin } from '@newsim/auth';
import {
  getDefaultCenterId,
  isAdminContext,
  requestMeta,
  requireAdmin,
  writeAdminAudit,
} from '@/lib/admin-api';

export const dynamic = 'force-dynamic';

function generateWalkInReceiptNo(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `OR-WKI-${datePart}-${rand}`;
}

function generateWalkInReference(method: string): string {
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `WKI-${method}-${rand}`;
}

async function buildWalkInReceipt(params: {
  payment: any;
  traineeId: string;
  course: any;
  pkg: any;
  batch: any;
  cashierName: string;
}) {
  const [{ data: profile }, { data: trainee }] = await Promise.all([
    supabaseAdmin
      .from('profiles')
      .select('first_name, last_name, email, phone')
      .eq('id', params.traineeId)
      .maybeSingle(),
    supabaseAdmin
      .from('trainees')
      .select('trainee_number, srn, address, city, province, nationality')
      .eq('profile_id', params.traineeId)
      .maybeSingle(),
  ]);

  return {
    receiptNo:
      params.payment.receipt_number ||
      `OR-WKI-${String(params.payment.id || '').slice(0, 8).toUpperCase()}`,
    referenceNumber:
      params.payment.reference_number ||
      `WKI-${String(params.payment.id || '').slice(0, 8).toUpperCase()}`,
    amount: Number(params.payment.amount) || 0,
    paymentMethod: params.payment.payment_method || 'CASH',
    paymentChannel: 'WALK_IN',
    environment: params.payment.payment_environment || (params.payment.payment_method === 'CASH' ? 'COUNTER' : 'TEST'),
    status: params.payment.status || 'PAID',
    paidAt: params.payment.paid_at || params.payment.verified_at || new Date().toISOString(),
    collectedBy: params.cashierName,
    notes: params.payment.notes || '',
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
      title: params.pkg?.name || params.course?.name || 'Maritime Training Program',
      code: params.pkg?.package_code || params.course?.code || 'STCW',
      batchCode: params.batch?.batch_code || 'Assigned Cohort',
      startDate: params.batch?.start_date || '',
      endDate: params.batch?.end_date || '',
      centerName: 'NEWSIM Maritime Training Center',
    },
  };
}

export async function POST(request: NextRequest) {
  const ctx = await requireAdmin(request, { permission: 'PAYMENT_VERIFY', requireFinancial: true });
  if (!isAdminContext(ctx)) return ctx;

  try {
    const body = await request.json().catch(() => ({}));
    const {
      traineeId,
      courseId,
      packageId,
      batchId,
      paymentMethod,
      cashAction = 'VERIFY_NOW',
      notes = '',
    } = body || {};
    const { ip, userAgent } = requestMeta(request);

    if (!traineeId) {
      return NextResponse.json(
        { success: false, error: 'Trainee selection is required.' },
        { status: 400 }
      );
    }

    if (!courseId && !packageId) {
      return NextResponse.json(
        { success: false, error: 'Please select a course or course package.' },
        { status: 400 }
      );
    }

    const normalizedMethod = String(paymentMethod || '').toUpperCase().trim();
    if (!['CASH', 'GCASH', 'PAYMAYA', 'MAYA'].includes(normalizedMethod)) {
      return NextResponse.json(
        { success: false, error: 'Supported walk-in payment methods are Cash, GCash, and PayMaya.' },
        { status: 400 }
      );
    }
    const dbMethod = normalizedMethod === 'MAYA' ? 'PAYMAYA' : normalizedMethod;

    // 1. Validate trainee exists
    const { data: traineeRow } = await supabaseAdmin
      .from('trainees')
      .select('profile_id, training_center_id, profiles!inner(first_name, last_name, email, phone)')
      .eq('profile_id', traineeId)
      .maybeSingle();

    if (!traineeRow) {
      return NextResponse.json(
        { success: false, error: 'Selected trainee record was not found.' },
        { status: 404 }
      );
    }
    const traineeProfile: any = Array.isArray(traineeRow.profiles)
      ? traineeRow.profiles[0]
      : traineeRow.profiles;

    // 2. Authoritative server-side course/package price lookup (NEVER trust client amount)
    let course: any = null;
    let pkg: any = null;
    let resolvedCourseId: string | null = courseId || null;

    if (packageId) {
      const { data: pkgRow } = await supabaseAdmin
        .from('course_packages')
        .select('id, package_code, name, package_price, course_package_items(course_id)')
        .eq('id', packageId)
        .maybeSingle();
      if (!pkgRow) {
        return NextResponse.json(
          { success: false, error: 'Selected course package was not found.' },
          { status: 404 }
        );
      }
      pkg = pkgRow;
      if (!resolvedCourseId && Array.isArray(pkgRow.course_package_items) && pkgRow.course_package_items[0]?.course_id) {
        resolvedCourseId = pkgRow.course_package_items[0].course_id;
      }
    }

    if (resolvedCourseId) {
      const { data: courseRow } = await supabaseAdmin
        .from('courses')
        .select('id, code, name, price, training_center_id')
        .eq('id', resolvedCourseId)
        .maybeSingle();
      if (!courseRow && !pkg) {
        return NextResponse.json(
          { success: false, error: 'Selected course was not found.' },
          { status: 404 }
        );
      }
      course = courseRow;
    }

    const authoritativePrice = Number(pkg ? pkg.package_price : course?.price);
    if (!Number.isFinite(authoritativePrice) || authoritativePrice <= 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'Official course or package tuition price is not configured. Please update course pricing first.',
        },
        { status: 422 }
      );
    }

    // 3. Batch & real-time seat availability check
    let batch: any = null;
    if (batchId) {
      const { data: batchRow } = await supabaseAdmin
        .from('batches')
        .select('id, batch_code, course_id, start_date, end_date, capacity, enrolled_count, status, training_center_id')
        .eq('id', batchId)
        .maybeSingle();
      if (!batchRow) {
        return NextResponse.json(
          { success: false, error: 'Selected training batch was not found.' },
          { status: 404 }
        );
      }
      batch = batchRow;

      const { count: liveOccupied } = await supabaseAdmin
        .from('enrollments')
        .select('id', { count: 'exact', head: true })
        .eq('batch_id', batchId)
        .in('status', ['ENROLLED', 'ACTIVE', 'APPROVED', 'PENDING_REVIEW', 'PAYMENT_PENDING']);

      const maxCap = Math.min(Math.max(1, Number(batch.capacity) || 24), 24);
      const occupied = Math.max(Number(batch.enrolled_count) || 0, liveOccupied || 0);
      if (occupied >= maxCap || String(batch.status || '').toUpperCase() === 'FULL') {
        return NextResponse.json(
          {
            success: false,
            error: `Batch ${batch.batch_code} has no available seats remaining (${occupied}/${maxCap}). Please select another cohort.`,
          },
          { status: 409 }
        );
      }
    }

    // 4. Prevent duplicate active enrollment or duplicate verified payment
    let dupEnrQuery = supabaseAdmin
      .from('enrollments')
      .select('id, status, batch_id')
      .eq('trainee_id', traineeId);

    if (packageId) dupEnrQuery = dupEnrQuery.eq('package_id', packageId);
    else if (resolvedCourseId) dupEnrQuery = dupEnrQuery.eq('course_id', resolvedCourseId);

    const { data: existingEnrollments } = await dupEnrQuery.order('created_at', { ascending: false });
    const alreadyActive = (existingEnrollments || []).find((e: any) =>
      ['ENROLLED', 'ACTIVE', 'APPROVED', 'COMPLETED'].includes(String(e.status || '').toUpperCase())
    );
    if (alreadyActive) {
      return NextResponse.json(
        {
          success: false,
          error: 'This trainee already has an active or completed enrollment for the selected program.',
        },
        { status: 409 }
      );
    }

    const reusablePendingEnr = (existingEnrollments || []).find((e: any) =>
      ['PAYMENT_PENDING', 'PENDING_REVIEW', 'NEW'].includes(String(e.status || '').toUpperCase())
    );

    const now = new Date().toISOString();
    const centerId =
      batch?.training_center_id ||
      course?.training_center_id ||
      ctx.centerId ||
      traineeRow.training_center_id ||
      (await getDefaultCenterId());

    // Create or reuse walk-in enrollment
    let enrollmentId: string;
    if (reusablePendingEnr) {
      enrollmentId = reusablePendingEnr.id;
      // Verify no paid payment already exists on this enrollment
      const { data: paidExisting } = await supabaseAdmin
        .from('payments')
        .select('id, status')
        .eq('enrollment_id', enrollmentId)
        .in('status', ['PAID', 'VERIFIED'])
        .maybeSingle();

      if (paidExisting) {
        return NextResponse.json(
          { success: false, error: 'A verified payment already exists for this enrollment.' },
          { status: 409 }
        );
      }

      await supabaseAdmin
        .from('enrollments')
        .update({
          batch_id: batch?.id || reusablePendingEnr.batch_id || null,
          enrollment_channel: 'WALK_IN',
          walk_in_assisted_by: ctx.user.id,
          updated_at: now,
        })
        .eq('id', enrollmentId);
    } else {
      const { data: newEnr, error: enrErr } = await supabaseAdmin
        .from('enrollments')
        .insert({
          trainee_id: traineeId,
          course_id: resolvedCourseId,
          package_id: packageId || null,
          batch_id: batch?.id || null,
          training_center_id: centerId,
          status: 'PAYMENT_PENDING',
          enrollment_channel: 'WALK_IN',
          walk_in_assisted_by: ctx.user.id,
          created_at: now,
          updated_at: now,
        })
        .select('id')
        .single();

      if (enrErr || !newEnr) {
        console.error('Walk-in enrollment creation error:', enrErr);
        return NextResponse.json(
          { success: false, error: enrErr?.message || 'Failed to create walk-in enrollment.' },
          { status: 500 }
        );
      }
      enrollmentId = newEnr.id;
    }

    const cashierName =
      `${ctx.user.firstName || ''} ${ctx.user.lastName || ''}`.trim() || ctx.user.email || 'Authorized Registrar';

    // =========================================================================
    // FLOW A: CASH WALK-IN PAYMENT
    // =========================================================================
    if (dbMethod === 'CASH') {
      const verifyNow = cashAction !== 'RECORD_PENDING';
      const referenceNumber = generateWalkInReference('CASH');
      const receiptNumber = generateWalkInReceiptNo();
      const paymentStatus = verifyNow ? 'PAID' : 'PENDING';

      const { data: existingPay } = await supabaseAdmin
        .from('payments')
        .select('id')
        .eq('enrollment_id', enrollmentId)
        .not('status', 'in', '("PAID","VERIFIED")')
        .maybeSingle();

      const paymentPayload: Record<string, any> = {
        trainee_id: traineeId,
        enrollment_id: enrollmentId,
        amount: authoritativePrice,
        payment_method: 'CASH',
        payment_channel: 'WALK_IN',
        payment_environment: 'COUNTER',
        reference_number: referenceNumber,
        receipt_number: receiptNumber,
        collected_by: ctx.user.id,
        notes: String(notes || '').trim() || 'Walk-in counter cash settlement',
        status: paymentStatus,
        verified_by: verifyNow ? ctx.user.id : null,
        verified_at: verifyNow ? now : null,
        paid_at: verifyNow ? now : null,
        updated_at: now,
      };

      let paymentRecord: any;
      if (existingPay) {
        const { data: updated, error: uErr } = await supabaseAdmin
          .from('payments')
          .update(paymentPayload)
          .eq('id', existingPay.id)
          .select('*')
          .single();
        if (uErr) throw uErr;
        paymentRecord = updated;
      } else {
        const { data: inserted, error: iErr } = await supabaseAdmin
          .from('payments')
          .insert({ ...paymentPayload, created_at: now })
          .select('*')
          .single();
        if (iErr) throw iErr;
        paymentRecord = inserted;
      }

      if (verifyNow) {
        await supabaseAdmin
          .from('enrollments')
          .update({
            status: 'ENROLLED',
            enrolled_at: now,
            reviewed_by: ctx.user.id,
            reviewed_at: now,
            review_notes: `Walk-in cash payment verified (${receiptNumber})`,
            updated_at: now,
          })
          .eq('id', enrollmentId);

        await supabaseAdmin
          .from('trainees')
          .update({ enrollment_status: 'ACTIVE', updated_at: now })
          .eq('profile_id', traineeId);

        if (batch?.id) {
          const { count: newCount } = await supabaseAdmin
            .from('enrollments')
            .select('id', { count: 'exact', head: true })
            .eq('batch_id', batch.id)
            .in('status', ['ENROLLED', 'ACTIVE', 'APPROVED', 'PENDING_REVIEW', 'PAYMENT_PENDING']);
          const updatedCount = newCount || (Number(batch.enrolled_count) || 0) + 1;
          const cap = Math.min(Math.max(1, Number(batch.capacity) || 24), 24);
          await supabaseAdmin
            .from('batches')
            .update({
              enrolled_count: updatedCount,
              status: updatedCount >= cap ? 'FULL' : batch.status,
              updated_at: now,
            })
            .eq('id', batch.id);
        }

        try {
          await dispatchNotificationEvent({
            event: NOTIFICATION_EVENTS.PAYMENT_CONFIRMED,
            traineeId,
            courseId: resolvedCourseId || undefined,
            batchId: batch?.id || undefined,
            entityType: 'PAYMENT',
            entityId: paymentRecord.id,
            metadata: { paymentNumber: receiptNumber, amount: authoritativePrice },
          });
          await dispatchNotificationEvent({
            event: NOTIFICATION_EVENTS.ENROLLMENT_ACTIVATED,
            traineeId,
            courseId: resolvedCourseId || undefined,
            batchId: batch?.id || undefined,
            entityType: 'ENROLLMENT',
            entityId: enrollmentId,
          });
        } catch (notifyErr) {
          console.warn('Walk-in cash notification warning:', notifyErr);
        }
      } else {
        await supabaseAdmin
          .from('enrollments')
          .update({
            status: 'PENDING_REVIEW',
            review_notes: `Walk-in cash reference issued (${referenceNumber}) — awaiting cashier verification`,
            updated_at: now,
          })
          .eq('id', enrollmentId);
      }

      await writeAdminAudit({
        actorId: ctx.user.id,
        action: verifyNow ? 'WALK_IN_CASH_PAYMENT_VERIFIED' : 'WALK_IN_CASH_REFERENCE_ISSUED',
        entityType: 'PAYMENT',
        entityId: paymentRecord.id,
        details: {
          traineeId,
          enrollmentId,
          courseId: resolvedCourseId,
          packageId: packageId || null,
          batchId: batch?.id || null,
          amount: authoritativePrice,
          receiptNumber,
          referenceNumber,
          paymentChannel: 'WALK_IN',
          paymentMethod: 'CASH',
        },
        ip,
        userAgent,
      });

      const receipt = await buildWalkInReceipt({
        payment: paymentRecord,
        traineeId,
        course,
        pkg,
        batch,
        cashierName,
      });

      return NextResponse.json({
        success: true,
        mode: 'CASH',
        verified: verifyNow,
        paymentId: paymentRecord.id,
        enrollmentId,
        amount: authoritativePrice,
        referenceNumber,
        receiptNumber,
        receipt,
      });
    }

    // =========================================================================
    // FLOW B: GCASH / PAYMAYA WALK-IN PAYMENT VIA PAYMONGO TEST MODE
    // =========================================================================
    const secretKey = process.env.PAYMONGO_SECRET_KEY;
    if (!secretKey || !secretKey.startsWith('sk_test_')) {
      return NextResponse.json(
        {
          success: false,
          error:
            'PayMongo TEST MODE key (PAYMONGO_SECRET_KEY=sk_test_...) is not configured in environment. E-wallet checkout requires gateway configuration.',
        },
        { status: 503 }
      );
    }

    const authHeader = 'Basic ' + Buffer.from(`${secretKey}:`).toString('base64');
    const baseUrl = resolveSafeAppOrigin(request, 'http://localhost:3000');
    const paymongoType = dbMethod === 'PAYMAYA' ? 'paymaya' : 'gcash';
    const itemTitle = pkg?.name || course?.name || 'Maritime Training Program';

    const pmRes = await fetch('https://api.paymongo.com/v1/checkout_sessions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader,
      },
      body: JSON.stringify({
        data: {
          attributes: {
            billing: {
              name:
                `${traineeProfile?.first_name || 'Walk-In'} ${traineeProfile?.last_name || 'Trainee'}`.trim(),
              email: traineeProfile?.email || 'walkin@newsim.ph',
              phone: traineeProfile?.phone || '09171234567',
            },
            line_items: [
              {
                name: `${itemTitle}${batch?.batch_code ? ` (${batch.batch_code})` : ''} [Walk-In Kiosk]`,
                amount: Math.round(authoritativePrice * 100),
                currency: 'PHP',
                quantity: 1,
              },
            ],
            payment_method_types: [paymongoType],
            description: `NEWSIM Walk-In Tuition Settlement (TEST MODE) - ${itemTitle}`,
            success_url: `${baseUrl}/admin/walk-in?verify_session=1&enrollment_id=${enrollmentId}`,
            cancel_url: `${baseUrl}/admin/walk-in?cancelled=1&enrollment_id=${enrollmentId}`,
            metadata: {
              enrollment_id: enrollmentId,
              trainee_id: traineeId,
              channel: 'WALK_IN',
              environment: 'TEST',
            },
          },
        },
      }),
    });

    const pmJson = await pmRes.json();
    if (!pmRes.ok || pmJson.errors) {
      console.error('PayMongo walk-in checkout error:', pmJson);
      return NextResponse.json(
        {
          success: false,
          error: pmJson.errors?.[0]?.detail || 'Failed to initialize PayMongo checkout session.',
        },
        { status: 502 }
      );
    }

    const checkoutUrl = pmJson.data?.attributes?.checkout_url;
    const checkoutSessionId = pmJson.data?.id;
    const referenceNumber = `WKI-${dbMethod}-${String(checkoutSessionId || '').slice(-8).toUpperCase()}`;

    const { data: existingPay } = await supabaseAdmin
      .from('payments')
      .select('id')
      .eq('enrollment_id', enrollmentId)
      .not('status', 'in', '("PAID","VERIFIED")')
      .maybeSingle();

    const ewalletPayload: Record<string, any> = {
      trainee_id: traineeId,
      enrollment_id: enrollmentId,
      amount: authoritativePrice,
      payment_method: dbMethod,
      payment_channel: 'WALK_IN',
      payment_environment: 'TEST',
      paymongo_checkout_id: checkoutSessionId,
      paymongo_checkout_url: checkoutUrl,
      reference_number: referenceNumber,
      collected_by: ctx.user.id,
      notes: String(notes || '').trim() || `Walk-in ${dbMethod} gateway checkout`,
      status: 'PENDING',
      updated_at: now,
    };

    let paymentRecord: any;
    if (existingPay) {
      const { data: updated, error: uErr } = await supabaseAdmin
        .from('payments')
        .update(ewalletPayload)
        .eq('id', existingPay.id)
        .select('*')
        .single();
      if (uErr) throw uErr;
      paymentRecord = updated;
    } else {
      const { data: inserted, error: iErr } = await supabaseAdmin
        .from('payments')
        .insert({ ...ewalletPayload, created_at: now })
        .select('*')
        .single();
      if (iErr) throw iErr;
      paymentRecord = inserted;
    }

    await writeAdminAudit({
      actorId: ctx.user.id,
      action: 'WALK_IN_EWALLET_CHECKOUT_CREATED',
      entityType: 'PAYMENT',
      entityId: paymentRecord.id,
      details: {
        traineeId,
        enrollmentId,
        amount: authoritativePrice,
        paymentMethod: dbMethod,
        checkoutSessionId,
        referenceNumber,
        paymentChannel: 'WALK_IN',
      },
      ip,
      userAgent,
    });

    return NextResponse.json({
      success: true,
      mode: 'EWALLET',
      verified: false,
      paymentId: paymentRecord.id,
      enrollmentId,
      checkoutSessionId,
      checkoutUrl,
      referenceNumber,
      amount: authoritativePrice,
      paymentMethod: dbMethod,
      environment: 'TEST',
    });
  } catch (error: any) {
    console.error('Walk-in checkout error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Walk-in checkout failed.' },
      { status: 500 }
    );
  }
}
