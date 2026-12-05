import { useEffect, useState } from 'react';
import { api, errorMessage, STATIC_DEMO } from './api';

interface Result<T> {
  path: string;
  data?: T;
  error?: string;
}

export function useServiceData<T>(path: string) {
  const [result, setResult] = useState<Result<T>>();
  useEffect(() => {
    if (STATIC_DEMO) return;
    const controller = new AbortController();
    api<T>(path, { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setResult({ path, data });
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setResult({ path, error: errorMessage(error) });
    });
    return () => controller.abort();
  }, [path]);
  return result?.path === path ? result : undefined;
}
