'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { AuthLoginForm } from '@/components/AuthLoginForm';

function LoginSwitch() {
  const params = useSearchParams();
  const mode = params.get('mode') === 'admin' ? 'admin' : 'fan';
  return <AuthLoginForm mode={mode} />;
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="kb-light-bg min-h-screen" />}>
      <LoginSwitch />
    </Suspense>
  );
}
