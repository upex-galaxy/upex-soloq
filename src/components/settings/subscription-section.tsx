'use client';

import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle, BellRing, CalendarClock, CheckCircle2, CreditCard, Crown, Loader2 } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useStartCheckout, useSubscription } from '@/hooks/subscription';
import { PLAN_UNKNOWN_MESSAGE } from '@/lib/pro-gate';
import { PRO_PRICE_INTERVAL_LABEL, PRO_PRICE_LABEL, getSubscriptionView } from '@/lib/subscription';

const ACTIVATION_TIMEOUT_MS = 30_000;
const SUPPORT_EMAIL = 'hola@soloq.app';

const STATUS_LABELS = {
  free: 'Gratis',
  active: 'Activo',
  ending: 'Se cancelará',
  past_due_grace: 'Pago fallido',
  past_due_expired: 'Pago pendiente',
} as const;

const COMPARISON_ROWS = [
  { feature: 'Facturas ilimitadas', free: true, pro: true },
  { feature: 'Recordatorios automáticos', free: false, pro: true },
] as const;

const PORTAL_ERROR_MESSAGE = 'No pudimos abrir el portal de facturación. Inténtalo de nuevo en un momento.';

function formatDate(value: string | null): string {
  if (!value) return '';
  return new Date(value).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });
}

interface SubscriptionSectionProps {
  upgradeStatus: string | null;
}

