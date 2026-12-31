'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, BellRing, Crown, Loader2, Lock } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useUpgradePrompt } from '@/components/subscription/upgrade-prompt';
import { toast } from 'sonner';
import { useReminderSettings, useSaveReminderSettings } from '@/hooks/reminders';
import { usePlanState } from '@/hooks/subscription';
import {
  LOCKED_BANNER,
  PAYMENT_PENDING_LINK_LABEL,
  PAYMENT_PENDING_MESSAGE,
  PLAN_UNKNOWN_MESSAGE,
  PRO_TOOLTIP,
  SUBSCRIPTION_LINK,
  getDisplayedReminderValues,
  isLockedSelectKey,
} from '@/lib/pro-gate';
import {
  LOAD_FAILED_MESSAGE,
  OVERDUE_NOTE,
  PRO_REQUIRED_MESSAGE,
  SAVED_MESSAGE,
  SAVE_FAILED_MESSAGE,
  planReminderSave,
  type ReminderFieldErrors,
  type ReminderSaveFailureCode,
} from '@/lib/reminder-settings';

interface Draft {
  enabled: boolean;
  frequency: string;
  maxReminders: string;
}

interface SaveFailure {
  code: ReminderSaveFailureCode;
  message: string;
}

function toDraft(values: { enabled: boolean; frequencyDays: number; maxReminders: number }): Draft {
  return {
    enabled: values.enabled,
    frequency: String(values.frequencyDays),
    maxReminders: String(values.maxReminders),
  };
}

function LockedHint({ show, children }: { show: boolean; children: React.ReactElement }) {
  if (!show) return children;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex" data-testid="reminders_locked_hint">
          {children}
        </span>
      </TooltipTrigger>
      <TooltipContent>{PRO_TOOLTIP}</TooltipContent>
    </Tooltip>
  );
}

