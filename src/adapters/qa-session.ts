import { randomBytes, randomUUID } from 'node:crypto';
import { createServerClient } from '@supabase/ssr';
import type { CookieOptions } from '@supabase/ssr';
import type { Database } from '@/types/supabase';
import { supabaseUrl, supabaseAnonKey } from '@/platform/config';
import { createAdmin } from '@/platform/supabase/admin';
import type { QaPracticePreset } from '@/platform/qa-access';

export interface CookieToSet {
  name: string;
  value: string;
  options: CookieOptions;
}

export interface ExistingSessionInfo {
  userId: string;
  isPractice: boolean;
  expiresAt: string | null;
}

export interface ProvisionPracticeSessionInput {
  preset: QaPracticePreset;
  ttlMinutes: number;
}

export interface ProvisionPracticeSessionResult {
  userId: string;
  cookies: CookieToSet[];
}

function formatDateOffset(daysOffset: number): string {
  const date = new Date(Date.now() + daysOffset * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
}

export async function inspectExistingSession(
  requestCookies: Array<{ name: string; value: string }>
): Promise<ExistingSessionInfo | null> {
  const client = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll: () => requestCookies,
      setAll: () => {},
    },
  });

  const {
    data: { user },
    error,
  } = await client.auth.getUser();

  if (error || !user) {
    return null;
  }

  const appMeta = (user.app_metadata ?? {}) as Record<string, unknown>;
  return {
    userId: user.id,
    isPractice: appMeta.qa_practice === true,
    expiresAt: typeof appMeta.qa_expires_at === 'string' ? appMeta.qa_expires_at : null,
  };
}

export async function provisionPracticeSession(
  input: ProvisionPracticeSessionInput
): Promise<ProvisionPracticeSessionResult> {
  const admin = createAdmin();
  const suffix = randomUUID();
  const email = `practice+${suffix}@practice.soloq.invalid`;
  const password = `Pr!${randomBytes(18).toString('base64url')}9a`;
  const expiresAt = new Date(Date.now() + input.ttlMinutes * 60 * 1000).toISOString();

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: {
      qa_practice: true,
      qa_expires_at: expiresAt,
      qa_preset: input.preset,
    },
  });

  if (createError || !created.user) {
    throw new Error('No se pudo provisionar el usuario de práctica.');
  }

  const userId = created.user.id;
  const collectedCookies: CookieToSet[] = [];

  try {
    const ssrClient = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll: () => [],
        setAll(cookiesToSet) {
          for (const item of cookiesToSet) {
            collectedCookies.push({
              name: item.name,
              value: item.value,
              options: item.options,
            });
          }
        },
      },
    });

    const { error: signInError } = await ssrClient.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      throw new Error('No se pudo iniciar la sesión de práctica.');
    }

    const {
      data: { user: verifiedUser },
      error: verifyError,
    } = await ssrClient.auth.getUser();

    if (verifyError || !verifiedUser) {
      throw new Error('No se pudo verificar la sesión de práctica.');
    }

    await seedPracticeWorkspace({
      client: ssrClient,
      userId,
      preset: input.preset,
    });

    return {
      userId,
      cookies: collectedCookies,
    };
  } catch (err) {
    await admin.auth.admin.deleteUser(userId).catch(() => {});
    throw err;
  }
}

interface SeedWorkspaceInput {
  client: ReturnType<typeof createServerClient<Database>>;
  userId: string;
  preset: QaPracticePreset;
}

