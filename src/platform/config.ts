export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;

export const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

export const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

export const isDev = process.env.NODE_ENV === 'development';
export const isProd = process.env.NODE_ENV === 'production';

function validateEnv() {
  const errors: string[] = [];

  if (!supabaseUrl) {
    errors.push('NEXT_PUBLIC_SUPABASE_URL is required');
  }

  if (!supabaseAnonKey) {
    errors.push('NEXT_PUBLIC_SUPABASE_ANON_KEY is required');
  }

  if (errors.length > 0) {
    throw new Error(
      `Missing required environment variables:\n${errors.map(e => `  - ${e}`).join('\n')}\n\n` +
        `Please check your .env file or environment configuration.\n` +
        `See .env.example for required variables.`
    );
  }
}

if (typeof window !== 'undefined' || process.env.NODE_ENV !== 'test') {
  validateEnv();
}

export const config = {
  supabase: {
    url: supabaseUrl,
    anonKey: supabaseAnonKey,
    serviceRoleKey: supabaseServiceRoleKey,
  },
  app: {
    url: appUrl,
    isDev,
    isProd,
  },
} as const;
