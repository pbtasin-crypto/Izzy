import React, { createContext, useContext, useEffect, useState, useRef, useCallback } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, type Profile } from '@/lib/supabase';

type AuthState = {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
};

type AuthContextValue = AuthState & {
  refreshProfile: () => Promise<void>;
  setOnline: (online: boolean) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    session: null,
    profile: null,
    loading: true,
  });
  const profileRef = useRef<Profile | null>(null);
  profileRef.current = state.profile;

  const loadProfile = useCallback(async (userId: string): Promise<Profile | null> => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    if (error) {
      return null;
    }
    return data as Profile | null;
  }, []);

  const refreshProfile = useCallback(async () => {
    if (state.session?.user?.id) {
      const p = await loadProfile(state.session.user.id);
      setState((s) => ({ ...s, profile: p }));
    }
  }, [state.session?.user?.id, loadProfile]);

  const setOnline = useCallback(async (online: boolean) => {
    const uid = state.session?.user?.id;
    if (!uid) return;
    await supabase
      .from('profiles')
      .update({ is_online: online, last_seen_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('id', uid);
  }, [state.session?.user?.id]);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const session = data.session;
      if (session?.user?.id) {
        loadProfile(session.user.id).then((profile) => {
          if (!mounted) return;
          setState({ session, profile, loading: false });
        });
      } else {
        setState({ session: null, profile: null, loading: false });
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      (async () => {
        if (session?.user?.id) {
          const profile = await loadProfile(session.user.id);
          if (!mounted) return;
          setState({ session, profile, loading: false });
        } else {
          if (!mounted) return;
          setState({ session: null, profile: null, loading: false });
        }
      })();
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  // Presence: set online when app has a session, offline on unmount
  useEffect(() => {
    if (!state.session?.user?.id) return;
    setOnline(true);
    return () => {
      setOnline(false);
    };
  }, [state.session?.user?.id, setOnline]);

  const value: AuthContextValue = {
    ...state,
    refreshProfile,
    setOnline,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export type { User };
