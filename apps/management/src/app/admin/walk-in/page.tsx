import React, { Suspense } from 'react';
import WalkInKioskClient from './WalkInKioskClient';

export const metadata = {
  title: 'Walk-In Enrollment & Payment Kiosk | NEWSIM Admin',
  description: 'Self-service style walk-in enrollment and integrated Cash, GCash, and PayMaya payment processing.',
};

export default function WalkInKioskPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 rounded-card bg-[var(--color-surface)] border border-[var(--color-border)] text-xs text-[var(--color-text-muted)]">
          Loading Walk-In Payment Kiosk...
        </div>
      }
    >
      <WalkInKioskClient />
    </Suspense>
  );
}
