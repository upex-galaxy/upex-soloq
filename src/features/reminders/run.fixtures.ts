import type { SubscriptionSnapshot } from '@/adapters/billing';
import type {
  OverdueInvoiceRecord,
  ReminderEmailLog,
  ReminderPackage,
  ReminderSettingsRecord,
  ReminderStore,
} from '@/adapters/reminders';
import type { SendReminderEmailParams, SendReminderEmailResult } from '@/lib/services/email-service';
import type { ReminderRunDeps } from './run';

export const VALENTINA = '11111111-1111-4111-8111-111111111111';
export const CARLOS = '22222222-2222-4222-8222-222222222222';
export const OTHER = '33333333-3333-4333-8333-333333333333';

export interface FakeInvoice {
  id: string;
  userId: string;
  number: string;
  status: string;
  dueDate: string;
  count: number;
  clientActive: boolean;
  clientEmail: string;
  payment: boolean;
  paused: boolean;
}

export interface Dispatch {
  id: string;
  invoiceId: string;
  reservedOn: string;
  status: 'reserved' | 'sent' | 'failed';
}

export function pro(overrides: Partial<SubscriptionSnapshot> = {}): SubscriptionSnapshot {
  return {
    plan: 'pro',
    status: 'active',
    stripeCustomerId: 'cus',
    updatedAt: '2026-12-01T00:00:00Z',
    currentPeriodEnd: '2027-03-01T00:00:00Z',
    cancelAtPeriodEnd: false,
    cancelAt: null,
    pastDueSince: null,
    ...overrides,
  };
}

export function invoice(overrides: Partial<FakeInvoice> & { id: string }): FakeInvoice {
  return {
    userId: VALENTINA,
    number: `INV-${overrides.id}`,
    status: 'sent',
    dueDate: '2027-01-15',
    count: 0,
    clientActive: true,
    clientEmail: `${overrides.id}@client.test`,
    payment: false,
    paused: false,
    ...overrides,
  };
}

export interface World {
  settings: Record<string, ReminderSettingsRecord>;
  subscriptions: Record<string, SubscriptionSnapshot | null>;
  invoices: FakeInvoice[];
  dispatches: Dispatch[];
  events: { invoiceId: string; reminderNumber: number }[];
  logs: ReminderEmailLog[];
  touchedUsers: Set<string>;
  beforeSend?: (invoiceId: string) => void;
}

export function world(partial: Partial<World> = {}): World {
  return {
    settings: {
      [VALENTINA]: { userId: VALENTINA, enabled: true, frequencyDays: 7, maxReminders: 3 },
    },
    subscriptions: { [VALENTINA]: pro() },
    invoices: [],
    dispatches: [],
    events: [],
    logs: [],
    touchedUsers: new Set(),
    ...partial,
  };
}

function lastDispatchOn(w: World, invoiceId: string): string | null {
  const dates = w.dispatches
    .filter((d) => d.invoiceId === invoiceId && d.status !== 'failed')
    .map((d) => d.reservedOn)
    .sort();
  return dates.length ? dates[dates.length - 1] : null;
}

function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(a) - Date.parse(b)) / 86_400_000);
}

