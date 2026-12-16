import { z } from 'zod';

export const PAYMENT_NOTES_MAX_LENGTH = 500;

const MAX_UTC_OFFSET_MS = 14 * 60 * 60 * 1000;

export function getMaxPaymentDate(now: Date = new Date()): string {
  return new Date(now.getTime() + MAX_UTC_OFFSET_MS).toISOString().slice(0, 10);
}

export function getLocalToday(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function isRealDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function createPaymentDateSchema(getMaxDate: () => string = getMaxPaymentDate) {
  return z
    .string({ error: 'La fecha de pago es requerida' })
    .min(1, 'La fecha de pago es requerida')
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (YYYY-MM-DD)')
    .refine(isRealDate, 'Fecha inválida')
    .refine(value => value <= getMaxDate(), 'La fecha de pago no puede ser futura');
}

export const paymentDateSchema = createPaymentDateSchema();

export const paymentNotesSchema = z
  .string()
  .max(PAYMENT_NOTES_MAX_LENGTH, `Las notas no pueden superar ${PAYMENT_NOTES_MAX_LENGTH} caracteres`)
  .optional()
  .nullable();
