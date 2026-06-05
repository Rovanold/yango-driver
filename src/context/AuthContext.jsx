import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../services/firebase';
import { login, register, logout, getUserProfile } from '../services/auth';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser]       = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Fallback de sécurité : si Firebase Auth lui-même ne répond pas (AsyncStorage bloqué)
    const fallback = setTimeout(() => setLoading(false), 12000);

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      clearTimeout(fallback);
      try {
        if (firebaseUser) {
          // getUserProfile gère son propre timeout + cache en interne
          const profile = await getUserProfile(firebaseUser.uid);
          setUser(profile);
        } else {
          setUser(null);
        }
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    });

    return () => { clearTimeout(fallback); unsubscribe(); };
  }, []);

  const signIn = async (email, password) => {
    const profile = await login(email, password);
    setUser(profile);
    return profile;
  };

  const signUp = async (name, email, password, role, phone) => {
    await register(name, email, password, role, phone);
    const profile = await getUserProfile(auth.currentUser.uid);
    setUser(profile);
    return profile;
  };

  const signOut = async () => {
    await logout();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signUp, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans AuthProvider');
  return ctx;
};
