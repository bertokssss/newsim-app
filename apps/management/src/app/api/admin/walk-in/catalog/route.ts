import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin, resolveRealSrn } from '@newsim/database';
import {
  applyCenterFilter,
  formatProfileName,
  isAdminContext,
  matchesSearch,
  requireAdmin,
  unwrap,
} from '@/lib/admin-api';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const ctx = await requireAdmin(request, { permission: 'PAYMENT_VIEW', requireFinancial: true });
  if (!isAdminContext(ctx)) return ctx;

  try {
    const { searchParams } = new URL(request.url);
    const search = (searchParams.get('search') || '').trim().toLowerCase();

    let traineesQuery = supabaseAdmin
      .from('trainees')
      .select('*, profiles!inner(id, first_name, last_name, email, phone, status, avatar_url)')
      .order('created_at', { ascending: false })
      .limit(150);
    traineesQuery = applyCenterFilter(traineesQuery, ctx.centerId);

    let coursesQuery = supabaseAdmin
      .from('courses')
      .select('id, code, name, description, price, duration_days, capacity, status, training_center_id')
      .order('name', { ascending: true });
    coursesQuery = applyCenterFilter(coursesQuery, ctx.centerId);

    let batchesQuery = supabaseAdmin
      .from('batches')
      .select('id, batch_code, course_id, package_id, start_date, end_date, capacity, enrolled_count, status, training_center_id')
      .in('status', ['OPEN', 'QUEUED', 'IN_PROGRESS', 'FULL'])
      .order('start_date', { ascending: true });
    batchesQuery = applyCenterFilter(batchesQuery, ctx.centerId);

    const [
      { data: traineeRows, error: tErr },
      { data: courseRows, error: cErr },
      { data: batchRows, error: bErr },
      { data: packageRows },
      { data: activeEnrollments },
    ] = await Promise.all([
      traineesQuery,
      coursesQuery,
      batchesQuery,
      supabaseAdmin
        .from('course_packages')
        .select('id, package_code, name, description, package_price, status, course_package_items(course_id)')
        .order('name', { ascending: true }),
      supabaseAdmin
        .from('enrollments')
        .select('batch_id, status')
        .in('status', ['ENROLLED', 'ACTIVE', 'APPROVED', 'PENDING_REVIEW', 'PAYMENT_PENDING']),
    ]);

    if (tErr) throw tErr;
    if (cErr) throw cErr;
    if (bErr) throw bErr;

    // Real-time occupied slot counts per batch
    const occupiedByBatch = new Map<string, number>();
    for (const enr of activeEnrollments || []) {
      if (!enr.batch_id) continue;
      occupiedByBatch.set(enr.batch_id, (occupiedByBatch.get(enr.batch_id) || 0) + 1);
    }

    let trainees: any[] = (traineeRows || []).map((row: any) => {
      const profile = unwrap(row.profiles);
      const id = row.profile_id || profile?.id || row.id;
      return {
        id,
        firstName: profile?.first_name || '',
        lastName: profile?.last_name || '',
        fullName: formatProfileName(profile),
        email: profile?.email || '',
        phone: profile?.phone || '',
        avatarUrl: profile?.avatar_url || null,
        srn: resolveRealSrn(row) || row.srn || '',
        traineeNumber: row.trainee_number || '',
        rank: row.rank || row.position || 'Maritime Trainee',
        status: (profile?.status || row.enrollment_status || 'ACTIVE').toUpperCase(),
      };
    });

    if (search) {
      trainees = trainees.filter((t: any) =>
        matchesSearch([t.fullName, t.email, t.phone, t.srn, t.traineeNumber], search)
      );
    }

    const formattedBatches: any[] = (batchRows || []).map((b: any) => {
      const capacity = Math.min(Math.max(1, Number(b.capacity) || 24), 24);
      const liveEnrolled = Math.max(Number(b.enrolled_count) || 0, occupiedByBatch.get(b.id) || 0);
      const availableSlots = Math.max(0, capacity - liveEnrolled);
      const isFull = availableSlots === 0 || String(b.status || '').toUpperCase() === 'FULL';
      return {
        id: b.id,
        batchCode: b.batch_code,
        courseId: b.course_id,
        packageId: b.package_id || null,
        startDate: b.start_date,
        endDate: b.end_date,
        capacity,
        enrolledCount: liveEnrolled,
        availableSlots,
        isFull,
        status: isFull ? 'FULL' : String(b.status || 'OPEN').toUpperCase(),
      };
    });

    const courses = (courseRows || [])
      .filter((c: any) => !['ARCHIVED', 'INACTIVE', 'DELETED'].includes(String(c.status || '').toUpperCase()))
      .map((c: any) => {
        const courseBatches = formattedBatches.filter((b: any) => b.courseId === c.id && !b.packageId);
        return {
          id: c.id,
          itemType: 'COURSE' as const,
          code: c.code || 'STCW',
          title: c.name,
          description: c.description || '',
          price: Number(c.price) || 0,
          durationDays: Number(c.duration_days) || 1,
          capacity: Number(c.capacity) || 24,
          batches: courseBatches,
          totalAvailableSlots: courseBatches.reduce((sum: number, b: any) => sum + b.availableSlots, 0),
        };
      });

    const packages = (packageRows || [])
      .filter((p: any) => !['ARCHIVED', 'INACTIVE', 'DELETED'].includes(String(p.status || '').toUpperCase()))
      .map((p: any) => {
        const linkedCourseIds: string[] = Array.isArray(p.course_package_items)
          ? p.course_package_items.map((item: any) => item.course_id).filter(Boolean)
          : [];
        const pkgBatches = formattedBatches.filter(
          (b: any) => b.packageId === p.id || (linkedCourseIds.length > 0 && linkedCourseIds.includes(b.courseId))
        );
        return {
          id: p.id,
          itemType: 'PACKAGE' as const,
          code: p.package_code || 'PKG',
          title: p.name,
          description: p.description || '',
          price: Number(p.package_price) || 0,
          primaryCourseId: linkedCourseIds[0] || null,
          batches: pkgBatches,
          totalAvailableSlots: pkgBatches.reduce((sum: number, b: any) => sum + b.availableSlots, 0),
        };
      });

    const paymongoReady = Boolean(
      process.env.PAYMONGO_SECRET_KEY && process.env.PAYMONGO_SECRET_KEY.startsWith('sk_test_')
    );

    return NextResponse.json({
      success: true,
      data: {
        trainees: trainees.slice(0, 60),
        courses,
        packages,
        paymongoTestModeReady: paymongoReady,
      },
    });
  } catch (error) {
    console.error('Failed to load walk-in kiosk catalog:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to load walk-in enrollment catalog' },
      { status: 500 }
    );
  }
}
