'use client';

import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

const CHECKOUT_ERROR_MESSAGE = 'No pudimos iniciar el pago. Intenta de nuevo.';

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function useStartCheckout() {
  const queryClient = useQueryClient();
  const [redirecting, setRedirecting] = useState(false);
  const inFlight = useRef(false);

  async function startCheckout() {
    if (inFlight.current) return;
    inFlight.current = true;
    setRedirecting(true);
    const release = () => {
      inFlight.current = false;
      setRedirecting(false);
    };

    try {
      const response = await fetch('/api/billing/checkout', { method: 'POST' });
      const body = (await response.json()) as { url?: string; error?: string; endsAt?: string };

      if (response.status === 409) {
        toast.info(
          body.endsAt
            ? `Ya tienes Pro hasta el ${formatDate(body.endsAt)}. Reactívalo desde la página de tu suscripción.`
            : (body.error ?? 'Ya tienes el plan Pro')
        );
        await queryClient.invalidateQueries({ queryKey: ['subscription'] });
        release();
        return;
      }

      if (!response.ok || !body.url) {
        toast.error(body.error ?? CHECKOUT_ERROR_MESSAGE);
        release();
        return;
      }

      window.location.assign(body.url);
    } catch {
      toast.error(CHECKOUT_ERROR_MESSAGE);
      release();
    }
  }

  return { startCheckout, redirecting };
}
