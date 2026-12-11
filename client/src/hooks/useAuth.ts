import { useQuery } from "@tanstack/react-query";
import type { User } from "@shared/schema";

// Session response type matching backend /api/auth/session endpoint
type SessionResponse = {
  isAuthenticated: boolean;
  user: User | null;
  authMethod: 'email' | 'replit_oauth' | null;
  viewingAs?: boolean;
};

export function useAuth() {
  const { data, isLoading } = useQuery<SessionResponse>({
    queryKey: ["/api/auth/session"],
    retry: false,
  });

  return {
    user: data?.user ?? null,
    isLoading,
    isAuthenticated: data?.isAuthenticated ?? false,
    authMethod: data?.authMethod ?? null,
    viewingAs: data?.viewingAs ?? false,
  };
}

