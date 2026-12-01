import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { DEMO_MODE, repo, supabase } from './config';
import type { Profile, Role } from './models';

interface AuthCtx {
  user: Profile | null;
  loading: boolean;
  signIn(email: string, password: string): Promise<void>;
  signInDemo(profileId: string): Promise<void>;
  signOut(): Promise<void>;
  can(...roles: Role[]): boolean;
}

const Ctx = createContext<AuthCtx>(null as never);
const DEMO_KEY = 'csecp.demoUser';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (id: string | null) => {
    if (!id) return setUser(null);
    const p = await repo.getProfile(id).catch(() => undefined);
    setUser(p && p.active ? p : null);
  }, []);

  useEffect(() => {
    (async () => {
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        await loadProfile(data.session?.user.id ?? null);
        supabase.auth.onAuthStateChange((_e, session) => {
          loadProfile(session?.user.id ?? null);
        });
      } else {
        await loadProfile(sessionStorage.getItem(DEMO_KEY));
        repo.purgeExpiredTranscripts().catch(() => 0);
      }
      setLoading(false);
    })();
  }, [loadProfile]);

  const value: AuthCtx = {
    user,
    loading,
    async signIn(email, password) {
      if (!supabase) throw new Error('Autenticación no configurada');
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Correo o contraseña incorrectos' : error.message);
      await loadProfile(data.user.id);
      const p = await repo.getProfile(data.user.id);
      if (!p || !p.active) {
        await supabase.auth.signOut();
        throw new Error('Su cuenta no tiene un perfil activo. Contacte al administrador.');
      }
      await repo.audit({ id: p.id, name: p.name }, 'inicio_sesion', p.email);
    },
    async signInDemo(id) {
      if (!DEMO_MODE) throw new Error('No disponible');
      sessionStorage.setItem(DEMO_KEY, id);
      await loadProfile(id);
      const p = await repo.getProfile(id);
      if (p) await repo.audit({ id: p.id, name: p.name }, 'inicio_sesion', `${p.email} (demo)`);
    },
    async signOut() {
      if (user) await repo.audit({ id: user.id, name: user.name }, 'cierre_sesion', user.email).catch(() => {});
      if (supabase) await supabase.auth.signOut();
      sessionStorage.removeItem(DEMO_KEY);
      setUser(null);
    },
    can: (...roles) => !!user && roles.includes(user.role),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
