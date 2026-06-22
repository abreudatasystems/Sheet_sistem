import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { googleSignIn, initAuth, logout } from '../lib/sheetsAuth';

interface UseSheetsAuthOptions {
  onLogout?: () => void;
}

export function useSheetsAuth({ onLogout }: UseSheetsAuthOptions = {}) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = initAuth(
      (currentUser, currentAccessToken) => {
        setUser(currentUser);
        setToken(currentAccessToken);
        setAuthError(null);
      },
      () => {
        setUser(null);
        setToken(null);
      },
    );

    return () => unsubscribe();
  }, []);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      await googleSignIn();
    } catch (err: any) {
      console.error(err);
      setAuthError('Falha no login com Google: ' + err.message);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    const isConfirmed = window.confirm('Deseja realmente sair e desconectar sua conta do Google Sheets?');
    if (!isConfirmed) return;

    try {
      await logout();
      setUser(null);
      setToken(null);
      onLogout?.();
    } catch (err) {
      console.error(err);
    }
  };

  return {
    user,
    token,
    isLoggingIn,
    authError,
    setAuthError,
    handleLogin,
    handleLogout,
  };
}
