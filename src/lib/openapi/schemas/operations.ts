import { registry, z } from '../registry';
import { ErrorResponseSchema, ValidationErrorSchema } from './common';
import {
  InvoiceSchema,
  InvoiceStatusSchema,
  CreateInvoiceRequestSchema,
  GetInvoiceResponseSchema,
} from './invoices';

const authSecurity: Array<Record<string, string[]>> = [{ cookieAuth: [] }, { bearerAuth: [] }];

export const ListInvoicesResponseSchema = z
  .object({
    invoices: z.array(InvoiceSchema),
    total: z.number().int().min(0),
    page: z.number().int().positive(),
    totalPages: z.number().int().min(0),
    error: z.string().optional(),
  })
  .openapi('ListInvoicesResponse');

export const ClientInvoicesResponseSchema = z
  .object({
    data: z.array(InvoiceSchema),
    summary: z.object({
      totalInvoiced: z.number().openapi({ description: 'Sum of sent, paid and overdue invoices' }),
      totalPaid: z.number().openapi({ description: 'Sum of paid invoices' }),
      totalPending: z.number().openapi({ description: 'Sum of sent and overdue invoices' }),
      totalOverdue: z.number().openapi({
        description:
          'Sum of stored overdue invoices plus sent invoices whose due date is before the given day',
      }),
    }),
    error: z.string().optional(),
  })
  .openapi('ClientInvoicesResponse');

export const CheckInvoiceNumberResponseSchema = z
  .object({
    available: z.boolean(),
    invoiceNumber: z.string(),
    error: z.string().optional(),
  })
  .openapi('CheckInvoiceNumberResponse');

export const NextInvoiceNumberResponseSchema = z
  .object({
    nextNumber: z.string().openapi({ example: 'INV-2026-0001' }),
    prefix: z.string().optional(),
    error: z.string().optional(),
  })
  .openapi('NextInvoiceNumberResponse');

export const DashboardSummaryResponseSchema = z
  .object({
    pendingTotal: z.number(),
    overdueCount: z.number().int().min(0),
    paidThisMonth: z.number(),
    currency: z.string().optional(),
    recentInvoices: z.array(InvoiceSchema).optional(),
    error: z.string().optional(),
  })
  .openapi('DashboardSummaryResponse');

export const SendInvoiceRequestSchema = z
  .object({
    recipientEmail: z.string().email().optional().openapi({ example: 'cliente.demo@example.invalid' }),
    message: z.string().max(1000).optional(),
    includePdf: z.boolean().optional().default(true),
  })
  .openapi('SendInvoiceRequest');

export const RecordPaymentRequestSchema = z
  .object({
    amount_received: z.number().positive().openapi({ example: 100 }),
    payment_method: z.string().min(1).max(100).openapi({ example: 'Transferencia bancaria' }),
    payment_date: z.string().openapi({ example: '2026-12-14' }),
    reference: z.string().max(100).optional().openapi({ example: 'QA-SIM-001' }),
    notes: z.string().max(500).optional(),
  })
  .openapi('RecordPaymentRequest');

export const ForgotPasswordRequestSchema = z
  .object({
    email: z.string().email().openapi({ example: 'usuario@example.invalid' }),
  })
  .openapi('ForgotPasswordRequest');

export const ForgotPasswordResponseSchema = z
  .object({
    message: z.string().openapi({
      example: 'Si el email está registrado, recibirás instrucciones para restablecer tu contraseña.',
    }),
  })
  .openapi('ForgotPasswordResponse');

registry.register('ListInvoicesResponse', ListInvoicesResponseSchema);
registry.register('ClientInvoicesResponse', ClientInvoicesResponseSchema);
registry.register('CheckInvoiceNumberResponse', CheckInvoiceNumberResponseSchema);
registry.register('NextInvoiceNumberResponse', NextInvoiceNumberResponseSchema);
registry.register('DashboardSummaryResponse', DashboardSummaryResponseSchema);
registry.register('SendInvoiceRequest', SendInvoiceRequestSchema);
registry.register('RecordPaymentRequest', RecordPaymentRequestSchema);
registry.register('ForgotPasswordRequest', ForgotPasswordRequestSchema);
registry.register('ForgotPasswordResponse', ForgotPasswordResponseSchema);

