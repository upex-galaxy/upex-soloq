import type { OverdueInvoiceRecord, ReminderPackage, ReminderStore } from '@/adapters/reminders';
import { snapshotToAccess } from '@/adapters/billing';
import type { InvoiceWithDetails } from '@/hooks/invoices/use-invoice';
import {
  buildReminderSubject,
  type SendReminderEmailParams,
  type SendReminderEmailResult,
} from '@/lib/services/email-service';
import { formatInvoiceTotalForEmail } from '@/lib/services/invoice-send-claim';
import { formatDateForPDF } from '@/lib/utils/pdf-utils';
import { utcCalendarDate } from '@/lib/utils/overdue';
import { hasProAccess } from '@/lib/subscription';
import { evaluateReminder, type ReminderSettingsInput } from './eligibility';
import type { ReminderRunScope } from './access';

export const MAX_PDF_SIZE_BYTES = 5 * 1024 * 1024;
const SETTINGS_PAGE_SIZE = 200;
const INVOICE_PAGE_SIZE = 100;

export interface ReminderRunDeps {
  store: ReminderStore;
  sendEmail: (params: SendReminderEmailParams) => Promise<SendReminderEmailResult>;
  renderPdf: (invoice: InvoiceWithDetails) => Promise<Buffer>;
  now: () => Date;
  pause: () => Promise<void>;
}

export interface ReminderRunSummary {
  mode: ReminderRunScope['kind'];
  users: number;
  sent: number;
  failed: number;
  unknown: number;
  skipped: number;
  errors: number;
}

type AttemptOutcome = 'sent' | 'failed' | 'unknown' | 'skipped';

interface UserContext {
  userId: string;
  today: string;
  settings: ReminderSettingsInput;
}

function emptySummary(mode: ReminderRunScope['kind']): ReminderRunSummary {
  return { mode, users: 0, sent: 0, failed: 0, unknown: 0, skipped: 0, errors: 0 };
}

async function hasFreshProAccess(userId: string, deps: ReminderRunDeps): Promise<boolean> {
  const { snapshot, error } = await deps.store.findSubscription(userId);
  if (error) return false;
  return hasProAccess(snapshot ? snapshotToAccess(snapshot) : null, deps.now());
}

async function renderValidPdf(
  pkg: ReminderPackage,
  deps: ReminderRunDeps
): Promise<{ pdf: Buffer } | { error: string }> {
  try {
    const pdf = await deps.renderPdf(pkg.invoice);
    if (!pdf || pdf.length === 0) return { error: 'El PDF generado esta vacio' };
    if (pdf.length > MAX_PDF_SIZE_BYTES) return { error: 'El PDF es demasiado grande' };
    return { pdf };
  } catch (error) {
    console.error('Error generating reminder PDF:', error);
    return { error: 'Error al generar el PDF' };
  }
}

async function attemptReminder(
  input: { ctx: UserContext; record: OverdueInvoiceRecord },
  deps: ReminderRunDeps
): Promise<AttemptOutcome> {
  const { ctx, record } = input;
  const { store } = deps;

  if (!(await hasFreshProAccess(ctx.userId, deps))) return 'skipped';

  const pkg = await store.loadReminderPackage(record.id);
  if (!pkg || !pkg.replyTo) return 'skipped';

  const { invoice } = pkg;
  const businessName = invoice.business_profile?.business_name || 'Mi Negocio';
  const subject = buildReminderSubject(invoice.invoice_number, businessName);
  const attachmentName = `Invoice-${invoice.invoice_number}.pdf`;
  const logBase = {
    invoiceId: record.id,
    userId: ctx.userId,
    recipientEmail: invoice.client.email,
    subject,
    attachmentName,
  };

  const rendered = await renderValidPdf(pkg, deps);
  if ('error' in rendered) {
    await store.logEmail({
      ...logBase,
      status: 'failed',
      messageId: null,
      attachmentSizeBytes: 0,
      errorMessage: rendered.error,
      sentAt: null,
    });
    return 'failed';
  }

  const dispatchId = await store.reserve({ invoiceId: record.id, today: ctx.today });
  if (!dispatchId) return 'skipped';

  let result: SendReminderEmailResult;
  try {
    result = await deps.sendEmail({
      to: invoice.client.email,
      replyTo: pkg.replyTo,
      invoiceNumber: invoice.invoice_number,
      clientName: invoice.client.name,
      total: formatInvoiceTotalForEmail(invoice.total, invoice.currency),
      dueDate: formatDateForPDF(invoice.due_date),
      pdfBuffer: rendered.pdf,
      businessName,
      paymentMethods: invoice.payment_methods,
    });
  } catch (error) {
    console.error('Reminder send threw, outcome unknown:', error);
    return 'unknown';
  }

  if (result.status === 'unknown') return 'unknown';

  const attachmentSizeBytes = rendered.pdf.length;

  if (result.status === 'failed') {
    await store.logEmail({
      ...logBase,
      status: 'failed',
      messageId: null,
      attachmentSizeBytes,
      errorMessage: result.error,
      sentAt: null,
    });
    try {
      await store.release({ dispatchId, error: result.error });
    } catch (error) {
      console.error('Reminder reservation could not be released:', record.id, error);
    }
    return 'failed';
  }

  try {
    const confirmed = await store.confirm({ dispatchId, messageId: result.messageId ?? null });
    if (!confirmed) console.error('Reminder sent but not confirmed:', record.id);
  } catch (error) {
    console.error('Reminder sent but its history could not be written:', record.id, error);
  }
  await store.logEmail({
    ...logBase,
    status: 'sent',
    messageId: result.messageId ?? null,
    attachmentSizeBytes,
    errorMessage: null,
    sentAt: deps.now().toISOString(),
  });
  return 'sent';
}

