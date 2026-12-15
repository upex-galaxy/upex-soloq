'use client';

import { useState } from 'react';
import { Loader2, FlaskConical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';

interface QaEntryProps {
  preset?: 'populated' | 'empty';
  label?: string;
  className?: string;
}

export function QaEntry({
  preset = 'populated',
  label = 'Entrar a practicar',
  className,
}: QaEntryProps) {
  const [isPending, setIsPending] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);

  const handlePracticeLogin = async () => {
    if (isPending) return;
    setIsPending(true);
    setIsError(false);
    setStatusMessage('Preparando tu entorno aislado de práctica...');

    try {
      const response = await fetch('/api/qa/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preset }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        redirectTo?: string;
        error?: string;
      };

      if (!response.ok) {
        setIsError(true);
        setStatusMessage(
          data.error || 'No se pudo iniciar la sesión de práctica. Intenta de nuevo.'
        );
        setIsPending(false);
        return;
      }

      const target =
        typeof data.redirectTo === 'string' && data.redirectTo.startsWith('/')
          ? data.redirectTo
          : '/dashboard';

      window.location.assign(target);
    } catch {
      setIsError(true);
      setStatusMessage('Error de conexión al preparar la sesión de práctica.');
      setIsPending(false);
    }
  };

  return (
    <div className={className}>
      <Button
        type="button"
        variant="secondary"
        onClick={handlePracticeLogin}
        disabled={isPending}
        data-testid="qa-practice-login"
        className="w-full min-h-11 h-11 px-4 text-sm font-semibold whitespace-nowrap border border-primary/25 bg-primary/10 text-primary hover:bg-primary/15"
      >
        {isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Preparando sesión...
          </>
        ) : (
          <>
            <FlaskConical className="h-4 w-4" />
            {label}
          </>
        )}
      </Button>

      {statusMessage && (
        <Alert
          variant={isError ? 'destructive' : 'default'}
          className="mt-3"
          data-testid="qa-session-status"
        >
          <AlertDescription className="text-xs">{statusMessage}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
