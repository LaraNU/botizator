export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.SENTRY_DSN) {
    const { initializeErrorMonitoring } = await import('@/shared/lib/observability/server');
    initializeErrorMonitoring();
  }
}
