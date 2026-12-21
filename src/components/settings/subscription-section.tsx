'use client';

import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BellRing, CheckCircle2, Crown, Loader2 } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useSubscription } from '@/hooks/subscription';
import { PRO_PRICE_INTERVAL_LABEL, PRO_PRICE_LABEL, hasProAccess } from '@/lib/subscription';

const ACTIVATION_TIMEOUT_MS = 30_000;
const SUPPORT_EMAIL = 'hola@soloq.app';

interface SubscriptionSectionProps {
  upgradeStatus: string | null;
}

export function SubscriptionSection({ upgradeStatus }: SubscriptionSectionProps) {
  const queryClient = useQueryClient();
  const returnedFromCheckout = upgradeStatus === 'success';
  const [timedOut, setTimedOut] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  const { data: subscription, isLoading } = useSubscription({
    poll: returnedFromCheckout && !timedOut,
  });
  const isPro = hasProAccess(subscription);
  const confirming = returnedFromCheckout && !isPro && !isLoading;

  useEffect(() => {
    if (!returnedFromCheckout || isPro) return;
    const timer = setTimeout(() => setTimedOut(true), ACTIVATION_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [returnedFromCheckout, isPro]);

  async function startCheckout() {
    setRedirecting(true);
    try {
      const response = await fetch('/api/billing/checkout', { method: 'POST' });
      const body = (await response.json()) as { url?: string; error?: string };

      if (response.status === 409) {
        toast.info(body.error ?? 'Ya tienes el plan Pro');
        await queryClient.invalidateQueries({ queryKey: ['subscription'] });
        setRedirecting(false);
        return;
      }

      if (!response.ok || !body.url) {
        toast.error(body.error ?? 'No pudimos iniciar el pago. Intenta de nuevo.');
        setRedirecting(false);
        return;
      }

      window.location.assign(body.url);
    } catch {
      toast.error('No pudimos iniciar el pago. Intenta de nuevo.');
      setRedirecting(false);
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
                {isPro ? 'Plan Pro' : 'Plan Gratis'}
              </span>
            </CardTitle>
            <Badge variant={isPro ? 'default' : 'secondary'} data-testid="subscription_plan_badge">
              {isPro ? 'Activo' : 'Gratis'}
            </Badge>
          </div>
          <CardDescription>
            {isPro
              ? 'Tienes acceso a los recordatorios automáticos de pago.'
              : 'Mejora a Pro para activar los recordatorios automáticos de pago.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-start gap-3" data-testid="subscription_reminders_feature">
            <BellRing className="mt-0.5 h-4 w-4 text-muted-foreground" />
            <div>
              <p className="text-sm font-medium">Recordatorios automáticos de pago</p>
              <p className="text-sm text-muted-foreground" data-testid="subscription_reminders_state">
                {isPro ? 'Disponibles en tu cuenta' : 'Bloqueados en el plan Gratis'}
              </p>
            </div>
          </div>

          {isPro ? (
            <p className="text-sm font-medium" data-testid="subscription_already_pro">
              Ya estás en Pro
            </p>
          ) : (
            <div className="space-y-3">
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
