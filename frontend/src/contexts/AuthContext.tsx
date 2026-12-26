import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';
import { Beneficiary, UserRole } from '../types';

export interface AuthUser {
  id: number;
  name: string;
  role: UserRole;
  ration_card_number?: string;
  phone_number?: string;
  username?: string;
  shop_id?: number | null;
}

interface AuthContextType {
  user: AuthUser | null;
  token: string | null;
  role: UserRole | null;
  loginBeneficiary: (beneficiary: Beneficiary, token: string) => void;
  loginAdmin: (adminUser: any, token: string) => void;
  quickDemoLogin: (selectedRole: 'beneficiary' | 'staff' | 'admin') => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(() => {
    try {
      const saved = localStorage.getItem('smart_ration_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [token, setToken] = useState<string | null>(() => {
    return localStorage.getItem('smart_ration_token');
  });

  const role: UserRole | null = user ? user.role : null;

  const persistSession = (authUser: AuthUser, tokenStr: string) => {
    setUser(authUser);
    setToken(tokenStr);
    localStorage.setItem('smart_ration_user', JSON.stringify(authUser));
    localStorage.setItem('smart_ration_token', tokenStr);
  };

  const loginBeneficiary = (beneficiary: Beneficiary, tokenStr: string) => {
    persistSession(
      {
        id: beneficiary.id,
        name: beneficiary.name,
        role: 'beneficiary',
        ration_card_number: beneficiary.ration_card_number,
        phone_number: beneficiary.phone_number,
        shop_id: beneficiary.home_shop_id,
      },
      tokenStr
    );
  };

  const loginAdmin = (adminUser: any, tokenStr: string) => {
    persistSession(
      {
        id: adminUser.id,
        name: adminUser.full_name,
        role: adminUser.role || 'staff',
        username: adminUser.username,
        shop_id: adminUser.shop_id,
      },
      tokenStr
    );
  };

  // Authenticates with the REAL backend API so all server-side RBAC/session checks work genuinely!
  const quickDemoLogin = async (selectedRole: 'beneficiary' | 'staff' | 'admin') => {
    if (selectedRole === 'beneficiary') {
      const res = await api.loginBeneficiary('TN04-2024-8931', '9876543210');
      loginBeneficiary(res.beneficiary, res.token);
    } else if (selectedRole === 'staff') {
      const res = await api.loginAdmin('staff1', 'Staff@123');
      loginAdmin(res.user, res.access_token);
    } else if (selectedRole === 'admin') {
      const res = await api.loginAdmin('admin', 'Admin@123');
      loginAdmin(res.user, res.access_token);
    }
  };

  const clearLocal = useCallback(() => {
    setUser(null);
    setToken(null);
    localStorage.removeItem('smart_ration_user');
    localStorage.removeItem('smart_ration_token');
  }, []);

  const logout = () => {
    if (token) {
      api.logoutServer().catch(() => {});
    }
    clearLocal();
  };

  useEffect(() => {
    const handler = () => clearLocal();
    window.addEventListener('smart-ration:unauthorized', handler);
    return () => window.removeEventListener('smart-ration:unauthorized', handler);
  }, [clearLocal]);

  return (
    <AuthContext.Provider
      value={{ user, token, role, loginBeneficiary, loginAdmin, quickDemoLogin, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
