import React, { Suspense } from 'react';
import { Metadata } from 'next';
import AdminLoginClient from '../AdminLoginClient';

export const metadata: Metadata = {
  title: 'Secure Super Admin Access | NEWSIM',
  description: 'Authorized Super Admin personnel login for NEWSIM system.',
};

export default function SuperAdminLoginPage() {
  return (
    <main className="min-h-screen bg-[#07111C]">
      <Suspense fallback={<div>Loading...</div>}>
        <AdminLoginClient />
      </Suspense>
    </main>
  );
}
