import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { login as apiLogin, loginWithGoogle as apiLoginWithGoogle, setAuthToken } from '../services/api';

export type UserRole = 'CUSTOMER' | 'DRIVER' | 'ADMIN';

export type AuthUser = {
  id: string;
  name: string;
  phone: string;
  role: UserRole;
};

type AuthContextValue = {
  currentUser?: AuthUser;
  isAuthReady: boolean;
  loginAs: (role: UserRole) => Promise<AuthUser>;
  loginWithPassword: (username: string, password: string) => Promise<AuthUser>;
  loginWithGoogle: (idToken: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
};

const AUTH_STORAGE_KEY = 'tw-go-current-user-v1';
const JWT_STORAGE_KEY = 'tw-go-jwt-v1';

const demoUsers: Record<UserRole, AuthUser> = {
  CUSTOMER: { id: 'customer-demo', name: '示範乘客', phone: '0912345678', role: 'CUSTOMER' },
  DRIVER: { id: 'driver-demo', name: '示範司機', phone: '0987654321', role: 'DRIVER' },
  ADMIN: { id: 'admin-demo', name: '後台管理員', phone: '0900000000', role: 'ADMIN' },
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const isAuthUser = (value: unknown): value is AuthUser => {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const user = value as Partial<AuthUser>;
  return typeof user.id === 'string'
    && typeof user.name === 'string'
    && typeof user.phone === 'string'
    && (user.role === 'CUSTOMER' || user.role === 'DRIVER' || user.role === 'ADMIN');
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<AuthUser | undefined>();
  const [isAuthReady, setIsAuthReady] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const storedToken = await AsyncStorage.getItem(JWT_STORAGE_KEY);
        if (storedToken) {
          setAuthToken(storedToken);
        }

        const storedUser = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
        const parsedUser = storedUser ? JSON.parse(storedUser) : undefined;

        if (isAuthUser(parsedUser)) {
          setCurrentUser(parsedUser);
        }
      } catch (error) {
        console.warn('Failed to load current user', error);
      } finally {
        setIsAuthReady(true);
      }
    })();
  }, []);

  const loginAs = async (role: UserRole) => {
    const user = demoUsers[role];
    setCurrentUser(user);
    await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
    return user;
  };

  const persistAuthSession = async (token: string, user: AuthUser) => {
    await AsyncStorage.setItem(JWT_STORAGE_KEY, token);
    await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
    setCurrentUser(user);
  };

  const loginWithPassword = async (username: string, password: string) => {
    const result = await apiLogin(username, password);
    const user: AuthUser = {
      id: result.user.id,
      name: result.user.name,
      phone: result.user.phone ?? '',
      role: result.user.role,
    };
    await persistAuthSession(result.token, user);
    return user;
  };

  const loginWithGoogle = async (idToken: string) => {
    const result = await apiLoginWithGoogle(idToken);
    const user: AuthUser = {
      id: result.user.id,
      name: result.user.name,
      phone: result.user.phone ?? '',
      role: result.user.role,
    };
    await persistAuthSession(result.token, user);
    return user;
  };

  const logout = async () => {
    setCurrentUser(undefined);
    setAuthToken(undefined);
    await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
    await AsyncStorage.removeItem(JWT_STORAGE_KEY);
  };

  const value = useMemo(() => ({
    currentUser,
    isAuthReady,
    loginAs,
    loginWithPassword,
    loginWithGoogle,
    logout,
  }), [currentUser, isAuthReady]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }

  return context;
}