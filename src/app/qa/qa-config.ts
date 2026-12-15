export interface QaNavSection {
  id: string;
  label: string;
}

export interface QaExerciseStep {
  step: number;
  title: string;
  action: string;
  expected: string;
}

export interface QaEnvVarDoc {
  name: string;
  scope: string;
  description: string;
}

export interface QaSelectorGroup {
  area: string;
  selectors: string[];
}

export interface QaTroubleshootingItem {
  symptom: string;
  cause: string;
  fix: string;
}

export const QA_CONFIG = {
  projectName: 'SoloQ',
  projectKey: 'SQ',
  stagingUrl: 'https://staging-upexsoloq.vercel.app',
  openapiCanonicalPath: '/api/openapi.json',
  openapiLegacyPath: '/api/openapi',
  apiDocuPath: '/api-docu',
  loginPath: '/login',
  jiraProjectUrl: 'https://upexguild1.atlassian.net/issues/?jql=project%20%3D%20SQ',
  slackChannelName: '#gremio-proyectos',
  slackCanvasSection: 'Canvas de #gremio-proyectos (sección SoloQ · SQ)',
  dbUriTemplate:
    'postgresql://<qa_role>:<encoded_password>@<host>:<port>/<database>?sslmode=verify-full',
  navSections: [
    { id: 'acceso', label: 'Acceso y práctica' },
    { id: 'primer-ejercicio', label: 'Primer ejercicio' },
    { id: 'api', label: 'API y OpenAPI' },
    { id: 'base-de-datos', label: 'Base de datos (DBHub)' },
    { id: 'selectores', label: 'Mapa data-testid' },
    { id: 'reporte', label: 'Reportar en Jira SQ' },
  ] satisfies QaNavSection[],
  firstExercise: [
    {
      step: 1,
      title: 'Crear un cliente ficticio',
      action:
        'Desde Clientes, crea un cliente con datos sintéticos (ej. "Estudio Prueba QA" y correo terminado en @example.invalid).',
      expected: 'El cliente aparece en la lista y persiste tras recargar la página.',
    },
    {
      step: 2,
      title: 'Crear un borrador de factura',
      action:
        'Abre Facturas, selecciona el cliente recién creado y agrega 1 línea con cantidad 2 y precio unitario 50, sin impuestos ni descuentos.',
      expected: 'El subtotal y total calculados muestran 100.00.',
    },
    {
      step: 3,
      title: 'Verificar persistencia',
      action: 'Guarda el borrador y refresca el navegador (F5 / Cmd+R).',
      expected: 'El borrador permanece listado con el mismo cliente y total 100.00.',
    },
    {
      step: 4,
      title: 'Comprobar la API con y sin sesión',
      action:
        'En la misma sesión autenticada consulta GET /api/clients (200 JSON). Luego prueba GET /api/clients en una ventana incógnito sin sesión.',
      expected: 'Con sesión devuelve tu lista paginada (200); sin sesión devuelve 401 Unauthorized.',
    },
  ] satisfies QaExerciseStep[],
  kataEnvVars: [
    {
      name: 'TEST_ENV',
      scope: 'qa/.env',
      description: 'Entorno objetivo para KATA (usar staging).',
    },
    {
      name: 'STAGING_USER_EMAIL / STAGING_USER_PASSWORD',
      scope: 'qa/.env (privado)',
      description: 'Credenciales de la cuenta dedicada de automatización KATA en staging.',
    },
    {
      name: 'QA_E2E_USER_EMAIL / QA_E2E_USER_PASSWORD',
      scope: '.env (raíz)',
      description: 'Slots independientes usados por herramientas de raíz; no se mapean solos a KATA.',
    },
    {
      name: 'OPENAPI_SPEC_PATH',
      scope: 'CLI / KATA',
      description: 'Ruta o URL de la especificación OpenAPI (/api/openapi.json).',
    },
  ] satisfies QaEnvVarDoc[],
  dbEnvVars: [
    {
      name: 'POSTGRES_HOST / POSTGRES_DATABASE',
      scope: 'DBHub / psql',
      description: 'Host y base de datos del proyecto de staging (ver Canvas de #gremio-proyectos).',
    },
    {
      name: 'POSTGRES_USER / POSTGRES_PASSWORD',
      scope: 'DBHub / psql',
      description: 'Rol dedicado de solo lectura (qa_*) y contraseña obtenida por canal privado.',
    },
    {
      name: 'POSTGRES_URL / POSTGRES_URL_NON_POOLING',
      scope: 'Conexión URI',
      description: 'URI pooled o directa autorizada con TLS (sslmode=verify-full o require).',
    },
    {
      name: 'DBHUB_* (qa/dbhub.example.toml)',
      scope: 'MCP DBHub',
      description: 'Campos host, port, database, user, password y sslmode en tu dbhub.toml local.',
    },
  ] satisfies QaEnvVarDoc[],
  selectorGroups: [
    {
      area: 'Login',
      selectors: [
        'login-email-input',
        'login-password-input',
        'login-submit-button',
        'login-error',
        'reset-success-message',
      ],
    },
    {
      area: 'Dashboard',
      selectors: [
        'dashboard-page',
        'dashboard-summary-cards',
        'pending-total-amount',
        'overdue-count',
        'paid-this-month-card',
      ],
    },
    {
      area: 'Clientes',
      selectors: ['clients-empty-state', 'clients-add-first', 'clients-clear-search'],
    },
    {
      area: 'Facturas',
      selectors: [
        'invoices-page',
        'create-invoice-button',
        'status-filter-tabs',
        'invoice-search-input',
        'invoice-empty-state',
        'invoice-no-results-state',
        'invoice-list-error',
        'invoice-list-retry',
        'create-first-invoice-button',
      ],
    },
    {
      area: 'Configuración',
      selectors: ['settingsPage', 'settings_tabs', 'tab_profile', 'tab_contact', 'tab_tax', 'tab_payment'],
    },
    {
      area: 'Guía QA y API',
      selectors: [
        'qa-page',
        'qa-build-sha',
        'qa-practice-login',
        'qa-session-status',
        'qa-openapi-link',
        'qa-copy-openapi',
        'qa-db-canvas',
        'qa-testid-map',
        'qa-jira-link',
        'api-viewer-fallback',
      ],
    },
  ] satisfies QaSelectorGroup[],
  troubleshooting: [
    {
      symptom: '401 Unauthorized al llamar /api/clients o /api/invoices',
      cause: 'Falta la cookie de sesión SSR o el encabezado Authorization: Bearer <JWT> expiró (1 hora).',
      fix: 'Inicia sesión de nuevo en /login o renueva el access_token antes de repetir la petición.',
    },
    {
      symptom: 'Sesión de práctica expirada o sin datos',
      cause: 'Los usuarios temporales de práctica tienen vigencia limitada y datos sintéticos aislados.',
      fix: 'Cierra sesión y vuelve a iniciar una sesión de práctica limpia desde /qa o /login.',
    },
    {
      symptom: 'El visor externo de /api-docu tarda o falla',
      cause: 'Bloqueo de CDN o red lenta en el navegador.',
      fix: 'Usa la lista integrada de respaldo en /api-docu o descarga directamente /api/openapi.json.',
    },
    {
      symptom: 'Error de TLS al conectar DBHub o psql',
      cause: 'Falta sslmode o el certificado CA no coincide con el host de staging.',
      fix: 'Verifica host, puerto y sslmode en el Canvas de #gremio-proyectos y usa el rol qa_* de solo lectura.',
    },
  ] satisfies QaTroubleshootingItem[],
} as const;
