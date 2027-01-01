import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import { createAdmin } from '@/platform/supabase/admin';
import { findSubscriptionSnapshot, type SubscriptionSnapshot } from '@/adapters/billing';
import type { InvoiceWithDetails } from '@/hooks/invoices/use-invoice';
import type { PaymentMethodType } from '@/lib/types';

export interface ReminderSettingsRecord {
  userId: string;
  enabled: boolean | null;
  frequencyDays: number | null;
  maxReminders: number | null;
}

export interface OverdueInvoiceRecord {
  id: string;
  invoiceNumber: string;
  status: string | null;
  dueDate: string;
  deletedAt: string | null;
  reminderCount: number | null;
  clientActive: boolean;
}

export interface ReminderPackage {
  invoice: InvoiceWithDetails;
  replyTo: string | null;
  accountEmail: string | null;
}

export interface ReminderEmailLog {
  invoiceId: string;
  userId: string;
  recipientEmail: string;
  subject: string;
  status: 'sent' | 'failed';
  messageId: string | null;
  attachmentName: string;
  attachmentSizeBytes: number;
  errorMessage: string | null;
  sentAt: string | null;
}

export interface ReminderStore {
  listEnabledSettings: (input: {
    userIds: string[] | null;
    afterUserId: string | null;
    limit: number;
  }) => Promise<ReminderSettingsRecord[]>;
  findSubscription: (
    userId: string
  ) => Promise<{ snapshot: SubscriptionSnapshot | null; error: unknown }>;
  listOverdueInvoices: (input: {
    userId: string;
    today: string;
    afterId: string | null;
    limit: number;
  }) => Promise<OverdueInvoiceRecord[]>;
  lastReminderDates: (invoiceIds: string[]) => Promise<Map<string, string>>;
  invoicesWithActivePayment: (invoiceIds: string[]) => Promise<Set<string>>;
  pausedInvoiceIds: (invoiceIds: string[]) => Promise<Set<string>>;
  loadReminderPackage: (invoiceId: string) => Promise<ReminderPackage | null>;
  reserve: (input: { invoiceId: string; today: string }) => Promise<string | null>;
  release: (input: { dispatchId: string; error: string }) => Promise<boolean>;
  confirm: (input: { dispatchId: string; messageId: string | null }) => Promise<boolean>;
  logEmail: (entry: ReminderEmailLog) => Promise<void>;
}

interface JoinedClient {
  email: string | null;
  deleted_at: string | null;
}

function failOnError<T>(result: { data: T | null; error: unknown }, what: string): T {
  if (result.error) {
    throw new Error(`reminder store: ${what} failed`, { cause: result.error });
  }
  return result.data as T;
}

async function loadAccountEmail(
  admin: SupabaseClient<Database>,
  userId: string
): Promise<string | null> {
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error) return null;
  return data.user?.email ?? null;
}