export function ReminderSettingsSection() {
  const { state, gate, retry, isRetrying } = usePlanState();
  const { openUpgradePrompt } = useUpgradePrompt();
  const {
    data: stored,
    isLoading: isLoadingSettings,
    isError: loadFailed,
    refetch: refetchSettings,
    isFetching: isFetchingSettings,
  } = useReminderSettings(state === 'pro');
  const save = useSaveReminderSettings();
  const [paymentNoticeOpen, setPaymentNoticeOpen] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<ReminderFieldErrors>({});
  const [failure, setFailure] = useState<SaveFailure | null>(null);

  const shown = getDisplayedReminderValues(state, stored);
  const [draft, setDraft] = useState<Draft>(toDraft(shown));

  useEffect(() => {
    setDraft(toDraft(shown));
    setFieldErrors({});
  }, [state, shown.enabled, shown.frequencyDays, shown.maxReminders]);

  useEffect(() => {
    if (state !== 'payment_pending') setPaymentNoticeOpen(false);
  }, [state]);

  const locked = gate.locked;
  const values = locked ? toDraft(shown) : draft;
  const showForm = !(state === 'pro' && (isLoadingSettings || loadFailed));

  function onLockedInteraction() {
    if (gate.selectAction === 'upgrade_prompt') openUpgradePrompt();
    if (gate.selectAction === 'payment_pending') setPaymentNoticeOpen(true);
  }

  function onLockedKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (!locked || !isLockedSelectKey(event.nativeEvent)) return;
    event.preventDefault();
    onLockedInteraction();
  }

  function updateDraft(patch: Partial<Draft>) {
    setDraft(current => ({ ...current, ...patch }));
  }

  async function onSave() {
    if (locked || save.isPending) return;
    setFailure(null);

    const plan = planReminderSave({
      enabled: draft.enabled,
      frequency: draft.frequency,
      maxReminders: draft.maxReminders,
      previousEnabled: stored?.enabled ?? false,
    });

    if (plan.kind === 'invalid') {
      setFieldErrors(plan.errors);
      return;
    }
    setFieldErrors({});

    const outcome = await save.mutateAsync({
      enabled: draft.enabled,
      frequency_days: draft.frequency,
      max_reminders: draft.maxReminders,
    });

    if (outcome.ok) {
      toast.success(SAVED_MESSAGE);
      return;
    }

    const { code, error, errors } = outcome.response;
    if (code === 'invalid' && errors) {
      setFieldErrors(errors);
      return;
    }
    setFailure({ code: code ?? 'save_failed', message: error ?? SAVE_FAILED_MESSAGE });
  }

  return (
    <div className="space-y-6" data-testid="reminders_section">
      {gate.showLockedBanner && (
        <Alert data-testid="reminders_locked_banner">
          <Crown className="h-4 w-4" />
          <AlertTitle>{LOCKED_BANNER}</AlertTitle>
        </Alert>
      )}

      {gate.showPlanUnknown && (
        <Alert variant="destructive" data-testid="reminders_plan_unknown">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>{PLAN_UNKNOWN_MESSAGE}</AlertTitle>
          <AlertDescription>
            <Button
              size="sm"
              variant="outline"
              onClick={retry}
              disabled={isRetrying}
              data-testid="reminders_plan_retry"
            >
              {isRetrying && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Reintentar
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {paymentNoticeOpen && state === 'payment_pending' && (
        <Alert variant="destructive" data-testid="reminders_payment_pending">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            {PAYMENT_PENDING_MESSAGE}{' '}
            <Link href={SUBSCRIPTION_LINK} className="underline" data-testid="reminders_payment_link">
              {PAYMENT_PENDING_LINK_LABEL}
            </Link>
            .
          </AlertDescription>
        </Alert>
      )}

      {failure && (
        <Alert variant="destructive" data-testid="reminders_save_error">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            {failure.code === 'payment_pending' ? (
              <>
                {PAYMENT_PENDING_MESSAGE}{' '}
                <Link href={SUBSCRIPTION_LINK} className="underline" data-testid="reminders_save_payment_link">
                  {PAYMENT_PENDING_LINK_LABEL}
                </Link>
                .
              </>
            ) : failure.code === 'pro_required' ? (
              PRO_REQUIRED_MESSAGE
            ) : (
              failure.message
            )}
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BellRing className="h-5 w-5" />
            Recordatorios automáticos
          </CardTitle>
          <CardDescription>
            Sigue las facturas vencidas por correo sin trabajo manual.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {state === 'pro' && loadFailed && (
            <Alert variant="destructive" data-testid="reminders_load_error">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>{LOAD_FAILED_MESSAGE}</AlertTitle>
              <AlertDescription>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void refetchSettings()}
                  disabled={isFetchingSettings}
                  data-testid="reminders_load_retry"
                >
                  {isFetchingSettings && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Reintentar
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {state === 'pro' && isLoadingSettings && (
            <div className="space-y-4" data-testid="reminders_loading">
              <Skeleton className="h-6 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          )}

          {showForm && (
            <>
              <p className="text-sm text-muted-foreground" data-testid="reminders_overdue_note">
                {OVERDUE_NOTE}
              </p>

              <div className="flex items-center justify-between gap-4">
                <Label htmlFor="reminders_enabled" className="flex items-center gap-2">
                  {locked && <Lock className="h-4 w-4 text-muted-foreground" data-testid="reminders_lock_enabled" />}
                  Activar recordatorios
                </Label>
                <LockedHint show={gate.showTooltip}>
                  <Switch
                    id="reminders_enabled"
                    checked={values.enabled}
                    aria-disabled={locked}
                    data-testid="reminders_enabled"
                    onCheckedChange={checked => {
                      if (locked) return onLockedInteraction();
                      updateDraft({ enabled: checked });
                    }}
                  />
                </LockedHint>
              </div>

              <div className="flex items-start justify-between gap-4">
                <Label htmlFor="reminders_frequency" className="flex items-center gap-2 pt-2">
                  {locked && <Lock className="h-4 w-4 text-muted-foreground" data-testid="reminders_lock_frequency" />}
                  Frecuencia (días)
                </Label>
                <div className="flex flex-col items-end gap-1">
                  <LockedHint show={gate.showTooltip}>
                    <Input
                      id="reminders_frequency"
                      type="text"
                      inputMode="numeric"
                      className="w-32"
                      value={values.frequency}
                      readOnly={locked}
                      aria-disabled={locked}
                      aria-invalid={Boolean(fieldErrors.frequency)}
                      aria-describedby={fieldErrors.frequency ? 'reminders_frequency_error' : undefined}
                      data-testid="reminders_frequency"
                      onClick={() => locked && onLockedInteraction()}
                      onKeyDown={onLockedKeyDown}
                      onChange={event => updateDraft({ frequency: event.target.value })}
                    />
                  </LockedHint>
                  {fieldErrors.frequency && (
                    <p
                      id="reminders_frequency_error"
                      role="alert"
                      className="text-sm text-destructive"
                      data-testid="reminders_frequency_error"
                    >
                      {fieldErrors.frequency}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-start justify-between gap-4">
                <Label htmlFor="reminders_max" className="flex items-center gap-2 pt-2">
                  {locked && <Lock className="h-4 w-4 text-muted-foreground" data-testid="reminders_lock_max" />}
                  Máximo de recordatorios
                </Label>
                <div className="flex flex-col items-end gap-1">
                  <LockedHint show={gate.showTooltip}>
                    <Input
                      id="reminders_max"
                      type="text"
                      inputMode="numeric"
                      className="w-32"
                      value={values.maxReminders}
                      readOnly={locked}
                      aria-disabled={locked}
                      aria-invalid={Boolean(fieldErrors.maxReminders)}
                      aria-describedby={fieldErrors.maxReminders ? 'reminders_max_error' : undefined}
                      data-testid="reminders_max"
                      onClick={() => locked && onLockedInteraction()}
                      onKeyDown={onLockedKeyDown}
                      onChange={event => updateDraft({ maxReminders: event.target.value })}
                    />
                  </LockedHint>
                  {fieldErrors.maxReminders && (
                    <p
                      id="reminders_max_error"
                      role="alert"
                      className="text-sm text-destructive"
                      data-testid="reminders_max_error"
                    >
                      {fieldErrors.maxReminders}
                    </p>
                  )}
                </div>
              </div>

              {!locked && (
                <div className="flex justify-end">
                  <Button onClick={() => void onSave()} disabled={save.isPending} data-testid="reminders_save">
                    {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Guardar cambios
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
