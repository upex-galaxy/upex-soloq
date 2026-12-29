'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, BellRing, Crown, Loader2, Lock } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useUpgradePrompt } from '@/components/subscription/upgrade-prompt';
import { useReminderSettings } from '@/hooks/reminders';
import { usePlanState } from '@/hooks/subscription';
import {
  LOCKED_BANNER,
  PAYMENT_PENDING_LINK_LABEL,
  PAYMENT_PENDING_MESSAGE,
  PLAN_UNKNOWN_MESSAGE,
  PRO_TOOLTIP,
  SUBSCRIPTION_LINK,
  getDisplayedReminderValues,
} from '@/lib/pro-gate';

const FREQUENCY_OPTIONS = [1, 2, 3, 5, 7, 10, 14, 21, 30];
const MAX_REMINDER_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

function withValue(options: number[], value: number): number[] {
  return options.includes(value) ? options : [...options, value].sort((a, b) => a - b);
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
  const { data: stored } = useReminderSettings(state === 'pro');
  const [paymentNoticeOpen, setPaymentNoticeOpen] = useState(false);

  const shown = getDisplayedReminderValues(state, stored);
  const [draft, setDraft] = useState(shown);

  useEffect(() => {
    setDraft(shown);
  }, [state, shown.enabled, shown.frequencyDays, shown.maxReminders]);

  useEffect(() => {
    if (state !== 'payment_pending') setPaymentNoticeOpen(false);
  }, [state]);

  const locked = gate.locked;
  const values = locked ? shown : draft;

  function onLockedInteraction() {
    if (gate.selectAction === 'upgrade_prompt') openUpgradePrompt();
    if (gate.selectAction === 'payment_pending') setPaymentNoticeOpen(true);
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
                  setDraft(current => ({ ...current, enabled: checked }));
                }}
              />
            </LockedHint>
          </div>

          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="reminders_frequency" className="flex items-center gap-2">
              {locked && <Lock className="h-4 w-4 text-muted-foreground" data-testid="reminders_lock_frequency" />}
              Frecuencia (días)
            </Label>
            <LockedHint show={gate.showTooltip}>
              <Select
                value={String(values.frequencyDays)}
                open={locked ? false : undefined}
                onOpenChange={next => {
                  if (locked && next) onLockedInteraction();
                }}
                onValueChange={next => setDraft(current => ({ ...current, frequencyDays: Number(next) }))}
              >
                <SelectTrigger
                  id="reminders_frequency"
                  className="w-32"
                  aria-disabled={locked}
                  data-testid="reminders_frequency"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {withValue(FREQUENCY_OPTIONS, values.frequencyDays).map(option => (
                    <SelectItem key={option} value={String(option)}>
                      {option} {option === 1 ? 'día' : 'días'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </LockedHint>
          </div>

          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="reminders_max" className="flex items-center gap-2">
              {locked && <Lock className="h-4 w-4 text-muted-foreground" data-testid="reminders_lock_max" />}
              Máximo de recordatorios
            </Label>
            <LockedHint show={gate.showTooltip}>
              <Select
                value={String(values.maxReminders)}
                open={locked ? false : undefined}
                onOpenChange={next => {
                  if (locked && next) onLockedInteraction();
                }}
                onValueChange={next => setDraft(current => ({ ...current, maxReminders: Number(next) }))}
              >
                <SelectTrigger
                  id="reminders_max"
                  className="w-32"
                  aria-disabled={locked}
                  data-testid="reminders_max"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {withValue(MAX_REMINDER_OPTIONS, values.maxReminders).map(option => (
                    <SelectItem key={option} value={String(option)}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </LockedHint>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
