import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { User } from '@/types';
import * as api from '@/utils/api';

interface AuthContextValue {
  user: User | null;
  status: 'loading' | 'ready' | 'offline';
  retry: () => void;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  /** Entra de novo com a senha nova: os outros aparelhos saem, este continua. */
  changePassword: (current: string, password: string) => Promise<void>;
  updateUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthContextValue['status']>('loading');

  const actions = useMemo(() => {
    function start(session: { token: string; user: User }) {
      queryClient.clear();
      api.setToken(session.token);
      setUser(session.user);
    }
    function logout() {
      api.setToken(null);
      setUser(null);
      queryClient.clear(); // nada de uma conta pode aparecer pra próxima
    }
    async function restore() {
      if (!api.getToken()) return setStatus('ready');
      setStatus('loading');
      try {
        setUser((await api.fetchMe()).user);
        setStatus('ready');
      } catch (e) {
        // só a recusa do servidor encerra a sessão; queda de rede não desloga ninguém
        const rejected = e instanceof api.ApiError && (e.status === 401 || e.status === 404);
        if (rejected) logout();
        setStatus(rejected ? 'ready' : 'offline');
      }
    }
    return {
      logout,
      retry: restore,
      updateUser: setUser,
      changePassword: async (current: string, password: string) => api.setToken((await api.changePassword(current, password)).token),
      login: async (email: string, password: string) => start(await api.login(email, password)),
      register: async (name: string, email: string, password: string) => start(await api.register(name, email, password)),
    };
  }, [queryClient]);

  useEffect(() => {
    api.setSessionExpiredHandler(actions.logout);
    actions.retry();
  }, [actions]);

  return <AuthContext.Provider value={{ user, status, ...actions }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth precisa estar dentro de <AuthProvider>');
  return ctx;
}

/** Pra telas que só existem com alguém logado. */
export function useUser(): User {
  const { user } = useAuth();
  if (!user) throw new Error('useUser usado fora da área logada');
  return user;
}
