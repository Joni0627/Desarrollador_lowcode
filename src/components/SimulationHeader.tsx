/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { DatabaseService } from '../lib/supabase/client';
import { Usuario, Rol } from '../types';
import { Shield, RefreshCw, Layers, Cpu, HelpCircle, HardDrive, CheckCircle2, ChevronDown, Check } from 'lucide-react';

export function SimulationHeader() {
  const [users, setUsers] = useState<Usuario[]>([]);
  const [roles, setRoles] = useState<Rol[]>([]);
  const [activeUser, setActiveUser] = useState<Usuario | null>(null);
  const [isSupabase, setIsSupabase] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      const u = await DatabaseService.getUsuarios();
      const r = await DatabaseService.getRoles();
      const active = await DatabaseService.getCurrentUser();
      
      setUsers(u);
      setRoles(r);
      setActiveUser(active);
      setIsSupabase(DatabaseService.isSupabaseConfigured());
    };

    loadData();

    const handleAuthChange = () => {
      DatabaseService.getCurrentUser().then(setActiveUser);
    };

    window.addEventListener('chasis_auth_change', handleAuthChange);
    return () => {
      window.removeEventListener('chasis_auth_change', handleAuthChange);
    };
  }, []);

  const handleUserChange = async (user: Usuario) => {
    await DatabaseService.setCurrentUser(user);
    setShowDropdown(false);
  };

  const handleReset = () => {
    if (confirm('¿Estás seguro de restablecer la base de datos a sus valores predeterminados? Se perderán los módulos creados manualmente.')) {
      DatabaseService.resetSimulationToDefault();
    }
  };

  const getRolName = (rolId: string) => {
    return roles.find(r => r.id === rolId)?.nombre || 'Sin Rol';
  };

  if (!activeUser) return null;

  return (
    <header className="bg-slate-900 text-white px-6 py-3 flex flex-col sm:flex-row items-center justify-between gap-4 border-b border-slate-800 shadow-md">
      {/* Logotipo o Titulo */}
      <div className="flex items-center gap-3">
        <div className="bg-indigo-600 text-white p-2 rounded-lg shadow-sm">
          <Layers size={22} className="animate-pulse" />
        </div>
        <div>
          <h1 className="font-bold text-lg leading-tight tracking-wide">
            CHASIS <span className="text-indigo-400">LOW-CODE</span>
          </h1>
          <p className="text-xs text-slate-400">Panel Administrativo de Módulos Dinámicos</p>
        </div>
      </div>

      {/* Info de Base de Datos y Roles */}
      <div className="flex flex-wrap items-center gap-4 text-sm w-full sm:w-auto justify-end">
        {/* Badge de Base de Datos */}
        <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border ${
          isSupabase 
            ? 'bg-emerald-950/40 text-emerald-300 border-emerald-500/30' 
            : 'bg-indigo-950/40 text-indigo-300 border-indigo-500/30'
        }`}>
          {isSupabase ? <CheckCircle2 size={14} /> : <HardDrive size={14} />}
          <span>{isSupabase ? 'Supabase Real' : 'Simulador Local (In-Memory)'}</span>
        </div>

        {/* Simulador de Selector de Usuario/Rol (RBAC) */}
        <div className="relative">
          <button
            onClick={() => setShowDropdown(!showDropdown)}
            className="flex items-center justify-between gap-2.5 bg-slate-800 hover:bg-slate-700/80 text-white font-medium px-4 py-1.5 rounded-lg border border-slate-700 transition cursor-pointer"
          >
            <Shield size={15} className="text-indigo-400" />
            <div className="text-left">
              <span className="block text-[11px] text-slate-400 leading-none">Usuario Simulado:</span>
              <span className="block text-xs font-semibold text-slate-200">{activeUser.email} ({getRolName(activeUser.rol_id)})</span>
            </div>
            <ChevronDown size={14} className="text-slate-400" />
          </button>

          {showDropdown && (
            <div className="absolute right-0 mt-2 w-72 bg-slate-800 border border-slate-700 rounded-xl shadow-xl z-50 overflow-hidden py-1 animate-in fade-in slide-in-from-top-1 duration-150">
              <div className="px-4 py-2 border-b border-slate-700 bg-slate-850/50">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Simular como:</p>
                <p className="text-[11px] text-slate-500">Prueba instantáneamente los permisos dinámicos (RBAC)</p>
              </div>
              
              <div className="max-h-60 overflow-y-auto">
                {users.map((usr) => {
                  const rolName = getRolName(usr.rol_id);
                  const isSelected = activeUser.id === usr.id;
                  
                  return (
                    <button
                      key={usr.id}
                      onClick={() => handleUserChange(usr)}
                      className="w-full text-left px-4 py-3 hover:bg-slate-700 flex items-start gap-2 transition cursor-pointer border-b border-slate-700/50 last:border-0"
                    >
                      <div className="mt-0.5">
                        {isSelected ? (
                          <div className="bg-indigo-600 p-0.5 rounded-full text-white">
                            <Check size={12} />
                          </div>
                        ) : (
                          <div className="w-3.5 h-3.5 rounded-full border border-slate-500" />
                        )}
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-100">{usr.email}</p>
                        <p className="text-[11px] text-indigo-400 font-semibold">{rolName}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          {usr.rol_id === 'rol-admin' && 'Bypass: Permisos totales de modificación y config.'}
                          {usr.rol_id === 'rol-editor' && 'Permisos de lectura, creación y modificación de datos.'}
                          {usr.rol_id === 'rol-viewer' && 'Acceso exclusivo de lectura y reportería.'}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Botón de Reset */}
        <button
          onClick={handleReset}
          title="Restablecer Datos del Simulador"
          className="bg-slate-800 hover:bg-red-950/50 hover:text-red-300 border border-slate-700 text-slate-300 p-2 rounded-lg transition cursor-pointer"
        >
          <RefreshCw size={15} />
        </button>
      </div>
    </header>
  );
}
