import { useState } from 'react';
import { signInWithPopup, GoogleAuthProvider, signOut } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { logger } from '../lib/logger';
import { useAuth } from './useAuth';

export function useSheetsAuth() {
  const { user } = useAuth();
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const provider = new GoogleAuthProvider();
      // No extra scopes needed for Firestore
      await signInWithPopup(auth, provider);
    } catch (err: any) {
      logger.error('Erro de autenticação', err);
      setAuthError('Falha no login com Google: ' + err.message);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    const isConfirmed = window.confirm('Deseja realmente sair?');
    if (!isConfirmed) return;

    try {
      await signOut(auth);
    } catch (err) {
      logger.error('Erro de autenticação', err);
    }
  };

  return {
    user,
    token: user?.uid, // Using uid as a mock token for backward compatibility in some places, though we'll refactor most of it out
    isLoggingIn,
    authError,
    setAuthError,
    handleLogin,
    handleLogout,
  };
}
