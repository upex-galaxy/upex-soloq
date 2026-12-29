'use client';

import { useSubscription } from './use-subscription';
import { getProGate, resolvePlanState, type PlanState, type ProGate } from '@/lib/pro-gate';

interface UsePlanStateResult {
  state: PlanState;
  gate: ProGate;
  retry: () => void;
  isRetrying: boolean;
}

export function usePlanState(): UsePlanStateResult {
  const query = useSubscription();
  const state = resolvePlanState({ subscription: query.data, isError: query.isError });
  return {
    state,
    gate: getProGate(state),
    retry: () => void query.refetch(),
    isRetrying: query.isFetching,
  };
}
