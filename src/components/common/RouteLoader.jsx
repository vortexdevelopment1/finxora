import { Suspense } from 'react';

export function RouteLoader() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-xs text-muted">
      Loading module...
    </div>
  );
}

export function withSuspense(node) {
  return <Suspense fallback={<RouteLoader />}>{node}</Suspense>;
}
