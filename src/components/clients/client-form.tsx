'use client';

import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, TriangleAlert } from 'lucide-react';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { useCheckEmail, type EmailCheckResult } from '@/hooks/clients/use-check-email';
import { clientFormSchema, type ClientFormData } from '@/lib/validations/client';

type EmailWarning = Exclude<EmailCheckResult['status'], 'ok'>;

const WARNING_COPY: Record<'disposable' | 'no_mx', string> = {
  disposable: 'Este parece ser un correo temporal.',
  no_mx: 'Este dominio de email podría no recibir correos.',
};

function normalizeEmail(email: string | undefined): string {
  return (email ?? '').trim().toLowerCase();
}

interface ClientFormProps {
  /** Default values for form fields (for edit mode) */
  defaultValues?: Partial<ClientFormData>;
  /** Callback when form is submitted with valid data */
  onSubmit: (data: ClientFormData) => void;
  /** Callback when cancel button is clicked */
  onCancel: () => void;
  /** Show loading state on submit button */
  isLoading?: boolean;
}

/**
 * Reusable form component for creating/editing clients
 *
 * Features:
 * - React Hook Form with Zod validation
 * - Responsive grid layout (2 cols desktop, 1 col mobile)
 * - Loading state with spinner
 * - Accessible form with proper labels and error messages
 */
export function ClientForm({
  defaultValues,
  onSubmit,
  onCancel,
  isLoading = false,
}: ClientFormProps) {
  const checkEmail = useCheckEmail();
  const [isChecking, setIsChecking] = useState(false);
  const [warning, setWarning] = useState<{ status: EmailWarning; suggestion?: string } | null>(
    null
  );
  const trustedEmail = useRef(normalizeEmail(defaultValues?.email));

  const form = useForm<ClientFormData>({
    resolver: zodResolver(clientFormSchema),
    defaultValues: {
      name: '',
      email: '',
      company: '',
      phone: '',
      address: '',
      notes: '',
      tax_id: '',
      ...defaultValues,
    },
  });

  const runCheck = async (email: string): Promise<boolean> => {
    if (normalizeEmail(email) === trustedEmail.current) return true;
    setIsChecking(true);
    const result = await checkEmail(email);
    setIsChecking(false);
    if (result.status === 'ok') {
      trustedEmail.current = normalizeEmail(email);
      setWarning(null);
      return true;
    }
    setWarning({ status: result.status, suggestion: result.suggestion });
    return false;
  };

  const handleValidSubmit = async (data: ClientFormData) => {
    if (await runCheck(data.email)) onSubmit(data);
  };

  const confirmWarning = () => {
    trustedEmail.current = normalizeEmail(form.getValues('email'));
    setWarning(null);
  };

  const acceptSuggestion = async () => {
    if (!warning?.suggestion) return;
    form.setValue('email', warning.suggestion, { shouldValidate: true });
    setWarning(null);
    await runCheck(warning.suggestion);
  };

  return (
    <Card data-testid="clientForm">
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleValidSubmit)} className="space-y-6">
            {/* Required fields - 2 columns on desktop */}
            <div className="grid gap-4 md:grid-cols-2">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nombre</FormLabel>
                    <FormControl>
                      <Input
                        data-testid="client-name-input"
                        placeholder="Nombre del cliente"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input
                        data-testid="client-email-input"
                        type="email"
                        placeholder="email@ejemplo.com"
                        {...field}
                        onChange={event => {
                          setWarning(null);
                          field.onChange(event);
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                    {warning && (
                      <Alert data-testid="client-email-warning">
                        <TriangleAlert />
                        <AlertDescription>
                          {warning.status === 'typo' ? (
                            <>
                              <p data-testid="client-email-suggestion-text">
                                ¿Quisiste decir {warning.suggestion}?
                              </p>
                              <div className="flex gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={acceptSuggestion}
                                  data-testid="client-email-accept-suggestion"
                                >
                                  Usar sugerencia
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={confirmWarning}
                                  data-testid="client-email-keep-original"
                                >
                                  Mantener original
                                </Button>
                              </div>
                            </>
                          ) : (
                            <>
                              <p data-testid="client-email-warning-text">
                                {WARNING_COPY[warning.status]}
                              </p>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={confirmWarning}
                                data-testid="client-email-confirm"
                              >
                                Continuar de todos modos
                              </Button>
                            </>
                          )}
                        </AlertDescription>
                      </Alert>
                    )}
                  </FormItem>
                )}
              />
            </div>

            {/* Optional fields - 2 columns on desktop */}
            <div className="grid gap-4 md:grid-cols-2">
              <FormField
                control={form.control}
                name="company"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Empresa</FormLabel>
                    <FormControl>
                      <Input
                        data-testid="client-company-input"
                        placeholder="Nombre de la empresa (opcional)"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Teléfono</FormLabel>
                    <FormControl>
                      <Input
                        data-testid="client-phone-input"
                        placeholder="+52 55 1234 5678"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Tax ID - full width */}
            <FormField
              control={form.control}
              name="tax_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>ID Fiscal (RFC/NIT/CUIT)</FormLabel>
                  <FormControl>
                    <Input
                      data-testid="client-taxid-input"
                      placeholder="Ej: XAXX010101000 (opcional)"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Address - full width */}
            <FormField
              control={form.control}
              name="address"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Dirección</FormLabel>
                  <FormControl>
                    <Textarea
                      data-testid="client-address-input"
                      placeholder="Dirección de facturación (opcional)"
                      className="min-h-[80px]"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Notes - full width */}
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Notas</FormLabel>
                  <FormControl>
                    <Textarea
                      data-testid="client-notes-input"
                      placeholder="Notas internas sobre el cliente (opcional)"
                      className="min-h-[80px]"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Action buttons */}
            <div className="flex justify-end gap-4">
              <Button
                type="button"
                variant="outline"
                onClick={onCancel}
                disabled={isLoading}
                data-testid="client-form-cancel"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={isLoading || isChecking}
                data-testid="client-form-submit"
              >
                {isChecking ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Verificando email...
                  </>
                ) : isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Guardando...
                  </>
                ) : (
                  'Guardar cliente'
                )}
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
