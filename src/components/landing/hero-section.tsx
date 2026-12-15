'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, BookOpen, Calendar, CheckCircle2, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function HeroSection() {
  return (
    <section className="relative overflow-hidden border-b border-border/50">
      <div className="absolute inset-0 -z-20 bg-gradient-to-br from-blue-50/80 via-background to-violet-50/60 dark:from-slate-950 dark:via-background dark:to-blue-950/40" />

      <div className="container relative py-12 md:py-16 lg:py-20">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <motion.div
            className="space-y-6 text-left lg:col-span-6"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3.5 py-1.5 text-xs font-semibold text-primary whitespace-nowrap">
              <FileText className="h-3.5 w-3.5 shrink-0" />
              Facturación para freelancers
            </div>

            <h1 className="text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl lg:text-6xl">
              Factura en 2 minutos.{' '}
              <span className="bg-gradient-to-r from-blue-600 via-violet-600 to-purple-600 bg-clip-text text-transparent dark:from-blue-400 dark:via-violet-400 dark:to-purple-400">
                Cobra a tiempo.
              </span>
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              Crea facturas profesionales en PDF, organiza tus clientes y registra cobros desde un
              solo lugar. <span className="font-semibold text-foreground">Plan gratis disponible</span>.
            </p>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button
                size="lg"
                asChild
                className="min-h-12 h-12 px-6 text-base font-semibold whitespace-nowrap shadow-lg shadow-primary/20"
              >
                <Link href="/signup">
                  Comenzar gratis
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button
                size="lg"
                variant="outline"
                asChild
                className="min-h-12 h-12 px-6 text-base font-medium whitespace-nowrap"
              >
                <Link href="/qa">
                  <BookOpen className="h-4 w-4" />
                  Guía QA y staging
                </Link>
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                Sin tarjeta de crédito
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                Facturas en PDF
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                Multi-moneda
              </span>
            </div>
          </motion.div>

          <motion.div
            className="lg:col-span-6"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.1 }}
          >
            <div
              className="rounded-2xl border border-border bg-card p-5 shadow-xl sm:p-6"
              aria-label="Ejemplo de factura generada en SoloQ"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Factura de ejemplo
                  </p>
                  <p className="mt-1 font-mono text-lg font-bold text-foreground">INV-2026-0042</p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                  Enviada
                </span>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg bg-muted/60 p-3">
                  <p className="text-xs text-muted-foreground">Cliente</p>
                  <p className="mt-0.5 text-sm font-semibold text-foreground">Norte Digital S.A.</p>
                  <p className="text-xs text-muted-foreground">cliente@nortedigital.example</p>
                </div>
                <div className="rounded-lg bg-muted/60 p-3">
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Calendar className="h-3.5 w-3.5" />
                    Vencimiento
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-foreground">28 Dic 2026</p>
                  <p className="text-xs text-muted-foreground">Moneda: USD</p>
                </div>
              </div>

              <div className="mt-4 divide-y divide-border rounded-lg border border-border">
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                  <div>
                    <p className="font-medium text-foreground">Diseño de interfaz y prototipo</p>
                    <p className="text-xs text-muted-foreground">2 × $450.00</p>
                  </div>
                  <span className="font-mono font-semibold text-foreground">$900.00</span>
                </div>
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                  <div>
                    <p className="font-medium text-foreground">Implementación y QA</p>
                    <p className="text-xs text-muted-foreground">1 × $350.00</p>
                  </div>
                  <span className="font-mono font-semibold text-foreground">$350.00</span>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
                <div>
                  <p className="text-xs text-muted-foreground">Total a cobrar</p>
                  <p className="text-2xl font-extrabold tracking-tight text-foreground">
                    $1,250.00 <span className="text-sm font-medium text-muted-foreground">USD</span>
                  </p>
                </div>
                <Link
                  href="/login"
                  className="inline-flex min-h-10 items-center gap-1 rounded-md border border-border bg-background px-3.5 text-sm font-medium text-foreground whitespace-nowrap transition-colors hover:bg-muted"
                >
                  Probar ahora
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