registry.registerPath({
  method: 'get',
  path: '/clients/{id}/invoices',
  tags: ['Clients'],
  operationId: 'listClientInvoices',
  summary: 'List invoices for a client',
  description:
    'Returns invoices of the specified client (data) and their totals (summary: totalInvoiced, totalPaid, totalPending, totalOverdue).',
  security: authSecurity,
  request: {
    params: z.object({
      id: z.string().uuid().openapi({ description: 'Client UUID' }),
    }),
    query: z.object({
      today: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional()
        .openapi({
          description:
            "Caller's calendar date, YYYY-MM-DD, used to decide which invoices are overdue; defaults to the UTC date",
          example: '2027-01-15',
        }),
    }),
  },
  responses: {
    200: {
      description: 'Client invoices retrieved',
      content: { 'application/json': { schema: ClientInvoicesResponseSchema } },
    },
    401: {
      description: 'Unauthorized',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    404: {
      description: 'Client not found',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
});

registry.registerPath({
  method: 'get',
  path: '/invoices',
  tags: ['Invoices'],
  operationId: 'listInvoices',
  summary: 'List invoices',
  description: 'Lists invoices for the authenticated user with status filtering, search, sorting and pagination.',
  security: authSecurity,
  request: {
    query: z.object({
      status: InvoiceStatusSchema.optional(),
      search: z.string().optional(),
      dateFrom: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional()
        .openapi({ description: 'Issue date lower bound, YYYY-MM-DD, inclusive', example: '2026-01-01' }),
      dateTo: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional()
        .openapi({ description: 'Issue date upper bound, YYYY-MM-DD, inclusive', example: '2026-12-31' }),
      sortBy: z
        .enum(['created_at', 'updated_at', 'issue_date', 'due_date', 'total', 'invoice_number', 'status', 'urgency'])
        .optional(),
      sortOrder: z.enum(['asc', 'desc']).optional(),
      page: z.coerce.number().int().positive().optional(),
      limit: z.coerce.number().int().positive().max(50).optional(),
    }),
  },
  responses: {
    200: {
      description: 'Paginated invoice list',
      content: { 'application/json': { schema: ListInvoicesResponseSchema } },
    },
    400: {
      description: 'Datos inválidos',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    401: {
      description: 'Unauthorized',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
});

registry.registerPath({
  method: 'put',
  path: '/invoices/{id}',
  tags: ['Invoices'],
  operationId: 'updateInvoice',
  summary: 'Update a draft invoice',
  description: 'Updates fields and line items of an existing invoice owned by the authenticated user.',
  security: authSecurity,
  request: {
    params: z.object({
      id: z.string().uuid().openapi({ description: 'Invoice UUID' }),
    }),
    body: {
      content: { 'application/json': { schema: CreateInvoiceRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'Invoice updated',
      content: { 'application/json': { schema: GetInvoiceResponseSchema } },
    },
    400: {
      description: 'Validation error',
      content: { 'application/json': { schema: ValidationErrorSchema } },
    },
    401: {
      description: 'Unauthorized',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    404: {
      description: 'Invoice not found',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
});

registry.registerPath({
  method: 'delete',
  path: '/invoices/{id}',
  tags: ['Invoices'],
  operationId: 'deleteInvoice',
  summary: 'Delete a draft invoice',
  description: 'Soft-deletes a draft invoice owned by the authenticated user.',
  security: authSecurity,
  request: {
    params: z.object({
      id: z.string().uuid().openapi({ description: 'Invoice UUID' }),
    }),
  },
  responses: {
    200: {
      description: 'Invoice deleted',
      content: { 'application/json': { schema: z.object({ success: z.boolean() }) } },
    },
    401: {
      description: 'Unauthorized',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    404: {
      description: 'Invoice not found',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
});

registry.registerPath({
  method: 'get',
  path: '/invoices/check-number',
  tags: ['Invoices'],
  operationId: 'checkInvoiceNumber',
  summary: 'Check invoice number availability',
  description: 'Verifies whether an invoice number is available for the authenticated user.',
  security: authSecurity,
  request: {
    query: z.object({
      number: z.string().min(1).openapi({ example: 'INV-2026-0002' }),
      excludeId: z.string().uuid().optional(),
    }),
  },
  responses: {
    200: {
      description: 'Availability check result',
      content: { 'application/json': { schema: CheckInvoiceNumberResponseSchema } },
    },
    401: {
      description: 'Unauthorized',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
});

registry.registerPath({
  method: 'get',
  path: '/invoices/next-number',
  tags: ['Invoices'],
  operationId: 'getNextInvoiceNumber',
  summary: 'Get next sequential invoice number',
  description: 'Generates the next suggested sequential invoice number for the authenticated user.',
  security: authSecurity,
  responses: {
    200: {
      description: 'Next invoice number',
      content: { 'application/json': { schema: NextInvoiceNumberResponseSchema } },
    },
    401: {
      description: 'Unauthorized',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
});

registry.registerPath({
  method: 'get',
  path: '/invoices/dashboard',
  tags: ['Invoices'],
  operationId: 'getInvoicesDashboard',
  summary: 'Get invoice dashboard summary',
  description: 'Returns aggregated pending totals, overdue count, paid-this-month total, and recent invoices.',
  security: authSecurity,
  responses: {
    200: {
      description: 'Dashboard summary metrics',
      content: { 'application/json': { schema: DashboardSummaryResponseSchema } },
    },
    401: {
      description: 'Unauthorized',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
});

registry.registerPath({
  method: 'get',
  path: '/invoices/{id}/pdf',
  tags: ['Invoices'],
  operationId: 'downloadInvoicePdf',
  summary: 'Download invoice PDF',
  description: 'Generates and streams the invoice PDF binary document.',
  security: authSecurity,
  request: {
    params: z.object({
      id: z.string().uuid().openapi({ description: 'Invoice UUID' }),
    }),
  },
  responses: {
    200: {
      description: 'Rendered PDF file',
      content: {
        'application/pdf': {
          schema: z.string().openapi({ format: 'binary' }),
        },
      },
    },
    401: {
      description: 'Unauthorized',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    404: {
      description: 'Invoice not found',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
});

registry.registerPath({
  method: 'post',
  path: '/invoices/{id}/send',
  tags: ['Invoices'],
  operationId: 'sendInvoice',
  summary: 'Send invoice by email',
  description:
    'Transitions a draft invoice to sent and triggers email delivery with optional PDF attachment. Use synthetic recipients only in staging.',
  security: authSecurity,
  request: {
    params: z.object({
      id: z.string().uuid().openapi({ description: 'Invoice UUID' }),
    }),
    body: {
      content: { 'application/json': { schema: SendInvoiceRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'Invoice sent',
      content: { 'application/json': { schema: z.object({ success: z.boolean(), message: z.string().optional() }) } },
    },
    401: {
      description: 'Unauthorized',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    404: {
      description: 'Invoice not found',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
});

registry.registerPath({
  method: 'post',
  path: '/invoices/{id}/payments',
  tags: ['Invoices'],
  operationId: 'recordInvoicePayment',
  summary: 'Record payment for an invoice',
  description: 'Records a client payment against an invoice and updates its status to paid.',
  security: authSecurity,
  request: {
    params: z.object({
      id: z.string().uuid().openapi({ description: 'Invoice UUID' }),
    }),
    body: {
      content: { 'application/json': { schema: RecordPaymentRequestSchema } },
    },
  },
  responses: {
    201: {
      description: 'Payment recorded',
      content: { 'application/json': { schema: z.object({ data: z.unknown(), message: z.string().optional() }) } },
    },
    400: {
      description: 'Validation error',
      content: { 'application/json': { schema: ValidationErrorSchema } },
    },
    401: {
      description: 'Unauthorized',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    404: {
      description: 'Invoice not found',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
});

registry.registerPath({
  method: 'post',
  path: '/invoices/{id}/revert-payment',
  tags: ['Invoices'],
  operationId: 'revertInvoicePayment',
  summary: 'Revert a recorded invoice payment',
  description: 'Reverts a paid invoice back to sent/overdue status and soft-deletes the payment record.',
  security: authSecurity,
  request: {
    params: z.object({
      id: z.string().uuid().openapi({ description: 'Invoice UUID' }),
    }),
    body: {
      required: false,
      content: {
        'application/json': {
          schema: z.object({
            today: z
              .string()
              .regex(/^\d{4}-\d{2}-\d{2}$/)
              .optional()
              .openapi({
                description:
                  "Caller's calendar date (YYYY-MM-DD). The invoice returns to overdue only when due_date is before it. Falls back to the server's UTC date when missing, invalid or more than one day from it.",
                example: '2027-01-15',
              }),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Payment reverted',
      content: { 'application/json': { schema: z.object({ success: z.boolean(), status: InvoiceStatusSchema.optional() }) } },
    },
    401: {
      description: 'Unauthorized',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    404: {
      description: 'Invoice not found',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
});

registry.registerPath({
  method: 'post',
  path: '/auth/forgot-password',
  tags: ['Auth'],
  operationId: 'forgotPassword',
  summary: 'Request password reset email',
  description: 'Public endpoint returning a neutral response regardless of whether the email exists.',
  request: {
    body: {
      content: { 'application/json': { schema: ForgotPasswordRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'Neutral confirmation response',
      content: { 'application/json': { schema: ForgotPasswordResponseSchema } },
    },
    400: {
      description: 'Invalid email format',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
});
