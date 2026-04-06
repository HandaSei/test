import { createContext, useContext, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient, getQueryFn } from "@/lib/queryClient";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ||
  (typeof window !== 'undefined' && (window as any).Capacitor?.isNativePlatform?.() ? 'https://leaflog.org' : '');
const AUTH_CACHE_KEY = "leaflog_auth_state";

function readCachedAuth(): AuthState | null | undefined {
  try {
    const raw = localStorage.getItem(AUTH_CACHE_KEY);
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

function saveCachedAuth(auth: AuthState | null) {
  try {
    if (auth) {
      localStorage.setItem(AUTH_CACHE_KEY, JSON.stringify(auth));
    } else {
      localStorage.removeItem(AUTH_CACHE_KEY);
    }
  } catch {}
}

async function attemptSteepinRestore(): Promise<boolean> {
  try {
    const deviceId = localStorage.getItem("leaflog_device_id");
    if (!deviceId) return false;
    const res = await fetch(`${API_BASE_URL}/api/auth/steepin-restore`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function fetchBootstrap() {
  try {
    const res = await fetch(`${API_BASE_URL}/api/bootstrap`, { credentials: "include" });
    if (!res.ok) {
      const cached = readCachedAuth();
      return cached ?? null;
    }
    const data = await res.json();

    if (data.auth && !data.auth.authenticated) {
      const cachedAuth = readCachedAuth();
      if (cachedAuth?.steepinMode) {
        saveCachedAuth(null);
        const restored = await attemptSteepinRestore();
        if (restored) {
          return fetchBootstrap();
        }
      }
    }

    if (data.employees !== undefined) {
      queryClient.setQueryData(["/api/employees"], data.employees);
      const activeEmps = data.employees.filter((e: any) => e.status === "active");
      queryClient.setQueryData(["/api/steepin/employees"], activeEmps);
    }
    if (data.roles !== undefined) {
      queryClient.setQueryData(["/api/roles"], data.roles);
    }
    if (data.breakPolicy !== undefined) {
      queryClient.setQueryData(["/api/settings/break-policy"], data.breakPolicy);
    }
    if (data.notificationCount !== undefined) {
      queryClient.setQueryData(["/api/notifications/unread-count"], { count: data.notificationCount });
    }
    if (data.steepinEntries) {
      for (const [empId, entries] of Object.entries(data.steepinEntries)) {
        queryClient.setQueryData(["/api/steepin/entries", empId], entries);
      }
    }
    if (data.steepinThemeSettings) {
      try {
        localStorage.setItem("leaflog_steepin_theme", JSON.stringify(data.steepinThemeSettings));
      } catch {}
    }
    const auth = data.auth ?? null;
    saveCachedAuth(auth);
    if (auth && !auth.steepinMode) {
      try { localStorage.removeItem("leaflog_steepin_auth"); } catch {}
    }
    return auth;
  } catch {
    const cached = readCachedAuth();
    return cached ?? null;
  }
}

interface AuthUser {
  id: number;
  username: string;
  role: string;
  employeeId: number | null;
  agencyName: string | null;
  email: string | null;
}

interface AuthState {
  authenticated: boolean;
  user: AuthUser | null;
  employee: any | null;
  steepinMode: boolean;
}

interface AuthContextType {
  user: AuthUser | null;
  employee: any | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isAdmin: boolean;
  isManager: boolean;
  isEmployee: boolean;
  isSteepIn: boolean;
  isShadowAccount: boolean;
  login: (username: string, password: string) => Promise<void>;
  loginSteepIn: (username: string, password: string) => Promise<void>;
  loginWithCode: (code: string) => Promise<void>;
  registerManager: (username: string, password: string, email: string, agencyName: string, country?: string) => Promise<any>;
  verifyEmail: (email: string, code: string) => Promise<void>;
  forgotPassword: (email: string) => Promise<void>;
  resetPassword: (email: string, code: string, newPassword: string) => Promise<void>;
  upgradeEmployee: (username: string, password: string, email: string) => Promise<any>;
  verifyEmployeeUpgrade: (email: string, code: string) => Promise<void>;
  logout: () => Promise<void>;
  exitSteepIn: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { data: authState, isLoading } = useQuery<AuthState | null>({
    queryKey: ["/api/auth/me"],
    queryFn: fetchBootstrap,
    staleTime: 30000,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const loginMutation = useMutation({
    mutationFn: async ({ username, password }: { username: string; password: string }) => {
      const res = await apiRequest("POST", "/api/auth/login", { username, password });
      return res.json();
    },
    onSuccess: (data) => {
      saveCachedAuth(null);
      if (data?.user) {
        const authState: AuthState = {
          authenticated: true,
          user: data.user,
          employee: data.employee || null,
          steepinMode: false,
        };
        queryClient.setQueryData(["/api/auth/me"], authState);
        saveCachedAuth(authState);
      }
    },
  });

  const steepinLoginMutation = useMutation({
    mutationFn: async ({ username, password }: { username: string; password: string }) => {
      const res = await apiRequest("POST", "/api/auth/steepin-login", { username, password });
      return res.json();
    },
    onSuccess: () => {
      saveCachedAuth(null);
      queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
    },
  });

  const codeMutation = useMutation({
    mutationFn: async (code: string) => {
      const res = await apiRequest("POST", "/api/auth/access-code", { code });
      return res.json();
    },
    onSuccess: () => {
      saveCachedAuth(null);
      queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
    },
  });

  const registerMutation = useMutation({
    mutationFn: async ({ username, password, email, agencyName, country }: { username: string; password: string; email: string; agencyName: string; country?: string }) => {
      const res = await apiRequest("POST", "/api/auth/register-manager", { username, password, email, agencyName, country });
      return res.json();
    },
  });

  const verifyEmailMutation = useMutation({
    mutationFn: async ({ email, code }: { email: string; code: string }) => {
      const res = await apiRequest("POST", "/api/auth/verify-email", { email, code });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
    },
  });

  const forgotPasswordMutation = useMutation({
    mutationFn: async (email: string) => {
      const res = await apiRequest("POST", "/api/auth/forgot-password", { email });
      return res.json();
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: async ({ email, code, newPassword }: { email: string; code: string; newPassword: string }) => {
      const res = await apiRequest("POST", "/api/auth/reset-password", { email, code, newPassword });
      return res.json();
    },
  });

  const upgradeEmployeeMutation = useMutation({
    mutationFn: async ({ username, password, email }: { username: string; password: string; email: string }) => {
      const res = await apiRequest("POST", "/api/auth/upgrade-employee", { username, password, email });
      return res.json();
    },
  });

  const verifyEmployeeUpgradeMutation = useMutation({
    mutationFn: async ({ email, code }: { email: string; code: string }) => {
      const res = await apiRequest("POST", "/api/auth/verify-employee-upgrade", { email, code });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
    },
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/auth/logout");
    },
    onSuccess: () => {
      saveCachedAuth(null);
      try { localStorage.removeItem("leaflog_steepin_auth"); } catch {}
      queryClient.clear();
      queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
    },
  });

  const exitSteepInMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/auth/steepin-exit");
    },
    onSuccess: () => {
      saveCachedAuth(null);
      try { localStorage.removeItem("leaflog_steepin_auth"); } catch {}
      queryClient.clear();
      queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
    },
  });

  const login = useCallback(async (username: string, password: string) => {
    await loginMutation.mutateAsync({ username, password });
  }, [loginMutation]);

  const loginSteepIn = useCallback(async (username: string, password: string) => {
    await steepinLoginMutation.mutateAsync({ username, password });
  }, [steepinLoginMutation]);

  const loginWithCode = useCallback(async (code: string) => {
    await codeMutation.mutateAsync(code);
  }, [codeMutation]);

  const registerManager = useCallback(async (username: string, password: string, email: string, agencyName: string, country?: string) => {
    return await registerMutation.mutateAsync({ username, password, email, agencyName, country });
  }, [registerMutation]);

  const verifyEmail = useCallback(async (email: string, code: string) => {
    await verifyEmailMutation.mutateAsync({ email, code });
  }, [verifyEmailMutation]);

  const forgotPassword = useCallback(async (email: string) => {
    return await forgotPasswordMutation.mutateAsync(email);
  }, [forgotPasswordMutation]);

  const resetPassword = useCallback(async (email: string, code: string, newPassword: string) => {
    await resetPasswordMutation.mutateAsync({ email, code, newPassword });
  }, [resetPasswordMutation]);

  const upgradeEmployee = useCallback(async (username: string, password: string, email: string) => {
    return await upgradeEmployeeMutation.mutateAsync({ username, password, email });
  }, [upgradeEmployeeMutation]);

  const verifyEmployeeUpgrade = useCallback(async (email: string, code: string) => {
    await verifyEmployeeUpgradeMutation.mutateAsync({ email, code });
  }, [verifyEmployeeUpgradeMutation]);

  const logout = useCallback(async () => {
    await logoutMutation.mutateAsync();
  }, [logoutMutation]);

  const exitSteepIn = useCallback(async () => {
    await exitSteepInMutation.mutateAsync();
  }, [exitSteepInMutation]);

  const user = authState?.authenticated ? authState.user : null;
  const isShadow = !!user && user.role === "employee" && user.username.startsWith("emp_");

  const value: AuthContextType = {
    user,
    employee: authState?.employee || null,
    isAuthenticated: !!authState?.authenticated,
    isLoading,
    isAdmin: user?.role === "admin",
    isManager: user?.role === "manager",
    isEmployee: user?.role === "employee",
    isSteepIn: !!authState?.steepinMode,
    isShadowAccount: isShadow,
    login,
    loginSteepIn,
    loginWithCode,
    registerManager,
    verifyEmail,
    forgotPassword,
    resetPassword,
    upgradeEmployee,
    verifyEmployeeUpgrade,
    logout,
    exitSteepIn,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
