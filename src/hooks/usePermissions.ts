/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback } from 'react';
import { DatabaseService } from '../lib/supabase/client';
import { Usuario, Rol, PermisoModulo } from '../types';

export function usePermissions() {
  const [currentUser, setCurrentUser] = useState<Usuario | null>(null);
  const [currentRol, setCurrentRol] = useState<Rol | null>(null);
  const [permisos, setPermisos] = useState<PermisoModulo[]>([]);
  const [loading, setLoading] = useState(true);

  const loadPermissions = useCallback(async () => {
    try {
      setLoading(true);
      const user = await DatabaseService.getCurrentUser();
      const roles = await DatabaseService.getRoles();
      const allPerms = await DatabaseService.getPermisosModulos();
      
      const userRol = roles.find(r => r.id === user.rol_id) || null;
      
      setCurrentUser(user);
      setCurrentRol(userRol);
      setPermisos(allPerms);
    } catch (error) {
      console.error('Error loading permissions:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPermissions();

    const handleAuthChange = () => {
      loadPermissions();
    };

    const handlePermisosChange = () => {
      loadPermissions();
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('chasis_auth_change', handleAuthChange);
      window.addEventListener('chasis_permisos_change', handlePermisosChange);
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('chasis_auth_change', handleAuthChange);
        window.removeEventListener('chasis_permisos_change', handlePermisosChange);
      }
    };
  }, [loadPermissions]);

  const getModuloPermisos = (moduloSlug: string): {
    can_read: boolean;
    can_create: boolean;
    can_update: boolean;
    can_delete: boolean;
  } => {
    // Si no está cargado o no hay rol
    if (!currentUser) {
      return { can_read: false, can_create: false, can_update: false, can_delete: false };
    }

    // El Administrador tiene permisos totales en todo el sistema por defecto
    if (currentUser.rol_id === 'rol-admin') {
      return { can_read: true, can_create: true, can_update: true, can_delete: true };
    }

    const perm = permisos.find(
      p => p.role_id === currentUser.rol_id && p.modulo_slug === moduloSlug
    );

    if (!perm) {
      // Si no hay registro explícito, denegar por seguridad
      return { can_read: false, can_create: false, can_update: false, can_delete: false };
    }

    return {
      can_read: perm.can_read,
      can_create: perm.can_create,
      can_update: perm.can_update,
      can_delete: perm.can_delete,
    };
  };

  const hasReadPermission = (moduloSlug: string) => getModuloPermisos(moduloSlug).can_read;
  const hasCreatePermission = (moduloSlug: string) => getModuloPermisos(moduloSlug).can_create;
  const hasUpdatePermission = (moduloSlug: string) => getModuloPermisos(moduloSlug).can_update;
  const hasDeletePermission = (moduloSlug: string) => getModuloPermisos(moduloSlug).can_delete;

  const isAdmin = currentUser?.rol_id === 'rol-admin';

  return {
    currentUser,
    currentRol,
    permisos,
    loading,
    isAdmin,
    hasReadPermission,
    hasCreatePermission,
    hasUpdatePermission,
    hasDeletePermission,
    getModuloPermisos,
    refresh: loadPermissions
  };
}
