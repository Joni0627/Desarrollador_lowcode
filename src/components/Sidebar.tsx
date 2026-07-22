/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as React from 'react';
import { useState, useEffect } from 'react';
import { DatabaseService } from '../lib/supabase/client';
import { Modulo } from '../types';
import { usePermissions } from '../hooks/usePermissions';
import { DynamicIcon } from './DynamicIcon';
import { 
  Wrench, 
  ShieldCheck, 
  LayoutGrid, 
  Menu, 
  X, 
  ChevronRight, 
  Settings2,
  HardDrive
} from 'lucide-react';

interface SidebarProps {
  currentRoute: string;
  onNavigate: (route: string) => void;
}

export function Sidebar({ currentRoute, onNavigate }: SidebarProps) {
  const [modulos, setModulos] = useState<Modulo[]>([]);
  const { hasReadPermission, isAdmin, loading: permissionsLoading } = usePermissions();
  const [isOpenMobile, setIsOpenMobile] = useState(false);

  const fetchModulos = async () => {
    const data = await DatabaseService.getModulos();
    setModulos(data);
  };

  useEffect(() => {
    fetchModulos();

    // Recargar módulos si se guardan cambios en el builder
    const handleRefresh = () => fetchModulos();
    window.addEventListener('chasis_modulos_change', handleRefresh);
    window.addEventListener('chasis_permisos_change', handleRefresh);
    window.addEventListener('chasis_auth_change', handleRefresh);

    return () => {
      window.removeEventListener('chasis_modulos_change', handleRefresh);
      window.removeEventListener('chasis_permisos_change', handleRefresh);
      window.removeEventListener('chasis_auth_change', handleRefresh);
    };
  }, []);

  const handleLinkClick = (route: string) => {
    onNavigate(route);
    setIsOpenMobile(false);
  };

  // Filtrar módulos para los cuales el usuario tiene permiso de lectura
  const modulosAutorizados = modulos.filter(mod => hasReadPermission(mod.slug));

  const NavItem = ({ 
    route, 
    label, 
    icon, 
    badge,
    subtext 
  }: { 
    route: string; 
    label: string; 
    icon: string | React.ReactNode; 
    badge?: string;
    subtext?: string;
    key?: any;
  }) => {
    const isActive = currentRoute === route;
    return (
      <button
        onClick={() => handleLinkClick(route)}
        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition duration-150 cursor-pointer text-left ${
          isActive
            ? 'bg-slate-800 text-white font-semibold'
            : 'text-slate-400 hover:bg-slate-800 hover:text-white'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`shrink-0 ${isActive ? 'text-indigo-400' : 'text-slate-500'}`}>
            {typeof icon === 'string' ? (
              <DynamicIcon name={icon} size={18} />
            ) : (
              icon
            )}
          </div>
          <div className="min-w-0">
            <span className="block truncate text-xs leading-none mt-0.5">{label}</span>
            {subtext && <span className={`block text-[10px] font-normal leading-tight ${isActive ? 'text-slate-400' : 'text-slate-500'}`}>{subtext}</span>}
          </div>
        </div>
        {badge && (
          <span className={`text-[9px] px-1.5 py-0.5 rounded font-semibold whitespace-nowrap ${
            isActive ? 'bg-slate-700 text-slate-300' : 'bg-slate-950 text-slate-500'
          }`}>
            {badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <>
      {/* Hamburguesa Móvil */}
      <div className="md:hidden fixed bottom-4 right-4 z-50">
        <button
          onClick={() => setIsOpenMobile(!isOpenMobile)}
          className="bg-indigo-600 text-white p-3.5 rounded-full shadow-xl hover:bg-indigo-700 transition cursor-pointer"
        >
          {isOpenMobile ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {/* Contenedor Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-slate-900 border-r border-slate-800 flex flex-col transition-transform duration-300 transform md:translate-x-0 md:static shrink-0 ${
          isOpenMobile ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Encabezado Sidebar */}
        <div className="h-16 border-b border-slate-800 px-5 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-500 flex items-center justify-center text-white font-bold text-sm">
            L
          </div>
          <div>
            <h2 className="text-sm font-bold text-white leading-none">Chasis Consola</h2>
            <p className="text-[10px] text-indigo-400 font-semibold mt-0.5">Admin Low-Code v1.0</p>
          </div>
        </div>

        {/* Scrollable Navigation */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-6">
          
          {/* Sección de Configuración de Sistema (Solo Admins) */}
          {isAdmin && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-3 py-1">
                Herramientas Admin
              </p>
              <NavItem
                route="admin/builder"
                label="Constructor de Módulos"
                icon={<Wrench size={18} />}
                badge="Low-Code"
                subtext="Crea tablas, campos y RLS"
              />
              <NavItem
                route="admin/rbac"
                label="Matriz de Permisos"
                icon={<ShieldCheck size={18} />}
                badge="RBAC"
                subtext="Asigna roles y políticas"
              />
            </div>
          )}

          {/* Sección de Módulos de Negocio Dinámicos */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-3 py-1">
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                Módulos de Negocio
              </p>
              <span className="text-[10px] text-slate-500 font-semibold">
                {modulosAutorizados.length}
              </span>
            </div>
            
            {permissionsLoading ? (
              <div className="px-3 py-4 space-y-3">
                <div className="h-4 bg-slate-800 rounded animate-pulse w-3/4"></div>
                <div className="h-4 bg-slate-800 rounded animate-pulse w-5/6"></div>
              </div>
            ) : modulosAutorizados.length === 0 ? (
              <div className="px-3 py-4 text-center border border-dashed border-slate-800 rounded-lg bg-slate-950">
                <p className="text-xs text-slate-500">Ningún módulo disponible para tu rol actual.</p>
              </div>
            ) : (
              <div className="space-y-1">
                {modulosAutorizados.map((mod) => {
                  let badge = undefined;
                  let subtext = 'Módulo Estándar';
                  if (mod.tipo_navegacion === 'contenedor') {
                    badge = 'Grupo';
                    subtext = 'Dashboard secundario';
                  } else if (mod.tipo_navegacion === 'tabs') {
                    badge = 'Tabs';
                    subtext = 'Vistas agrupadas';
                  }
                  
                  return (
                    <NavItem
                      key={mod.slug}
                      route={`m/${mod.slug}`}
                      label={mod.nombre}
                      icon={mod.icono}
                      badge={badge}
                      subtext={subtext}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer Sidebar */}
        <div className="p-4 border-t border-slate-800 bg-slate-950">
          <div className="flex items-center gap-2.5 px-1">
            <div className="w-2.5 h-2.5 bg-emerald-500 rounded-full animate-pulse shrink-0"></div>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold text-slate-300 leading-none">Motor de Renderizado</p>
              <p className="text-[9px] text-slate-500 leading-tight truncate mt-0.5">Vistas dinámicas compiladas</p>
            </div>
          </div>
        </div>
      </aside>

      {/* Backdrop móvil */}
      {isOpenMobile && (
        <div
          onClick={() => setIsOpenMobile(false)}
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm md:hidden"
        ></div>
      )}
    </>
  );
}
