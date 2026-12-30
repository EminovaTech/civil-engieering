import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, setUnauthorizedHandler, token, type LoginResult, type Session } from '../api/client';

interface Auth {
  session: Session | undefined;
  loading: boolean;
  error: Error | null;
  /** True after "Sign out": the next account starts on its own home page. */
  signedOut: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [current, setCurrent] = useState(token.get);
  const [signedOut, setSignedOut] = useState(false);

  const forget = useCallback(() => {
    token.clear();
    setCurrent(null);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => setUnauthorizedHandler(forget), [forget]);

  const query = useQuery({ queryKey: ['session', current], queryFn: () => api<Session>('/session'), enabled: !!current });

  const signIn = async (email: string, password: string) => {
    const result = await api<LoginResult>('/auth/login', { method: 'POST', body: { email, password } });
    queryClient.clear();
    token.set(result.token);
    setSignedOut(false);
    setCurrent(result.token);
  };

  const signOut = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    setSignedOut(true);
    forget();
  };

  return (
    <AuthContext.Provider value={{ session: current ? query.data : undefined, loading: !!current && query.isPending, error: current ? query.error : null, signedOut, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside AuthProvider');
  return auth;
}
