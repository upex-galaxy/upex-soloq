'use client';

import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FileText, Loader2, CheckCircle2 } from 'lucide-react';

import { useAuth } from '@/contexts/auth-context';
import { getSafeLoginRedirect } from '@/platform/utils/safe-redirect';
import { QaEntry } from '@/components/auth/qa-entry';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';

interface LoginFormProps {
  qaPracticeEnabled: boolean;
}

function LoginFormInner({ qaPracticeEnabled }: LoginFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const { signIn } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const resetSuccess = searchParams.get('reset');
    if (resetSuccess === 'success') {
      setSuccessMessage(
        'Tu contraseña ha sido actualizada correctamente. Inicia sesión con tu nueva contraseña.'
      );
      const url = new URL(window.location.href);
      url.searchParams.delete('reset');
      window.history.replaceState({}, '', `${url.pathname}${url.search}`);
    }
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const { error } = await signIn(email, password);

      if (error) {
        if (error.message.includes('Invalid login credentials')) {
          setError('Credenciales incorrectas. Verifica tu email y contraseña.');
        } else if (error.message.includes('Email not confirmed')) {
          setError('Por favor confirma tu email antes de iniciar sesión.');
        } else {
          setError(error.message);
        }
        return;
      }

      const destination = getSafeLoginRedirect(searchParams.get('redirect'));
      router.push(destination);
    } catch {
      setError('Ocurrió un error inesperado. Intenta de nuevo.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="w-full shadow-lg">
      <CardHeader className="space-y-1 text-center">
        <div className="mb-4 flex justify-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <FileText className="h-6 w-6" />
          </div>
        </div>
        <CardTitle className="text-2xl font-bold">Bienvenido a SoloQ</CardTitle>
        <CardDescription>Ingresa tu email y contraseña para acceder</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {qaPracticeEnabled && (
          <div className="rounded-lg border border-primary/20 bg-primary/5 p-3.5 space-y-2.5">
            <p className="text-xs text-muted-foreground leading-relaxed">
              ¿Estudias o haces pruebas en staging? Entra con un usuario temporal aislado y datos
              ficticios sin escribir contraseñas.
            </p>
            <QaEntry />
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {successMessage && (
            <Alert
              className="border-green-200 bg-green-50 text-green-800 dark:border-green-900 dark:bg-green-950/50 dark:text-green-200"
              data-testid="reset-success-message"
            >
              <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" />
              <AlertDescription>{successMessage}</AlertDescription>
            </Alert>
          )}

          {error && (
            <Alert variant="destructive" data-testid="login-error">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              placeholder="tu@email.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              disabled={isLoading}
              autoComplete="email"
              className="h-11 text-base"
              data-testid="login-email-input"
            />
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="password">Contraseña</Label>
              <Link href="/forgot-password" className="text-sm text-primary hover:underline">
                ¿Olvidaste tu contraseña?
              </Link>
            </div>
            <Input
              id="password"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              disabled={isLoading}
              autoComplete="current-password"
              className="h-11 text-base"
              data-testid="login-password-input"
            />
          </div>

          <Button
            type="submit"
            className="h-11 w-full whitespace-nowrap text-base font-medium"
            disabled={isLoading}
            data-testid="login-submit-button"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Iniciando sesión...
              </>
            ) : (
              'Iniciar Sesión'
            )}
          </Button>
        </form>
      </CardContent>
      <CardFooter className="flex flex-col items-center gap-2 text-center">
        <p className="text-sm text-muted-foreground">
          ¿No tienes cuenta?{' '}
          <Link href="/signup" className="font-medium text-primary hover:underline">
            Regístrate gratis
          </Link>
        </p>
        <p className="text-xs text-muted-foreground">
          ¿Buscas entorno de pruebas?{' '}
          <Link href="/qa" className="font-medium text-primary hover:underline">
            Abrir Guía QA
          </Link>
        </p>
      </CardFooter>
    </Card>
  );
}

function LoginFormFallback() {
  return (
    <Card className="w-full shadow-lg">
      <CardContent className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </CardContent>
    </Card>
  );
}

export function LoginForm({ qaPracticeEnabled }: LoginFormProps) {
  return (
    <Suspense fallback={<LoginFormFallback />}>
      <LoginFormInner qaPracticeEnabled={qaPracticeEnabled} />
    </Suspense>
  );
}
