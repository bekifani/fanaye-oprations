'use client';

import { useData } from './useData';

/** The signed-in user's permission keys (from the role and position matrix). Admins hold all of them. */
export function usePermissions() {
  const state = useData<{ keys: string[] }>('/permissions/me');
  const keys = new Set(state.data?.keys ?? []);
  return {
    loading: state.loading && !state.data,
    can: (key: string) => keys.has(key),
    reload: state.reload,
  };
}
