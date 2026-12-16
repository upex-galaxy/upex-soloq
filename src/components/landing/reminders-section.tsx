'use client';

import Link from 'next/link';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, FileText, Mail, Shield } from 'lucide-react';
import { Button } from '@/components/ui/button';

const workflowHighlights = [
  {
    icon: FileText,
    text: 'Genera facturas con PDF listo para compartir con tu cliente',
  },
  {
    icon: Mail,
    text: 'Envía por email directamente desde tu panel de facturación',
  },
  {
    icon: CheckCircle2,
    text: 'Registra pagos recibidos y controla facturas vencidas al instante',
  },
  {
    icon: Shield,
    text: 'Historial claro por cliente para dar seguimiento sin perder detalles',
  },
];

export function RemindersSection() {
  return (
    <section className="relative overflow-hidden py-20 md:py-28">
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-background via-violet-50/30 to-background dark:via-violet-950/20" />

      <div className="container">
        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <motion.div
            className="relative order-2 lg:order-1"
            initial={{ opacity: 0, x: -24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.45 }}
          >
            <div className="relative overflow-hidden rounded-2xl border border-border/50 shadow-xl">
              <Image
                src="/images/landing/invoice-sending-illustration.png"
                alt="Envío de facturas y seguimiento de cobros en SoloQ"
                width={1264}
                height={848}
                className="h-auto w-full"
                quality={85}
              />
            </div>
          </motion.div>

          <motion.div
            className="order-1 lg:order-2"
            initial={{ opacity: 0, x: 24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.45 }}
          >
            <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-primary/10 px-4 py-1.5 text-sm font-medium text-primary">
              Seguimiento de cobros
            </div>

            <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl md:text-5xl">
              Envía y cobra{' '}
              <span className="bg-gradient-to-r from-violet-600 to-purple-600 bg-clip-text text-transparent dark:from-violet-400 dark:to-purple-400">
                sin fricción
              </span>
            </h2>

            <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
              Centraliza el envío de cada factura y mantén visibilidad sobre qué cobros siguen
              pendientes o vencidos desde tu dashboard.
            </p>

            <ul className="mt-7 space-y-4">
              {workflowHighlights.map(item => (
                <li key={item.text} className="flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                    <item.icon className="h-4 w-4 text-primary" />
                  </div>
                  <span className="mt-0.5 text-foreground">{item.text}</span>
                </li>
              ))}
            </ul>

            <div className="mt-8">
              <Button
                size="lg"
                asChild
                className="min-h-12 h-12 whitespace-nowrap px-6 text-base font-semibold"
              >
                <Link href="/signup">
                  Comenzar gratis
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