async function seedPracticeWorkspace(input: SeedWorkspaceInput): Promise<void> {
  const { client, userId, preset } = input;

  await client.from('profiles').upsert(
    {
      user_id: userId,
      onboarding_completed: true,
      onboarding_step: 5,
    },
    { onConflict: 'user_id' }
  );

  await client.from('business_profiles').upsert(
    {
      user_id: userId,
      business_name: 'Estudio Práctica QA',
      contact_email: 'estudio.qa@example.invalid',
      contact_phone: '+54 11 5555-0199',
      tax_id: '20-00000000-1',
      invoice_prefix: 'QA',
      default_terms: 'Pago dentro de los 15 días. Datos ficticios para práctica QA.',
    },
    { onConflict: 'user_id' }
  );

  if (preset === 'empty') {
    return;
  }

  const { data: clientRow, error: clientError } = await client
    .from('clients')
    .insert({
      user_id: userId,
      name: 'Cliente Demo Norte',
      email: 'cliente.norte@example.invalid',
      company: 'Norte Digital S.A.',
      phone: '+54 11 5555-0101',
      tax_id: '30-00000000-2',
    })
    .select('id')
    .single();

  if (clientError || !clientRow) {
    throw new Error('No se pudo crear el cliente de ejemplo.');
  }

  const clientId = clientRow.id;
  const issueToday = formatDateOffset(0);
  const invoicesToSeed = [
    {
      invoice_number: 'QA-2026-0001',
      status: 'draft' as const,
      issue_date: issueToday,
      due_date: formatDateOffset(15),
      currency: 'USD',
      subtotal: 100,
      tax_rate: 0,
      tax_amount: 0,
      total: 100,
      item: { description: 'Diseño de prototipo inicial', quantity: 2, unit_price: 50, subtotal: 100 },
    },
    {
      invoice_number: 'QA-2026-0002',
      status: 'sent' as const,
      issue_date: formatDateOffset(-3),
      due_date: formatDateOffset(12),
      sent_at: new Date().toISOString(),
      currency: 'USD',
      subtotal: 450,
      tax_rate: 0,
      tax_amount: 0,
      total: 450,
      item: { description: 'Desarrollo de módulo de reportes', quantity: 1, unit_price: 450, subtotal: 450 },
    },
    {
      invoice_number: 'QA-2026-0003',
      status: 'sent' as const,
      issue_date: formatDateOffset(-25),
      due_date: formatDateOffset(-5),
      sent_at: new Date(Date.now() - 25 * 24 * 60 * 60 * 1000).toISOString(),
      currency: 'USD',
      subtotal: 320,
      tax_rate: 0,
      tax_amount: 0,
      total: 320,
      item: { description: 'Consultoría de arquitectura QA', quantity: 4, unit_price: 80, subtotal: 320 },
    },
    {
      invoice_number: 'QA-2026-0004',
      status: 'paid' as const,
      issue_date: formatDateOffset(-14),
      due_date: formatDateOffset(-2),
      sent_at: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString(),
      paid_at: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
      currency: 'USD',
      subtotal: 600,
      tax_rate: 0,
      tax_amount: 0,
      total: 600,
      item: { description: 'Auditoría de accesibilidad web', quantity: 1, unit_price: 600, subtotal: 600 },
    },
  ];

  for (const spec of invoicesToSeed) {
    const { data: inv, error: invError } = await client
      .from('invoices')
      .insert({
        user_id: userId,
        client_id: clientId,
        invoice_number: spec.invoice_number,
        status: spec.status,
        issue_date: spec.issue_date,
        due_date: spec.due_date,
        sent_at: spec.sent_at ?? null,
        paid_at: spec.paid_at ?? null,
        currency: spec.currency,
        subtotal: spec.subtotal,
        tax_rate: spec.tax_rate,
        tax_amount: spec.tax_amount,
        total: spec.total,
      })
      .select('id')
      .single();

    if (invError || !inv) {
      throw new Error('No se pudieron crear las facturas de práctica.');
    }

    const { error: itemError } = await client.from('invoice_items').insert({
      invoice_id: inv.id,
      description: spec.item.description,
      quantity: spec.item.quantity,
      unit_price: spec.item.unit_price,
      subtotal: spec.item.subtotal,
      sort_order: 0,
    });

    if (itemError) {
      throw new Error('No se pudieron crear los ítems de práctica.');
    }

    if (spec.status === 'paid') {
      await client.from('payments').insert({
        invoice_id: inv.id,
        amount_received: spec.total,
        payment_method: 'Transferencia bancaria',
        payment_date: formatDateOffset(-1),
        reference: 'QA-SIM-0004',
        notes: 'Pago ficticio para pruebas QA.',
      });
    }
  }
}
