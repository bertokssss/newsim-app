import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@newsim/database';
import {
  formatPayment,
  isAdminContext,
  matchesSearch,
  PAYMENT_SELECT,
  requestMeta,
  requireAdmin,
  unwrap,
  writeAdminAudit,
} from '@/lib/admin-api';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const ctx = await requireAdmin(request, { permission: 'PAYMENT_VIEW', requireFinancial: true });
  if (!isAdminContext(ctx)) return ctx;

  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim().toLowerCase() || '';
    const status = (searchParams.get('status') || 'ALL').toUpperCase();
    const method = (searchParams.get('method') || 'ALL').toUpperCase();
    const channel = (searchParams.get('channel') || 'ALL').toUpperCase();
    const sortBy = searchParams.get('sortBy') || 'createdAt';
    const sortOrder = searchParams.get('sortOrder') === 'asc' ? 'asc' : 'desc';

    const pageParam = parseInt(searchParams.get('page') || '1', 10);
    const pageSizeParam = parseInt(
      searchParams.get('pageSize') || searchParams.get('limit') || '25',
      10
    );
    const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;
    const pageSize =
      Number.isFinite(pageSizeParam) && pageSizeParam > 0
        ? Math.min(pageSizeParam, 200)
        : 25;

    const { data, error } = await supabaseAdmin
      .from('payments')
      .select(PAYMENT_SELECT)
      .order('created_at', { ascending: false });
    if (error) throw error;

    let payments = (data || [])
      .filter((row: any) => {
        if (!ctx.centerId) return true;
        const enrollment = unwrap(row.enrollments);
        return !enrollment?.training_center_id || enrollment.training_center_id === ctx.centerId;
      })
      .map(formatPayment);

    if (search) {
      payments = payments.filter((p: any) =>
        matchesSearch(
          [p.paymentNo, p.traineeName, p.referenceNumber, p.receiptNumber, p.courseTitle, p.method],
          search
        )
      );
    }
    if (status !== 'ALL') {
      payments = payments.filter((p: any) => p.status === status);
    }
    if (method !== 'ALL') {
      payments = payments.filter((p: any) => {
        if (method === 'PAYMAYA' || method === 'MAYA') {
          return p.method === 'PAYMAYA' || p.method === 'MAYA';
        }
        return p.method === method;
      });
    }
    if (channel !== 'ALL') {
      payments = payments.filter((p: any) => (p.paymentChannel || 'ONLINE') === channel);
    }

    // Sort server-side
    const dir = sortOrder === 'asc' ? 1 : -1;
    payments.sort((a: any, b: any) => {
      if (sortBy === 'amount') return (Number(a.amount) - Number(b.amount)) * dir;
      if (sortBy === 'traineeName') return String(a.traineeName || '').localeCompare(String(b.traineeName || '')) * dir;
      if (sortBy === 'status') return String(a.status || '').localeCompare(String(b.status || '')) * dir;
      if (sortBy === 'method') return String(a.method || '').localeCompare(String(b.method || '')) * dir;
      return (new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()) * dir;
    });

    const total = payments.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;
    const paginated = payments.slice(start, start + pageSize);

    return NextResponse.json({
      success: true,
      data: paginated,
      pagination: {
        page: safePage,
        pageSize,
        total,
        totalPages,
      },
    });
  } catch (error) {
    console.error('Failed to load payments:', error);
    return NextResponse.json({ success: false, error: 'Failed to load payments' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const ctx = await requireAdmin(request, { permission: 'PAYMENT_VERIFY', requireFinancial: true });
  if (!isAdminContext(ctx)) return ctx;

  try {
    const body = await request.json();
    const { enrollmentId, traineeId, method, referenceNumber, paymentChannel = 'WALK_IN', notes } = body;
    const { ip, userAgent } = requestMeta(request);

    if (!traineeId) {
      return NextResponse.json({ success: false, error: 'Trainee is required' }, { status: 400 });
    }

    // Authoritative server-side price lookup if enrollment is supplied
    let authoritativeAmount = 0;
    if (enrollmentId) {
      const { data: enr } = await supabaseAdmin
        .from('enrollments')
        .select('courses(price), course_packages(package_price)')
        .eq('id', enrollmentId)
        .maybeSingle();
      const courseRel: any = unwrap(enr?.courses);
      const pkgRel: any = unwrap(enr?.course_packages);
      authoritativeAmount = Number(pkgRel?.package_price ?? courseRel?.price) || 0;
    }

    if (authoritativeAmount <= 0) {
      return NextResponse.json(
        { success: false, error: 'Valid enrollment with official course/package pricing is required.' },
        { status: 422 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from('payments')
      .insert({
        trainee_id: traineeId,
        enrollment_id: enrollmentId || null,
        amount: authoritativeAmount,
        payment_method: (method || 'CASH').toUpperCase(),
        payment_channel: String(paymentChannel || 'WALK_IN').toUpperCase() === 'ONLINE' ? 'ONLINE' : 'WALK_IN',
        collected_by: ctx.user.id,
        notes: notes ? String(notes).trim() : null,
        reference_number: referenceNumber || `PAY-${Date.now()}`,
        status: 'PENDING',
      })
      .select(PAYMENT_SELECT)
      .single();

    if (error) throw error;

    await writeAdminAudit({
      actorId: ctx.user.id,
      action: 'PAYMENT_CREATED',
      entityType: 'PAYMENT',
      entityId: data.id,
      details: { amount: data.amount, method, paymentChannel },
      ip,
      userAgent,
    });

    return NextResponse.json({ success: true, payment: formatPayment(data) });
  } catch (error) {
    console.error('Failed to create payment:', error);
    return NextResponse.json({ success: false, error: 'Failed to create payment' }, { status: 500 });
  }
}
