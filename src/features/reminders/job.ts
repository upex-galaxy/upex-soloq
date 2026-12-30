import { createReminderStore } from '@/adapters/reminders';
import type { InvoiceWithDetails } from '@/hooks/invoices/use-invoice';
import { sendReminderEmail } from '@/lib/services/email-service';
import { isAuthorizedRun, resolveRunScope, type ReminderEnv } from './access';
import { runInvoiceReminders, type ReminderRunDeps, type ReminderRunSummary } from './run';

const SEND_PAUSE_MS = 600;

export interface ReminderJobResult {
  status: number;
  body: { error: string } | ReminderRunSummary;
}

export interface ReminderJobInput {
  request: Request;
  renderPdf: (invoice: InvoiceWithDetails) => Promise<Buffer>;
}

export interface ReminderJobDeps {
  env?: ReminderEnv;
  createDeps?: (renderPdf: ReminderJobInput['renderPdf']) => ReminderRunDeps;
}

function defaultDeps(renderPdf: ReminderJobInput['renderPdf']): ReminderRunDeps {
  return {
    store: createReminderStore(),
    sendEmail: sendReminderEmail,
    renderPdf,
    now: () => new Date(),
    pause: () => new Promise((resolve) => setTimeout(resolve, SEND_PAUSE_MS)),
  };
}

export async function runReminderJob(
  input: ReminderJobInput,
  deps?: ReminderJobDeps
): Promise<ReminderJobResult> {
  const env = deps?.env ?? (process.env as ReminderEnv);

  if (!isAuthorizedRun(input.request.headers.get('authorization'), env.CRON_SECRET)) {
    return { status: 401, body: { error: 'No autorizado' } };
  }

  try {
    const runDeps = (deps?.createDeps ?? defaultDeps)(input.renderPdf);
    const summary = await runInvoiceReminders(resolveRunScope(env), runDeps);
    return { status: 200, body: summary };
  } catch (error) {
    console.error('Unexpected error in the invoice reminder job:', error);
    return { status: 500, body: { error: 'Error al ejecutar los recordatorios' } };
  }
}
