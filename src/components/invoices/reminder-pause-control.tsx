'use client';

import { useState } from 'react';
import { BellOff, BellRing, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { TextareaWithCounter } from '@/components/ui/textarea-with-counter';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  useInvoiceReminderPauses,
  usePauseInvoiceReminders,
  useResumeInvoiceReminders,
  useReminderSettings,
} from '@/hooks/reminders';
import { usePlanState } from '@/hooks/subscription';
import { SAVE_FAILED_MESSAGE } from '@/lib/reminder-settings';
import {
  PAUSE_ACTION_LABEL,
  PAUSE_NOTE_MAX_LENGTH,
  PAUSED_INDICATOR_LABEL,
  PAUSED_MESSAGE,
  RESUMED_MESSAGE,
  RESUME_ACTION_LABEL,
  normalizePauseNote,
  resolvePauseView,
  shouldRenderPauseControl,
} from '@/lib/invoice-reminder-pause';

interface ReminderPauseControlProps {
  invoiceId: string;
  invoiceNumber: string;
  status: string | null;
}

export function ReminderPauseControl({ invoiceId, invoiceNumber, status }: ReminderPauseControlProps) {
  const { state } = usePlanState();
  const settings = useReminderSettings(state === 'pro');
  const pauses = useInvoiceReminderPauses();
  const pause = usePauseInvoiceReminders();
  const resume = useResumeInvoiceReminders();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const paused = pauses.data?.has(invoiceId) ?? false;
  const savedNote = pauses.data?.get(invoiceId) ?? null;
  const view = resolvePauseView({
    hasPro: state === 'pro',
    remindersOn: settings.data?.enabled === true,
    status,
    paused,
  });

  if (!shouldRenderPauseControl(view, open)) return null;

  const busy = pause.isPending || resume.isPending;

  const openPause = () => {
    setNote('');
    setError(null);
    setOpen(true);
  };

  const confirmPause = async () => {
    const checked = normalizePauseNote(note);
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    setError(null);
    const outcome = await pause.mutateAsync({ invoiceId, note });
    if (outcome.ok) {
      setOpen(false);
      toast.success(PAUSED_MESSAGE);
      return;
    }
    setError(outcome.response.error ?? SAVE_FAILED_MESSAGE);
  };

  const confirmResume = async () => {
    const outcome = await resume.mutateAsync({ invoiceId });
    if (outcome.ok) {
      toast.success(RESUMED_MESSAGE);
      return;
    }
    toast.error(outcome.response.error ?? SAVE_FAILED_MESSAGE);
  };

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center" data-testid="reminder-pause-control">
      {view.indicator && (
        <div className="flex min-w-0 max-w-full flex-col gap-1" data-testid="reminder-pause-indicator">
          <Badge variant="secondary" className="gap-1">
            <BellOff aria-hidden="true" />
            {PAUSED_INDICATOR_LABEL}
          </Badge>
          {savedNote && (
            <p className="text-sm text-muted-foreground whitespace-pre-wrap wrap-anywhere" data-testid="reminder-pause-note">
              {savedNote}
            </p>
          )}
        </div>
      )}

      {view.action === 'pause' && (
        <Button variant="outline" onClick={openPause} disabled={busy} data-testid="pause-reminders-button">
          <BellOff className="mr-2 h-4 w-4" />
          {PAUSE_ACTION_LABEL}
        </Button>
      )}

      {view.action === 'resume' && (
        <Button
          variant="outline"
          onClick={() => void confirmResume()}
          disabled={busy}
          data-testid="resume-reminders-button"
        >
          {resume.isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <BellRing className="mr-2 h-4 w-4" />
          )}
          {RESUME_ACTION_LABEL}
        </Button>
      )}

      <AlertDialog open={open} onOpenChange={next => !pause.isPending && setOpen(next)}>
        <AlertDialogContent data-testid="pause-reminders-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>{PAUSE_ACTION_LABEL}</AlertDialogTitle>
            <AlertDialogDescription>
              No se enviarán recordatorios automáticos de la factura {invoiceNumber} hasta que los
              reanudes. Tu cliente no verá la nota.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="min-w-0 space-y-2">
            <Label htmlFor="pause-note">Nota privada (opcional)</Label>
            <TextareaWithCounter
              id="pause-note"
              maxLength={PAUSE_NOTE_MAX_LENGTH}
              allowOverflow
              value={note}
              className="field-sizing-fixed min-h-24 resize-y wrap-anywhere"
              onChange={event => {
                setNote(event.target.value);
                setError(null);
              }}
              placeholder="Por ejemplo: cliente de vacaciones hasta el 15/3"
              data-testid="pause-note-input"
            />
            {error && (
              <p role="alert" className="text-sm text-destructive wrap-anywhere" data-testid="pause-error">
                {error}
              </p>
            )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pause.isPending}>Cancelar</AlertDialogCancel>
            <Button onClick={() => void confirmPause()} disabled={pause.isPending} data-testid="confirm-pause-button">
              {pause.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {PAUSE_ACTION_LABEL}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
