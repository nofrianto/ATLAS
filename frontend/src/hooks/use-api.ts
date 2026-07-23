"use client";

import useSWR, { type SWRConfiguration } from "swr";

import { apiFetch } from "@/lib/api";

export function useApi<T>(
  path: string | null,
  config?: SWRConfiguration<T>
) {
  return useSWR<T>(
    path,
    (key: string) => apiFetch<T>(key),
    {
      revalidateOnFocus: false,
      ...config,
    }
  );
}