export function createReminderStore(admin: SupabaseClient<Database> = createAdmin()): ReminderStore {
  return {
    async listEnabledSettings({ userIds, afterUserId, limit }) {
      let query = admin
        .from('reminder_settings')
        .select('user_id, enabled, frequency_days, max_reminders')
        .eq('enabled', true)
        .order('user_id', { ascending: true })
        .limit(limit);
      if (userIds) query = query.in('user_id', userIds);
      if (afterUserId) query = query.gt('user_id', afterUserId);
      const rows = failOnError(await query, 'settings');
      return rows.map((row) => ({
        userId: row.user_id,
        enabled: row.enabled,
        frequencyDays: row.frequency_days,
        maxReminders: row.max_reminders,
      }));
    },

    findSubscription: (userId) => findSubscriptionSnapshot({ supabase: admin, userId }),

    async listOverdueInvoices({ userId, today, afterId, limit }) {
      let query = admin
        .from('invoices')
        .select(
          'id, invoice_number, status, due_date, deleted_at, reminder_count, client:clients(email, deleted_at)'
        )
        .eq('user_id', userId)
        .is('deleted_at', null)
        .in('status', ['sent', 'overdue'])
        .lt('due_date', today)
        .order('id', { ascending: true })
        .limit(limit);
      if (afterId) query = query.gt('id', afterId);
      const rows = failOnError(await query, 'overdue invoices');
      return rows.map((row) => {
        const client = row.client as unknown as JoinedClient | null;
        return {
          id: row.id,
          invoiceNumber: row.invoice_number,
          status: row.status,
          dueDate: row.due_date,
          deletedAt: row.deleted_at,
          reminderCount: row.reminder_count,
          clientActive: Boolean(client && !client.deleted_at && client.email),
        };
      });
    },

    async lastReminderDates(invoiceIds) {
      const last = new Map<string, string>();
      if (invoiceIds.length === 0) return last;
      const rows = failOnError(
        await admin
          .from('invoice_reminder_dispatches')
          .select('invoice_id, reserved_on')
          .in('invoice_id', invoiceIds)
          .in('status', ['reserved', 'sent']),
        'last reminders'
      );
      for (const row of rows) {
        const current = last.get(row.invoice_id);
        if (!current || row.reserved_on > current) last.set(row.invoice_id, row.reserved_on);
      }
      return last;
    },

    async invoicesWithActivePayment(invoiceIds) {
      if (invoiceIds.length === 0) return new Set();
      const rows = failOnError(
        await admin.from('payments').select('invoice_id').in('invoice_id', invoiceIds).is('deleted_at', null),
        'payments'
      );
      return new Set(rows.map((row) => row.invoice_id));
    },

    async pausedInvoiceIds(invoiceIds) {
      if (invoiceIds.length === 0) return new Set();
      const rows = failOnError(
        await admin.from('invoice_reminder_pauses').select('invoice_id').in('invoice_id', invoiceIds),
        'pauses'
      );
      return new Set(rows.map((row) => row.invoice_id));
    },

    async loadReminderPackage(invoiceId) {
      const { data: invoice, error } = await admin
        .from('invoices')
        .select(
          `id, user_id, invoice_number, issue_date, due_date, status, notes, terms, subtotal,
           discount_type, discount_value, tax_rate, tax_amount, total, currency, deleted_at,
           client:clients(id, name, email, company, address, tax_id, phone, deleted_at)`
        )
        .eq('id', invoiceId)
        .maybeSingle();
      if (error) throw new Error('reminder store: invoice failed', { cause: error });
      if (!invoice || invoice.deleted_at) return null;

      const client = invoice.client as unknown as
        | (JoinedClient & {
            id: string;
            name: string;
            company: string | null;
            address: string | null;
            tax_id: string | null;
            phone: string | null;
          })
        | null;
      if (!client || client.deleted_at || !client.email) return null;

      const items = failOnError(
        await admin
          .from('invoice_items')
          .select('id, description, quantity, unit_price, subtotal')
          .eq('invoice_id', invoiceId)
          .order('sort_order', { ascending: true }),
        'items'
      );

      const { data: profile, error: profileError } = await admin
        .from('business_profiles')
        .select('business_name, contact_email, contact_phone, address, tax_id, logo_url, default_terms')
        .eq('user_id', invoice.user_id)
        .maybeSingle();
      if (profileError) throw new Error('reminder store: business profile failed', { cause: profileError });

      const methods = failOnError(
        await admin
          .from('payment_methods')
          .select('type, label, value')
          .eq('user_id', invoice.user_id)
          .eq('is_active', true)
          .order('is_default', { ascending: false })
          .order('sort_order', { ascending: true })
          .limit(3),
        'payment methods'
      );

      const accountEmail = await loadAccountEmail(admin, invoice.user_id);

      return {
        accountEmail,
        replyTo: profile?.contact_email?.trim() || accountEmail,
        invoice: {
          id: invoice.id,
          invoice_number: invoice.invoice_number,
          issue_date: invoice.issue_date,
          due_date: invoice.due_date,
          status: invoice.status,
          notes: invoice.notes,
          terms: invoice.terms,
          subtotal: invoice.subtotal ?? 0,
          discount_type: invoice.discount_type,
          discount_value: invoice.discount_value ?? 0,
          tax_rate: invoice.tax_rate ?? 0,
          tax_amount: invoice.tax_amount ?? 0,
          total: invoice.total ?? 0,
          currency: invoice.currency,
          client: {
            id: client.id,
            name: client.name,
            email: client.email,
            company: client.company ?? null,
            address: client.address ?? null,
            tax_id: client.tax_id ?? null,
            phone: client.phone ?? null,
          },
          items,
          business_profile: profile,
          payment_methods: methods.map((method) => ({
            type: method.type as PaymentMethodType,
            label: method.label,
            value: method.value,
          })),
        } as InvoiceWithDetails,
      };
    },

    async reserve({ invoiceId, today }) {
      const { data, error } = await admin.rpc('reserve_invoice_reminder', {
        p_invoice_id: invoiceId,
        p_today: today,
      });
      if (error) throw new Error('reminder store: reserve failed', { cause: error });
      return data ?? null;
    },

    async release({ dispatchId, error: reason }) {
      const { data, error } = await admin.rpc('release_invoice_reminder', {
        p_dispatch_id: dispatchId,
        p_error: reason,
      });
      if (error) throw new Error('reminder store: release failed', { cause: error });
      return Boolean(data);
    },

    async confirm({ dispatchId, messageId }) {
      const { data, error } = await admin.rpc('confirm_invoice_reminder', {
        p_dispatch_id: dispatchId,
        p_message_id: messageId as string,
      });
      if (error) throw new Error('reminder store: confirm failed', { cause: error });
      return Boolean(data);
    },

    async logEmail(entry) {
      const { error } = await admin.from('email_logs').insert({
        invoice_id: entry.invoiceId,
        user_id: entry.userId,
        recipient_email: entry.recipientEmail,
        subject: entry.subject,
        status: entry.status,
        resend_message_id: entry.messageId,
        attachment_name: entry.attachmentName,
        attachment_size_bytes: entry.attachmentSizeBytes,
        error_message: entry.errorMessage,
        sent_at: entry.sentAt,
      });
      if (error) console.error('Error creating reminder email log:', error);
    },
  };
}
