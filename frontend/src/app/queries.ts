import { useQuery } from "@tanstack/react-query";
import { useAuth } from "./auth";
import { api } from "../lib/api";
export function useApiQuery<T>(
  key: unknown[],
  path: string,
  options: { enabled?: boolean; refetchInterval?: number } = {},
) {
  const { user } = useAuth();
  return useQuery<T>({
    queryKey: [user?.id, ...key],
    queryFn: ({ signal }) => api<T>(path, { signal }),
    enabled: !!user && (options.enabled ?? true),
    refetchInterval: options.refetchInterval,
  });
}
