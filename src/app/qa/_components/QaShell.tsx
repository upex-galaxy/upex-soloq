import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowRight,
  BookOpen,
  Bug,
  Database,
  ExternalLink,
  FileCode2,
  KeyRound,
  Layers,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import { QA_CONFIG } from '../qa-config';
import { CopyButton } from './CopyButton';
import { QaEntry } from '@/components/auth/qa-entry';
import { Button } from '@/components/ui/button';

interface QaShellProps {
  buildSha: string;
  qaPracticeEnabled: boolean;
}

export function QaShell({ buildSha, qaPracticeEnabled }: QaShellProps) {
  const fullOpenApiUrl = `${QA_CONFIG.stagingUrl}${QA_CONFIG.openapiCanonicalPath}`;

  return (
    <div className="min-h-screen bg-background text-foreground" data-testid="qa-page">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1120px] items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" className="flex items-center gap-2 shrink-0">
              <Image
                src="/images/branding/logo-icon-only-transparent.png"
                alt="SoloQ"
                width={32}
                height={32}
                className="rounded-lg"
              />
              <span className="text-lg font-bold tracking-tight text-foreground">SoloQ</span>
            </Link>
            <span className="hidden text-border sm:inline">/</span>
            <span className="truncate text-sm font-medium text-muted-foreground">Guía QA</span>
          </div>

          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm" className="min-h-10 whitespace-nowrap">
              <Link href="/api-docu">API Docs</Link>
            </Button>
            <Button asChild size="sm" className="min-h-10 whitespace-nowrap">
              <Link href="/login">Iniciar sesión</Link>
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1120px] px-4 py-8 lg:py-10">
        <div className="mb-6 flex gap-2 overflow-x-auto pb-2 lg:hidden" aria-label="Índice de secciones">
          {QA_CONFIG.navSections.map(section => (
            <a
              key={section.id}
              href={`#${section.id}`}
              className="inline-flex min-h-10 shrink-0 items-center rounded-full border border-border bg-card px-3.5 text-xs font-medium text-foreground whitespace-nowrap transition-colors hover:bg-muted"
            >
              {section.label}
            </a>
          ))}
        </div>

        <div className="lg:grid lg:grid-cols-[224px_minmax(0,1fr)] lg:gap-8">
          <aside className="hidden lg:block">
            <nav
              aria-label="Secciones de la guía QA"
              className="sticky top-24 space-y-1 rounded-xl border border-border bg-card p-3"
            >
              <p className="px-2.5 pb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                En esta guía
              </p>
              {QA_CONFIG.navSections.map(section => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className="block rounded-lg px-2.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  {section.label}
                </a>
              ))}
            </nav>
          </aside>

          <main className="space-y-10 min-w-0">
            <section
              id="acceso"
              className="scroll-mt-24 rounded-2xl border border-border bg-card p-6 sm:p-8 space-y-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                  <BookOpen className="h-3.5 w-3.5" />
                  Guía de testabilidad comunitaria · {QA_CONFIG.projectKey}
                </span>
                <span
                  data-testid="qa-build-sha"
                  className="rounded-md border border-border bg-muted px-2.5 py-1 font-mono text-xs text-muted-foreground"
                >
                  Build: {buildSha}
                </span>
              </div>

              <div className="space-y-3">
                <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                  Probá SoloQ en staging
                </h1>
                <p className="max-w-2xl text-base leading-relaxed text-muted-foreground">
                  Todo lo que necesitas para probar la interfaz, la API OpenAPI y las consultas de
                  base de datos de SoloQ sin exponer contraseñas ni datos reales.
                </p>
              </div>

              <div className="rounded-xl border border-primary/20 bg-primary/5 p-5 space-y-4">
                <div className="space-y-1.5">
                  <h2 className="text-base font-semibold text-foreground">
                    Acceso seguro para pruebas en staging
                  </h2>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Los datos creados en staging son temporales y los correos de factura deben
                    enviarse únicamente a direcciones ficticias (<code>@example.invalid</code>). No
                    compartas contraseñas ni tokens en capturas o reportes.
                  </p>
                </div>

                {qaPracticeEnabled ? (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="sm:w-64">
                      <QaEntry label="Entrar a practicar" />
                    </div>
                    <Button
                      asChild
                      variant="outline"
                      className="min-h-11 h-11 whitespace-nowrap"
                    >
                      <Link href={QA_CONFIG.loginPath}>Ya tengo cuenta</Link>
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <Button asChild className="min-h-11 h-11 whitespace-nowrap">
                      <Link href={QA_CONFIG.loginPath}>
                        Ir a iniciar sesión
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                    <p className="text-xs text-muted-foreground">
                      El acceso temporal de un clic se habilita por entorno mediante{' '}
                      <code className="rounded bg-muted px-1 py-0.5">QA_PRACTICE_ENABLED</code>.
                      Mientras tanto, usa tu cuenta de pruebas o solicita acceso en{' '}
                      <strong>{QA_CONFIG.slackChannelName}</strong>.
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <KeyRound className="h-4 w-4 text-primary" />
                  Variables para automatización (KATA / CLI)
                </h3>
                <div className="divide-y divide-border rounded-xl border border-border bg-background">
                  {QA_CONFIG.kataEnvVars.map(item => (
                    <div
                      key={item.name}
                      className="flex flex-col gap-1 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-0.5">
                        <code className="break-all font-mono text-xs font-semibold text-foreground">
                          {item.name}
                        </code>
                        <p className="text-xs text-muted-foreground">{item.description}</p>
                      </div>
                      <span className="w-fit shrink-0 rounded bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {item.scope}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <section
              id="primer-ejercicio"
              className="scroll-mt-24 rounded-2xl border border-border bg-card p-6 sm:p-8 space-y-5"
            >
              <div className="space-y-1">
                <h2 className="text-2xl font-bold tracking-tight text-foreground">
                  Primer ejercicio guiado (5 minutos)
                </h2>
                <p className="text-sm text-muted-foreground">
                  Valida el flujo principal de facturación y el límite de autenticación de la API.
                  Deja envío de correo y pagos para pruebas aisladas con datos descartables.
                </p>
              </div>

              <ol className="space-y-3">
                {QA_CONFIG.firstExercise.map(step => (
                  <li
                    key={step.step}
                    className="rounded-xl border border-border bg-background p-4 space-y-2"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                        {step.step}
                      </span>
                      <h3 className="font-semibold text-foreground">{step.title}</h3>
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed">{step.action}</p>
                    <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-foreground">
                      <strong>Resultado esperado:</strong> {step.expected}
                    </p>
                  </li>
                ))}
              </ol>
            </section>

            <section
              id="api"
              className="scroll-mt-24 rounded-2xl border border-border bg-card p-6 sm:p-8 space-y-5"
            >
              <div className="space-y-1">
                <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
                  <FileCode2 className="h-5 w-5 text-primary" />
                  API y contrato OpenAPI
                </h2>
                <p className="text-sm text-muted-foreground">
                  La especificación OpenAPI 3.0.3 se genera desde los esquemas Zod y cubre las 19
                  operaciones de Clientes, Facturas y Auth.
                </p>
              </div>

              <div className="rounded-xl border border-border bg-background p-4 space-y-3">
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    URL canónica JSON
                  </p>
                  <code className="block break-all rounded bg-muted px-3 py-2 font-mono text-xs text-foreground">
                    {fullOpenApiUrl}
                  </code>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    asChild
                    size="sm"
                    className="min-h-10 whitespace-nowrap"
                    data-testid="qa-openapi-link"
                  >
                    <a
                      href={QA_CONFIG.openapiCanonicalPath}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink className="h-4 w-4" />
                      Abrir /api/openapi.json
                    </a>
                  </Button>
                  <CopyButton
                    value={fullOpenApiUrl}
                    label="Copiar URL JSON"
                    testId="qa-copy-openapi"
                  />
                  <Button asChild variant="outline" size="sm" className="min-h-10 whitespace-nowrap">
                    <Link href={QA_CONFIG.apiDocuPath}>Abrir visor /api-docu</Link>
                  </Button>
                  <Button asChild variant="ghost" size="sm" className="min-h-10 whitespace-nowrap">
                    <a href={QA_CONFIG.openapiLegacyPath} target="_blank" rel="noopener noreferrer">
                      Alias /api/openapi
                    </a>
                  </Button>
                </div>
              </div>
            </section>

            <section
              id="base-de-datos"
              className="scroll-mt-24 rounded-2xl border border-border bg-card p-6 sm:p-8 space-y-5"
            >
              <div className="space-y-1">
                <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
                  <Database className="h-5 w-5 text-primary" />
                  Base de datos y DBHub (solo lectura)
                </h2>
                <p className="text-sm text-muted-foreground">
                  Nunca guardamos cadenas de conexión ni contraseñas en el repositorio. Las pruebas
                  de UI en navegador no requieren credenciales de base de datos.
                </p>
              </div>

              <div
                className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-2"
                data-testid="qa-db-canvas"
              >
                <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  ¿Dónde obtener los datos de conexión autorizados?
                </p>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Consulta el <strong>{QA_CONFIG.slackCanvasSection}</strong> en Slack (
                  <code>{QA_CONFIG.slackChannelName}</code>) para obtener el host, puerto y
                  procedimiento de acceso con rol de solo lectura (<code>qa_*</code>).
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Plantilla de URI (reemplaza localmente, nunca commitees)
                </p>
                <code className="block break-all rounded-lg border border-border bg-muted px-3 py-2.5 font-mono text-xs text-foreground">
                  {QA_CONFIG.dbUriTemplate}
                </code>
              </div>

              <div className="divide-y divide-border rounded-xl border border-border bg-background">
                {QA_CONFIG.dbEnvVars.map(item => (
                  <div
                    key={item.name}
                    className="flex flex-col gap-1 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-0.5">
                      <code className="break-all font-mono text-xs font-semibold text-foreground">
                        {item.name}
                      </code>
                      <p className="text-xs text-muted-foreground">{item.description}</p>
                    </div>
                    <span className="w-fit shrink-0 rounded bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {item.scope}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section
              id="selectores"
              className="scroll-mt-24 rounded-2xl border border-border bg-card p-6 sm:p-8 space-y-5"
              data-testid="qa-testid-map"
            >
              <div className="space-y-1">
                <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
                  <Layers className="h-5 w-5 text-primary" />
                  Mapa de selectores data-testid
                </h2>
                <p className="text-sm text-muted-foreground">
                  Selectores estables disponibles para Playwright y automatización E2E.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {QA_CONFIG.selectorGroups.map(group => (
                  <div
                    key={group.area}
                    className="rounded-xl border border-border bg-background p-4 space-y-2.5"
                  >
                    <h3 className="text-sm font-semibold text-foreground">{group.area}</h3>
                    <div className="flex flex-wrap gap-1.5">
                      {group.selectors.map(selector => (
                        <code
                          key={selector}
                          className="rounded border border-border bg-muted px-2 py-0.5 font-mono text-xs text-foreground"
                        >
                          {selector}
                        </code>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section
              id="reporte"
              className="scroll-mt-24 rounded-2xl border border-border bg-card p-6 sm:p-8 space-y-6"
            >
              <div className="space-y-1">
                <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
                  <Wrench className="h-5 w-5 text-primary" />
                  Solución de problemas y reporte en Jira {QA_CONFIG.projectKey}
                </h2>
                <p className="text-sm text-muted-foreground">
                  Antes de abrir un defecto, revisa los casos comunes y adjunta evidencia
                  sanitizada (sin contraseñas, cookies ni tokens).
                </p>
              </div>

              <div className="divide-y divide-border rounded-xl border border-border bg-background">
                {QA_CONFIG.troubleshooting.map(item => (
                  <div key={item.symptom} className="p-4 space-y-1.5">
                    <h3 className="text-sm font-semibold text-foreground">{item.symptom}</h3>
                    <p className="text-xs text-muted-foreground">
                      <strong>Causa:</strong> {item.cause}
                    </p>
                    <p className="text-xs text-foreground">
                      <strong>Solución:</strong> {item.fix}
                    </p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-border bg-background p-5 space-y-4">
                <div className="space-y-1">
                  <h3 className="flex items-center gap-2 text-base font-semibold text-foreground">
                    <Bug className="h-4 w-4 text-primary" />
                    Reportar hallazgos en Jira ({QA_CONFIG.projectKey})
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    Incluye entorno (staging), SHA de build (<code>{buildSha}</code>), pasos de
                    reproducción, resultado esperado vs. actual y capturas sin secretos.
                  </p>
                </div>

                <Button
                  asChild
                  className="min-h-11 h-11 whitespace-nowrap"
                  data-testid="qa-jira-link"
                >
                  <a href={QA_CONFIG.jiraProjectUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-4 w-4" />
                    Abrir tablero Jira SQ
                  </a>
                </Button>
              </div>
            </section>
          </main>
        </div>
      </div>
    </div>
  );
}