function fakeStore(w: World): ReminderStore {
  return {
    async listEnabledSettings({ userIds, afterUserId, limit }) {
      return Object.values(w.settings)
        .filter((s) => s.enabled === true)
        .filter((s) => !userIds || userIds.includes(s.userId))
        .filter((s) => !afterUserId || s.userId > afterUserId)
        .sort((a, b) => a.userId.localeCompare(b.userId))
        .slice(0, limit);
    },
    async findSubscription(userId) {
      w.touchedUsers.add(userId);
      return { snapshot: w.subscriptions[userId] ?? null, error: null };
    },
    async listOverdueInvoices({ userId, today, afterId, limit }) {
      return w.invoices
        .filter((i) => i.userId === userId && ['sent', 'overdue'].includes(i.status) && i.dueDate < today)
        .filter((i) => !afterId || i.id > afterId)
        .sort((a, b) => a.id.localeCompare(b.id))
        .slice(0, limit)
        .map(
          (i): OverdueInvoiceRecord => ({
            id: i.id,
            invoiceNumber: i.number,
            status: i.status,
            dueDate: i.dueDate,
            deletedAt: null,
            reminderCount: i.count,
            clientActive: i.clientActive,
          })
        );
    },
    async lastReminderDates(ids) {
      const map = new Map<string, string>();
      for (const id of ids) {
        const last = lastDispatchOn(w, id);
        if (last) map.set(id, last);
      }
      return map;
    },
    async invoicesWithActivePayment(ids) {
      return new Set(w.invoices.filter((i) => ids.includes(i.id) && i.payment).map((i) => i.id));
    },
    async pausedInvoiceIds(ids) {
      return new Set(w.invoices.filter((i) => ids.includes(i.id) && i.paused).map((i) => i.id));
    },
    async loadReminderPackage(invoiceId) {
      const i = w.invoices.find((x) => x.id === invoiceId);
      if (!i || !i.clientActive) return null;
      return {
        replyTo: 'hola@valentina.dev',
        accountEmail: 'valentina@account.test',
        invoice: {
          id: i.id,
          invoice_number: i.number,
          due_date: i.dueDate,
          total: 1500,
          currency: 'USD',
          client: { name: 'ABC Corporation', email: i.clientEmail },
          business_profile: { business_name: 'Valentina Dev Studio' },
          payment_methods: [{ type: 'bank_transfer', label: 'Transferencia', value: 'ES00 0000' }],
        },
      } as unknown as ReminderPackage;
    },
    async reserve({ invoiceId, today }) {
      const i = w.invoices.find((x) => x.id === invoiceId);
      const s = i && w.settings[i.userId];
      if (!i || !s || s.enabled !== true || !['sent', 'overdue'].includes(i.status)) return null;
      if (i.dueDate >= today || i.payment || i.paused || !i.clientActive) return null;
      if (i.count >= (s.maxReminders ?? 3)) return null;
      const last = lastDispatchOn(w, i.id);
      if (dayDiff(today, last ?? i.dueDate) < (s.frequencyDays ?? 7)) return null;
      const dispatch: Dispatch = { id: `d${w.dispatches.length + 1}`, invoiceId, reservedOn: today, status: 'reserved' };
      w.dispatches.push(dispatch);
      i.count += 1;
      return dispatch.id;
    },
    async release({ dispatchId }) {
      const d = w.dispatches.find((x) => x.id === dispatchId);
      if (!d || d.status !== 'reserved') return false;
      d.status = 'failed';
      const i = w.invoices.find((x) => x.id === d.invoiceId)!;
      i.count = Math.max(0, i.count - 1);
      return true;
    },
    async confirm({ dispatchId }) {
      const d = w.dispatches.find((x) => x.id === dispatchId);
      if (!d || d.status !== 'reserved') return false;
      d.status = 'sent';
      const i = w.invoices.find((x) => x.id === d.invoiceId)!;
      w.events.push({ invoiceId: i.id, reminderNumber: i.count });
      return true;
    },
    async logEmail(entry) {
      w.logs.push(entry);
    },
  };
}

export interface Harness {
  deps: ReminderRunDeps;
  sent: SendReminderEmailParams[];
}

export function harness(
  w: World,
  options: {
    now?: string;
    send?: (params: SendReminderEmailParams) => Promise<SendReminderEmailResult>;
    renderPdf?: (id: string) => Promise<Buffer>;
  } = {}
): Harness {
  const sent: SendReminderEmailParams[] = [];
  const deps: ReminderRunDeps = {
    store: fakeStore(w),
    sendEmail: async (params) => {
      const target = w.invoices.find((i) => i.number === params.invoiceNumber);
      if (target) w.beforeSend?.(target.id);
      if (options.send) {
        const result = await options.send(params);
        if (result.status === 'sent') sent.push(params);
        return result;
      }
      sent.push(params);
      return { status: 'sent', messageId: `msg-${sent.length}` };
    },
    renderPdf: async (inv) => (options.renderPdf ? options.renderPdf(inv.id) : Buffer.from('%PDF-1.4')),
    now: () => new Date(options.now ?? '2027-01-22T14:00:00Z'),
    pause: async () => {},
  };
  return { deps, sent };
}

