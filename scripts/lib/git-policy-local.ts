export interface LocalStrategy {
  slug: string
  copy: Record<'en' | 'es', [label: string, day: string]>
  ephemeral_pattern: string | null
}

export const LOCAL_STRATEGIES: LocalStrategy[] = [];
