import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";

export function useAdminAuth() {
  const [, setLocation] = useLocation();
  const [isChecking, setIsChecking] = useState(true);

  const { data: session, isLoading, isFetching } = useQuery({
    queryKey: ["/api/admin/session"],
    retry: false,
    queryFn: async () => {
      const response = await fetch('/api/admin/session', { 
        credentials: 'include' 
      });
      if (!response.ok) throw new Error('Failed to check session');
      return response.json();
    },
  });

  useEffect(() => {
    // Wait for query to finish loading AND fetching before making decisions
    if (!isLoading && !isFetching) {
      if (!session?.isAuthenticated) {
        // Don't clear isChecking before redirect - keep it true to prevent UI flash
        // Component will unmount during redirect anyway
        setLocation("/admin/b3x/login");
      } else {
        // Only clear isChecking when user is authenticated
        setIsChecking(false);
      }
    }
  }, [session, isLoading, isFetching, setLocation]);

  return { isChecking: isChecking || isLoading || isFetching, session };
}