async function processUser(
  input: { ctx: UserContext; summary: ReminderRunSummary },
  deps: ReminderRunDeps
): Promise<void> {
  const { ctx, summary } = input;
  const { store } = deps;

  const { snapshot, error } = await store.findSubscription(ctx.userId);
  if (error) {
    summary.errors += 1;
    return;
  }
  const access = snapshot ? snapshotToAccess(snapshot) : null;
  if (!hasProAccess(access, deps.now())) {
    summary.skipped += 1;
    return;
  }

  let afterId: string | null = null;
  for (;;) {
    const page = await store.listOverdueInvoices({
      userId: ctx.userId,
      today: ctx.today,
      afterId,
      limit: INVOICE_PAGE_SIZE,
    });
    if (page.length === 0) return;
    afterId = page[page.length - 1].id;

    const ids = page.map((record) => record.id);
    const [lastDates, paid, paused] = await Promise.all([
      store.lastReminderDates(ids),
      store.invoicesWithActivePayment(ids),
      store.pausedInvoiceIds(ids),
    ]);

    for (const record of page) {
      const decision = evaluateReminder({
        today: ctx.today,
        now: deps.now(),
        subscription: access,
        settings: ctx.settings,
        invoice: {
          status: record.status,
          dueDate: record.dueDate,
          deletedAt: record.deletedAt,
          reminderCount: record.reminderCount,
          hasActivePayment: paid.has(record.id),
          paused: paused.has(record.id),
          clientActive: record.clientActive,
        },
        lastReminderOn: lastDates.get(record.id) ?? null,
      });
      if (!decision.eligible) {
        summary.skipped += 1;
        continue;
      }

      let outcome: AttemptOutcome;
      try {
        outcome = await attemptReminder({ ctx, record }, deps);
      } catch (attemptError) {
        console.error('Reminder attempt failed before sending:', record.id, attemptError);
        summary.errors += 1;
        continue;
      }
      summary[outcome] += 1;
      if (outcome === 'sent' || outcome === 'failed' || outcome === 'unknown') await deps.pause();
    }

    if (page.length < INVOICE_PAGE_SIZE) return;
  }
}

export async function runInvoiceReminders(
  scope: ReminderRunScope,
  deps: ReminderRunDeps
): Promise<ReminderRunSummary> {
  const summary = emptySummary(scope.kind);
  if (scope.kind === 'test' && scope.userIds.length === 0) return summary;

  const today = utcCalendarDate(deps.now());
  const userIds = scope.kind === 'test' ? scope.userIds : null;

  let afterUserId: string | null = null;
  for (;;) {
    const page = await deps.store.listEnabledSettings({
      userIds,
      afterUserId,
      limit: SETTINGS_PAGE_SIZE,
    });
    if (page.length === 0) break;
    afterUserId = page[page.length - 1].userId;

    for (const record of page) {
      summary.users += 1;
      try {
        await processUser(
          {
            ctx: {
              userId: record.userId,
              today,
              settings: {
                enabled: record.enabled,
                frequencyDays: record.frequencyDays,
                maxReminders: record.maxReminders,
              },
            },
            summary,
          },
          deps
        );
      } catch (error) {
        console.error('Reminder run failed for a user:', record.userId, error);
        summary.errors += 1;
      }
    }

    if (page.length < SETTINGS_PAGE_SIZE) break;
  }

  return summary;
}
