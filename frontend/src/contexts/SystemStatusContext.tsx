import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';
import { SystemStatus } from '../types';

interface SystemStatusContextType {
  status: SystemStatus | null;
  backendReachable: boolean;
  refreshStatus: () => void;
}

const SystemStatusContext = createContext<SystemStatusContextType | undefined>(undefined);

export const SystemStatusProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [backendReachable, setBackendReachable] = useState(true);

  const refreshStatus = () => {
    api
      .getSystemStatus()
      .then((res) => {
        setStatus(res);
        setBackendReachable(true);
      })
      .catch(() => {
        setBackendReachable(false);
      });
  };

  useEffect(() => {
    refreshStatus();
  }, []);

  return (
    <SystemStatusContext.Provider value={{ status, backendReachable, refreshStatus }}>
      {children}
    </SystemStatusContext.Provider>
  );
};

export const useSystemStatus = () => {
  const ctx = useContext(SystemStatusContext);
  if (!ctx) throw new Error('useSystemStatus must be used inside SystemStatusProvider');
  return ctx;
};
