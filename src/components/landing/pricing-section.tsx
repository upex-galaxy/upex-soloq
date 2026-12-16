'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { Check, Minus, Sparkles, Crown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface PlanFeature {
  text: string;
  included: boolean;
  highlight?: boolean;
}

interface Plan {
  name: string;
  description: string;
  price: string;
  period: string;
  badge: string | null;
  popular: boolean;
  features: PlanFeature[];
  cta: string;
  href: string;
  footnote: string;
}

const plans: Plan[] = [
  {
    name: 'Gratis',
    description: 'Plan gratis disponible hoy con todo lo esencial para facturar',
    price: '$0',
    period: '/mes',
    badge: 'Disponible ahora',
    popular: false,
    features: [
      { text: 'Facturas ilimitadas', included: true },
      { text: 'Clientes ilimitados', included: true },
      { text: 'Dashboard de cobros', included: true },
      { text: 'Envío por email con PDF', included: true },
      { text: 'Template profesional', included: true },
      { text: 'Multi-moneda', included: true },
      { text: 'Templates premium (no incluido)', included: false },
      { text: 'Analytics avanzados (no incluido)', included: false },
      { text: 'Export CSV/Excel (no incluido)', included: false },
    ],
    cta: 'Comenzar gratis',
    href: '/signup',
    footnote: 'Sin tarjeta de crédito requerida',
  },
  {
    name: 'Pro',
    description: 'Funciones avanzadas planificadas para freelancers en crecimiento',
    price: '$9.99',
    period: '/mes',
    badge: 'Próximamente',
    popular: true,
    features: [
      { text: 'Todo lo incluido en el plan Gratis', included: true, highlight: true },
      { text: 'Templates premium personalizables', included: true },
      { text: 'Analytics avanzados de ingresos', included: true },
      { text: 'Export CSV y Excel', included: true },
      { text: 'Historial extendido de cobros', included: true },
      { text: 'Soporte prioritario en español', included: true },
    ],
    cta: 'Crear cuenta gratis',
    href: '/signup',
    footnote: 'Usa el plan Gratis hoy; suscripción Pro en preparación',
  },
];

export function PricingSection() {
  return (
    <section
      id="pricing"
      className="relative overflow-hidden bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 py-20 md:py-28"
    >
      <div className="container relative z-10">
        <motion.div
          className="mx-auto mb-14 max-w-2xl text-center"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4 }}
        >
          <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-sm font-medium text-white">
            <Sparkles className="h-4 w-4 text-amber-300" />
            Precios transparentes
          </div>
          <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl md:text-5xl">
            Un plan para{' '}
            <span className="bg-gradient-to-r from-blue-400 via-violet-400 to-purple-400 bg-clip-text text-transparent">
              cada etapa
            </span>
          </h2>
          <p className="mt-4 text-lg text-slate-200">
            Plan gratis disponible desde el primer día. Sin cargos ocultos ni tarjeta de crédito.
          </p>
        </motion.div>

        <div className="mx-auto grid max-w-4xl items-stretch gap-8 md:grid-cols-2">
          {plans.map(plan => (
            <div
              key={plan.name}
              className={cn(
                'relative flex flex-col rounded-3xl p-8 md:p-10',
                plan.popular
                  ? 'bg-white text-slate-900 shadow-2xl shadow-blue-500/20'
                  : 'border border-white/20 bg-slate-800/80 text-white'
              )}
            >
              {plan.badge && (
                <div className="mb-5 flex justify-center">
                  <div
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold whitespace-nowrap',
                      plan.popular
                        ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                        : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                    )}
                  >
                    {plan.popular && <Crown className="h-3.5 w-3.5" />}
                    {plan.badge}
                  </div>
                </div>
              )}

              <div className="mb-8 text-center">
                <h3 className="text-2xl font-bold">{plan.name}</h3>
                <p
                  className={cn(
                    'mt-2 text-sm',
                    plan.popular ? 'text-slate-600' : 'text-slate-200'
                  )}
                >
                  {plan.description}
                </p>

                <div className="mt-6 flex items-baseline justify-center gap-1">
                  <span className="text-5xl font-extrabold tracking-tight">{plan.price}</span>
                  <span
                    className={cn(
                      'text-lg font-medium',
                      plan.popular ? 'text-slate-600' : 'text-slate-200'
                    )}
                  >
                    {plan.period}
                  </span>
                </div>
              </div>

              <ul className="mb-8 flex-1 space-y-3.5">
                {plan.features.map(feature => (
                  <li key={feature.text} className="flex items-center gap-3 text-sm">
                    {feature.included ? (
                      <div
                        className={cn(
                          'flex h-5 w-5 shrink-0 items-center justify-center rounded-full',
                          feature.highlight
                            ? 'bg-gradient-to-br from-blue-600 to-violet-600'
                            : 'bg-emerald-600'
                        )}
                      >
                        <Check className="h-3 w-3 text-white" aria-hidden="true" />
                      </div>
                    ) : (
                      <div
                        className={cn(
                          'flex h-5 w-5 shrink-0 items-center justify-center rounded-full',
                          plan.popular ? 'bg-slate-200' : 'bg-white/15'
                        )}
                      >
                        <Minus
                          className={cn(
                            'h-3 w-3',
                            plan.popular ? 'text-slate-600' : 'text-slate-200'
                          )}
                          aria-hidden="true"
                        />
                      </div>
                    )}
                    <span
                      className={cn(
                        feature.highlight && 'font-semibold',
                        feature.included
                          ? plan.popular
                            ? 'text-slate-800'
                            : 'text-white'
                          : plan.popular
                            ? 'text-slate-600'
                            : 'text-slate-300'
                      )}
                    >
                      {feature.text}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="mt-auto pt-4">
                <Button
                  size="lg"
                  variant={plan.popular ? 'default' : 'outline'}
                  asChild
                  className={cn(
                    'min-h-12 h-12 w-full whitespace-nowrap text-base font-semibold',
                    plan.popular
                      ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white hover:from-blue-700 hover:to-violet-700'
                      : 'border-2 border-white/50 bg-white/10 text-white hover:border-white/80 hover:bg-white/20'
                  )}
                >
                  <Link href={plan.href}>{plan.cta}</Link>
                </Button>

                <p
                  className={cn(
                    'mt-3.5 text-center text-xs font-medium',
                    plan.popular ? 'text-slate-600' : 'text-slate-200'
                  )}
                >
                  {plan.footnote}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-14 flex flex-wrap items-center justify-center gap-8 text-sm text-slate-200">
          <span className="flex items-center gap-2">
            <Check className="h-4 w-4 text-emerald-400" />
            Datos encriptados
          </span>
          <span className="flex items-center gap-2">
            <Check className="h-4 w-4 text-emerald-400" />
            Sin contratos
          </span>
          <span className="flex items-center gap-2">
            <Check className="h-4 w-4 text-emerald-400" />
            Soporte en español
          </span>
        </div>
      </div>
    </section>
  );
}
