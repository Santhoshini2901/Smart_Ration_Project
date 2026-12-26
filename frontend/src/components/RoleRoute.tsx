import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { UserRole } from '../types';

interface RoleRouteProps {
  allowedRoles: UserRole[];
  redirectTo?: string;
  children: React.ReactElement;
}

export const RoleRoute: React.FC<RoleRouteProps> = ({
  allowedRoles,
  redirectTo = '/admin/login',
  children,
}) => {
  const { user, role } = useAuth();
  const location = useLocation();

  if (!user || !role || !allowedRoles.includes(role)) {
    return <Navigate to={redirectTo} state={{ from: location.pathname }} replace />;
  }
  return children;
};