export function SubscriptionSection({ upgradeStatus }: SubscriptionSectionProps) {
  const queryClient = useQueryClient();
  const returnedFromCheckout = upgradeStatus === 'success';
  const returnedFromPortal = upgradeStatus === 'portal';
  const [timedOut, setTimedOut] = useState(false);
  const { startCheckout, redirecting } = useStartCheckout();
  const [openingPortal, setOpeningPortal] = useState(false);

  const { data: subscription, isLoading, isError, refetch, isFetching } = useSubscription({
    poll: (returnedFromCheckout || returnedFromPortal) && !timedOut,
  });
  const view = getSubscriptionView(subscription);
  const isPro = view.hasAccess;
  const planIsPro = view.kind !== 'free';
  const confirming = returnedFromCheckout && !isPro && !isLoading;
  const pastDue = view.kind === 'past_due_grace' || view.kind === 'past_due_expired';

  useEffect(() => {
    if (!returnedFromPortal && (!returnedFromCheckout || isPro)) return;
    const timer = setTimeout(() => {
      void queryClient.refetchQueries({ queryKey: ['subscription'] }).finally(() => setTimedOut(true));
    }, ACTIVATION_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [returnedFromCheckout, returnedFromPortal, isPro, queryClient]);

  async function openPortal() {
    setOpeningPortal(true);
    try {
      const response = await fetch('/api/billing/portal', { method: 'POST' });
      const body = (await response.json()) as { url?: string; error?: string };

      if (!response.ok || !body.url) {
        toast.error(body.error ?? PORTAL_ERROR_MESSAGE);
        setOpeningPortal(false);
        return;
      }

      window.location.assign(body.url);
    } catch {
      toast.error(PORTAL_ERROR_MESSAGE);
      setOpeningPortal(false);
    }
  }

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-72" />
        </CardHeader>
        <CardContent className="space-y-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-40" />
        </CardContent>
      </Card>
    );
  }

  if (isError && subscription === undefined) {
    return (
      <Alert variant="destructive" data-testid="subscription_plan_unknown">
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>{PLAN_UNKNOWN_MESSAGE}</AlertTitle>
        <AlertDescription>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void refetch()}
            disabled={isFetching}
            data-testid="subscription_plan_retry"
          >
            {isFetching && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Reintentar
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-6" data-testid="subscription_section">
      {upgradeStatus === 'canceled' && !isPro && (
        <Alert data-testid="subscription_canceled_alert">
          <AlertTitle>Pago cancelado</AlertTitle>
          <AlertDescription>No se realizó ningún cobro. Sigues en el plan Gratis.</AlertDescription>
        </Alert>
      )}

      {confirming && !timedOut && (
        <Alert data-testid="subscription_confirming_alert">
          <Loader2 className="h-4 w-4 animate-spin" />
          <AlertTitle>Confirmando tu pago</AlertTitle>
          <AlertDescription>
            Estamos activando tu plan Pro. Esto toma unos segundos, no cierres esta página.
          </AlertDescription>
        </Alert>
      )}

      {confirming && timedOut && (
        <Alert variant="destructive" data-testid="subscription_slow_activation_alert">
          <AlertTitle>Pago recibido, la activación está tardando más de lo esperado</AlertTitle>
          <AlertDescription>
            Si tu plan no se activa pronto, escríbenos a{' '}
            <a className="underline" href={`mailto:${SUPPORT_EMAIL}`}>
              {SUPPORT_EMAIL}
            </a>
            .
          </AlertDescription>
        </Alert>
      )}

      {pastDue && (
        <Alert variant="destructive" data-testid="subscription_past_due_alert">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>
            {view.kind === 'past_due_grace'
              ? 'Pago fallido: actualiza tu método de pago'
              : 'Pago pendiente: actualiza tu método de pago'}
          </AlertTitle>
          <AlertDescription className="space-y-3">
            <p>
              {view.kind === 'past_due_grace'
                ? `Mantienes el acceso a Pro hasta el ${formatDate(view.graceEndsAt)}. Actualiza tu método de pago para no perderlo.`
                : 'Tu periodo de gracia terminó y el acceso a Pro está suspendido hasta que se pague la factura pendiente.'}
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={openPortal}
              disabled={openingPortal}
              data-testid="subscription_update_payment_button"
            >
              {openingPortal && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Actualizar método de pago
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {view.kind === 'ending' && (
        <Alert data-testid="subscription_ending_alert">
          <CalendarClock className="h-4 w-4" />
          <AlertTitle>Tu suscripción terminará el {formatDate(view.endsAt)}</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>Conservas el acceso a Pro hasta esa fecha.</p>
            {view.canReactivate && (
              <Button
                size="sm"
                onClick={openPortal}
                disabled={openingPortal}
                data-testid="subscription_reactivate_button"
              >
                {openingPortal && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Reactivar suscripción
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}

      {returnedFromCheckout && isPro && (
        <Alert data-testid="subscription_success_alert">
          <CheckCircle2 className="h-4 w-4" />
          <AlertTitle>Pago confirmado</AlertTitle>
          <AlertDescription>
            Tu plan Pro ya está activo. Recibirás el recibo de Stripe por correo.
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <Crown className="h-5 w-5" />
              <span data-testid="subscription_plan_name">
                {planIsPro ? 'Plan Pro' : 'Plan Gratis'}
              </span>
            </CardTitle>
            <Badge variant={isPro ? 'default' : 'secondary'} data-testid="subscription_plan_badge">
              {STATUS_LABELS[view.kind]}
            </Badge>
          </div>
          <CardDescription>
            {isPro
              ? 'Tienes acceso a los recordatorios automáticos de pago.'
              : planIsPro
                ? 'Los recordatorios automáticos están bloqueados hasta que se pague la factura pendiente.'
                : 'Mejora a Pro para activar los recordatorios automáticos de pago.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-start gap-3" data-testid="subscription_reminders_feature">
            <BellRing className="mt-0.5 h-4 w-4 text-muted-foreground" />
            <div>
              <p className="text-sm font-medium">Recordatorios automáticos de pago</p>
              <p className="text-sm text-muted-foreground" data-testid="subscription_reminders_state">
                {isPro
                  ? 'Disponibles en tu cuenta'
                  : planIsPro
                    ? 'Bloqueados: pago pendiente'
                    : 'Bloqueados en el plan Gratis'}
              </p>
            </div>
          </div>

          {planIsPro && (
            <dl className="grid gap-3 text-sm sm:grid-cols-2" data-testid="subscription_details">
              <div>
                <dt className="text-muted-foreground">Plan</dt>
                <dd className="font-medium" data-testid="subscription_detail_plan">
                  Pro
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Estado</dt>
                <dd className="font-medium" data-testid="subscription_detail_status">
                  {STATUS_LABELS[view.kind]}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">
                  {view.kind === 'ending' ? 'Termina el' : 'Próxima fecha de cobro'}
                </dt>
                <dd className="font-medium" data-testid="subscription_detail_date">
                  {formatDate(view.kind === 'ending' ? view.endsAt : view.nextBillingAt) || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Precio mensual</dt>
                <dd className="font-medium" data-testid="subscription_detail_price">
                  {PRO_PRICE_LABEL}
                </dd>
              </div>
            </dl>
          )}

          {view.canManageBilling && (
            <Button
              variant="outline"
              onClick={openPortal}
              disabled={openingPortal}
              data-testid="subscription_manage_button"
            >
              {openingPortal ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <CreditCard className="mr-2 h-4 w-4" />
              )}
              Administrar facturación
            </Button>
          )}

          {isPro && (
            <p className="text-sm font-medium" data-testid="subscription_already_pro">
              Ya estás en Pro
            </p>
          )}

          {view.canUpgrade && (
            <div className="space-y-3">
              <table className="w-full text-sm" data-testid="subscription_comparison">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 font-medium">Función</th>
                    <th className="py-2 font-medium">Gratis</th>
                    <th className="py-2 font-medium">Pro</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON_ROWS.map(row => (
                    <tr key={row.feature} className="border-b">
                      <td className="py-2">{row.feature}</td>
                      <td className="py-2">{row.free ? 'Sí' : 'No'}</td>
                      <td className="py-2">{row.pro ? 'Sí' : 'No'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-2xl font-bold" data-testid="subscription_price">
                {PRO_PRICE_LABEL}{' '}
                <span className="text-base font-normal text-muted-foreground">
                  {PRO_PRICE_INTERVAL_LABEL}
                </span>
              </p>
              <Button
                onClick={startCheckout}
                disabled={redirecting || confirming}
                data-testid="subscription_upgrade_button"
              >
                {redirecting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Mejorar a Pro
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
