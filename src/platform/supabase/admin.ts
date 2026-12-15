import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import { supabaseUrl, supabaseServiceRoleKey } from '../config';

export function createAdmin() {
  if (!supabaseServiceRoleKey) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY is required for admin operations.\n' +
        'This key should only be available server-side.'
    );
  }

  return createClient<Database>(supabaseUrl, supabaseServiceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
