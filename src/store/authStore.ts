import { create } from 'zustand';
import { supabase } from '../lib/supabaseClient';

export interface User {
  id: string;
  email: string;
  username: string | null;
  avatar_url: string | null;
}

interface AuthStore {
  user: User | null;
  isLoading: boolean;
  error: string | null;
  
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string, username?: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (data: { username?: string; avatar_url?: string }) => Promise<void>;
  loadUser: () => Promise<void>;
}

export const useAuthStore = create<AuthStore>((set) => ({
  user: null,
  isLoading: true,
  error: null,
  
  login: async (email: string, password: string) => {
    set({ isLoading: true, error: null });
    
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    });
    
    if (error) {
      set({ error: error.message, isLoading: false });
      throw new Error(error.message);
    }
    
    if (data.user) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('username, avatar_url')
        .eq('id', data.user.id)
        .single();
      
      set({
        user: {
          id: data.user.id,
          email: data.user.email || '',
          username: profile?.username || data.user.email?.split('@')[0] || null,
          avatar_url: profile?.avatar_url || null
        },
        isLoading: false,
        error: null
      });
    }
  },
  
  signup: async (email: string, password: string, username?: string) => {
    set({ isLoading: true, error: null });
    
    const { data, error } = await supabase.auth.signUp({
      email,
      password
    });
    
    if (error) {
      set({ error: error.message, isLoading: false });
      throw new Error(error.message);
    }
    
    if (data.user) {
      await supabase.from('profiles').upsert({
        id: data.user.id,
        email: data.user.email,
        username: username || data.user.email?.split('@')[0]
      });
      
      set({
        user: {
          id: data.user.id,
          email: data.user.email || '',
          username: username || data.user.email?.split('@')[0] || null,
          avatar_url: null
        },
        isLoading: false,
        error: null
      });
    }
  },
  
  logout: async () => {
    await supabase.auth.signOut();
    set({ user: null, isLoading: false, error: null });
  },
  
  updateUser: async (data: { username?: string; avatar_url?: string }) => {
    set({ isLoading: true, error: null });
    
    const { error } = await supabase
      .from('profiles')
      .update(data)
      .eq('id', supabase.auth.getUser().then(res => res.data.user?.id || ''));
    
    if (error) {
      set({ error: error.message, isLoading: false });
      throw new Error(error.message);
    }
    
    set((state) => ({
      user: state.user ? { ...state.user, ...data } : null,
      isLoading: false,
      error: null
    }));
  },
  
  loadUser: async () => {
    set({ isLoading: true });
    
    const { data: authData } = await supabase.auth.getUser();
    
    if (authData.user) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('username, avatar_url')
        .eq('id', authData.user.id)
        .single();
      
      set({
        user: {
          id: authData.user.id,
          email: authData.user.email || '',
          username: profile?.username || authData.user.email?.split('@')[0] || null,
          avatar_url: profile?.avatar_url || null
        },
        isLoading: false,
        error: null
      });
    } else {
      set({ user: null, isLoading: false, error: null });
    }
  }
}));