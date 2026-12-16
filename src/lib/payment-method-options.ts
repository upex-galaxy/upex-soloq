export interface PaymentMethodOption {
  value: string;
  label: string;
}

export interface ConfiguredPaymentMethodInput {
  type: string;
  label: string;
}

export const CANONICAL_PAYMENT_METHODS: readonly PaymentMethodOption[] = [
  { value: 'bank_transfer', label: 'Transferencia Bancaria' },
  { value: 'paypal', label: 'PayPal' },
  { value: 'mercado_pago', label: 'Mercado Pago' },
  { value: 'cash', label: 'Efectivo' },
  { value: 'other', label: 'Otro' },
];

export interface PaymentMethodOptions {
  configured: PaymentMethodOption[];
  others: PaymentMethodOption[];
}

export function buildPaymentMethodOptions(
  configuredMethods?: readonly ConfiguredPaymentMethodInput[]
): PaymentMethodOptions {
  const canonicalValues = new Set(CANONICAL_PAYMENT_METHODS.map(m => m.value));
  const seen = new Set<string>();
  const configured: PaymentMethodOption[] = [];

  for (const method of configuredMethods ?? []) {
    if (!canonicalValues.has(method.type) || seen.has(method.type)) continue;
    seen.add(method.type);
    configured.push({ value: method.type, label: method.label });
  }

  const others = CANONICAL_PAYMENT_METHODS.filter(m => !seen.has(m.value));
  return { configured, others };
}
