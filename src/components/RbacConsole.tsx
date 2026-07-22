/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { DatabaseService } from '../lib/supabase/client';
import { Modulo, Rol, PermisoModulo, Usuario } from '../types';
import { 
  ShieldAlert, 
  Check, 
  X, 
  UserPlus, 
  Lock, 
  Unlock, 
  Save, 
  UserCheck, 
  RefreshCw,
  Info
} from 'lucide-react';

export function RbacConsole() {
  const [roles, setRoles] = useState<Rol[]>([]);
  const [modulos, setModulos] = useState<Modulo[]>([]);
  const [permisos, setPermisos] = useState<PermisoModulo[]>([]);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  
  const [selectedRolId, setSelectedRolId] = useState<string>('rol-editor');
  const [loading, setLoading] = useState(true);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    loadAllData();
  }, []);

  const loadAllData = async () => {
    try {
      setLoading(true);
      const r = await DatabaseService.getRoles();
      const m = await DatabaseService.getModulos();
      const p = await DatabaseService.getPermisosModulos();
      const u = await DatabaseService.getUsuarios();

      setRoles(r);
      setModulos(m);
      setPermisos(p);
      setUsuarios(u);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleTogglePermission = (moduloSlug: string, key: 'can_read' | 'can_create' | 'can_update' | 'can_delete') => {
    // Buscar si ya existe el permiso en nuestra lista local
    const targetPermId = `perm-${selectedRolId}-${moduloSlug}`;
    const existingIndex = permisos.findIndex(p => p.role_id === selectedRolId && p.modulo_slug === moduloSlug);

    let updatedPermisos = [...permisos];

    if (existingIndex >= 0) {
      const currentVal = updatedPermisos[existingIndex][key];
      updatedPermisos[existingIndex] = {
        ...updatedPermisos[existingIndex],
        [key]: !currentVal
      };
    } else {
      // Crear uno nuevo
      const nuevoPermiso: PermisoModulo = {
        id: targetPermId,
        role_id: selectedRolId,
        modulo_slug: moduloSlug,
        can_read: key === 'can_read',
        can_create: key === 'can_create',
        can_update: key === 'can_update',
        can_delete: key === 'can_delete'
      };
      updatedPermisos.push(nuevoPermiso);
    }

    setPermisos(updatedPermisos);
  };

  const handleSavePermisos = async () => {
    await DatabaseService.savePermisosModulos(permisos);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2000);
    // Notificar cambios
    window.dispatchEvent(new Event('chasis_permisos_change'));
  };

  const handleUpdateUserRol = async (userId: string, newRolId: string) => {
    await DatabaseService.updateUsuarioRol(userId, newRolId);
    // Recargar datos para refrescar la vista
    const u = await DatabaseService.getUsuarios();
    setUsuarios(u);
    window.dispatchEvent(new Event('chasis_auth_change'));
  };

  const getPermissionVal = (moduloSlug: string, key: 'can_read' | 'can_create' | 'can_update' | 'can_delete'): boolean => {
    const perm = permisos.find(p => p.role_id === selectedRolId && p.modulo_slug === moduloSlug);
    return perm ? perm[key] : false;
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 space-y-4">
        <RefreshCw className="animate-spin text-indigo-600" size={32} />
        <p className="text-sm text-slate-500">Cargando la matriz de permisos de seguridad...</p>
      </div>
    );
  }

  const selectedRol = roles.find(r => r.id === selectedRolId);

  return (
    <div className="space-y-6">
      
      {/* Cabecera del RBAC */}
      <div className="bg-white p-5 rounded-xl border border-slate-200">
        <div className="flex items-center gap-2.5">
          <div className="bg-slate-900 text-white p-2 rounded-lg">
            <Lock size={20} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Control de Acceso (RBAC) y Matriz de Permisos</h2>
            <p className="text-slate-500 text-sm mt-0.5">
              Gestiona el nivel de acceso granular por rol y módulo de negocio. Las banderas se sincronizan directamente con las políticas RLS físicas de Supabase.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* COLUMNA IZQUIERDA: MATRIZ DE PERMISOS */}
        <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          
          {/* Selector de Rol */}
          <div className="p-5 border-b border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Paso 1: Selecciona un Rol de Sistema</span>
              <div className="flex flex-wrap gap-1.5">
                {roles.map((rol) => {
                  const isSelected = rol.id === selectedRolId;
                  return (
                    <button
                      key={rol.id}
                      onClick={() => setSelectedRolId(rol.id)}
                      className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                        isSelected
                          ? 'bg-slate-900 text-white shadow-sm'
                          : 'bg-white text-slate-600 border border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      🛡️ {rol.nombre}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              onClick={handleSavePermisos}
              className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-4 py-2 rounded-lg cursor-pointer transition flex items-center gap-1.5 shadow-sm shrink-0 w-full sm:w-auto justify-center"
            >
              {saveSuccess ? (
                <>
                  <Check size={14} /> ¡Permisos Guardados!
                </>
              ) : (
                <>
                  <Save size={14} /> Guardar Matriz RLS
                </>
              )}
            </button>
          </div>

          {/* Información del Rol Seleccionado */}
          <div className="px-6 py-4 border-b border-slate-100 bg-indigo-50/20 flex items-start gap-2.5">
            <Info size={16} className="text-indigo-600 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-slate-900">Nivel de Acceso: {selectedRol?.nombre}</p>
              <p className="text-slate-500 text-[11px] mt-0.5 leading-relaxed">{selectedRol?.descripcion}</p>
              {selectedRolId === 'rol-admin' && (
                <p className="text-[10px] text-amber-700 font-semibold mt-1">
                  ⚠️ El rol Administrador posee bypass en todo el sistema. No requiere habilitación de flags ya que tiene privilegios maestros.
                </p>
              )}
            </div>
          </div>

          {/* Tabla de la Matriz */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-400 text-[10px] uppercase font-bold tracking-wider border-b border-slate-200">
                  <th className="py-3 px-6">Módulo / Receta</th>
                  <th className="py-3 px-4 text-center">Consultar (Read)</th>
                  <th className="py-3 px-4 text-center">Crear (Create)</th>
                  <th className="py-3 px-4 text-center">Modificar (Update)</th>
                  <th className="py-3 px-4 text-center">Eliminar (Delete)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {modulos.map((mod) => {
                  const read = getPermissionVal(mod.slug, 'can_read');
                  const create = getPermissionVal(mod.slug, 'can_create');
                  const update = getPermissionVal(mod.slug, 'can_update');
                  const del = getPermissionVal(mod.slug, 'can_delete');

                  const isVirtual = mod.tipo_navegacion !== 'estandar';
                  
                  return (
                    <tr key={mod.slug} className="hover:bg-slate-50/40 transition">
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-2.5">
                          <div className="text-slate-400">
                            {/* Icono de Lucide dinámico */}
                            <span className="block text-xs font-bold text-slate-800">{mod.nombre}</span>
                            <span className="block text-[10px] text-slate-400 font-mono mt-0.5">slug: {mod.slug}</span>
                          </div>
                        </div>
                      </td>

                      {/* Flag Consultar */}
                      <td className="py-4 px-4 text-center">
                        <button
                          disabled={selectedRolId === 'rol-admin'}
                          onClick={() => handleTogglePermission(mod.slug, 'can_read')}
                          className={`p-1.5 rounded-lg cursor-pointer transition ${
                            selectedRolId === 'rol-admin' ? 'cursor-not-allowed opacity-50' : ''
                          }`}
                        >
                          {read ? (
                            <div className="bg-emerald-100 text-emerald-800 p-1 rounded-full"><Check size={14} /></div>
                          ) : (
                            <div className="bg-slate-100 text-slate-400 p-1 rounded-full"><X size={14} /></div>
                          )}
                        </button>
                      </td>

                      {/* Flag Crear */}
                      <td className="py-4 px-4 text-center">
                        <button
                          disabled={selectedRolId === 'rol-admin' || isVirtual}
                          onClick={() => handleTogglePermission(mod.slug, 'can_create')}
                          className={`p-1.5 rounded-lg transition ${
                            selectedRolId === 'rol-admin' ? 'cursor-not-allowed opacity-50' : ''
                          } ${isVirtual ? 'opacity-20 cursor-not-allowed' : 'cursor-pointer'}`}
                          title={isVirtual ? 'Módulo virtual de navegación, no almacena registros.' : ''}
                        >
                          {create && !isVirtual ? (
                            <div className="bg-indigo-100 text-indigo-800 p-1 rounded-full"><Check size={14} /></div>
                          ) : (
                            <div className="bg-slate-100 text-slate-400 p-1 rounded-full"><X size={14} /></div>
                          )}
                        </button>
                      </td>

                      {/* Flag Modificar */}
                      <td className="py-4 px-4 text-center">
                        <button
                          disabled={selectedRolId === 'rol-admin' || isVirtual}
                          onClick={() => handleTogglePermission(mod.slug, 'can_update')}
                          className={`p-1.5 rounded-lg transition ${
                            selectedRolId === 'rol-admin' ? 'cursor-not-allowed opacity-50' : ''
                          } ${isVirtual ? 'opacity-20 cursor-not-allowed' : 'cursor-pointer'}`}
                        >
                          {update && !isVirtual ? (
                            <div className="bg-amber-100 text-amber-800 p-1 rounded-full"><Check size={14} /></div>
                          ) : (
                            <div className="bg-slate-100 text-slate-400 p-1 rounded-full"><X size={14} /></div>
                          )}
                        </button>
                      </td>

                      {/* Flag Eliminar */}
                      <td className="py-4 px-4 text-center">
                        <button
                          disabled={selectedRolId === 'rol-admin' || isVirtual}
                          onClick={() => handleTogglePermission(mod.slug, 'can_delete')}
                          className={`p-1.5 rounded-lg transition ${
                            selectedRolId === 'rol-admin' ? 'cursor-not-allowed opacity-50' : ''
                          } ${isVirtual ? 'opacity-20 cursor-not-allowed' : 'cursor-pointer'}`}
                        >
                          {del && !isVirtual ? (
                            <div className="bg-red-100 text-red-800 p-1 rounded-full"><Check size={14} /></div>
                          ) : (
                            <div className="bg-slate-100 text-slate-400 p-1 rounded-full"><X size={14} /></div>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}

                {modulos.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-400 text-xs">
                      No hay módulos registrados para establecer permisos. Ve al Builder y crea uno primero.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* COLUMNA DERECHA: ASIGNACIÓN DE ROLES A USUARIOS */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-5">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <UserCheck size={16} className="text-indigo-600" />
              Asignación de Usuarios
            </h3>
            <p className="text-slate-500 text-[11px] mt-0.5">
              Cambia instantáneamente el rol del usuario para probar los bloqueos y visibilidades en tiempo real.
            </p>
          </div>

          <div className="space-y-3.5">
            {usuarios.map((usr) => (
              <div key={usr.id} className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
                <div className="flex justify-between items-start">
                  <span className="block text-xs font-bold text-slate-800 truncate pr-2" title={usr.email}>
                    {usr.email}
                  </span>
                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                    usr.rol_id === 'rol-admin' ? 'bg-red-100 text-red-700' :
                    usr.rol_id === 'rol-editor' ? 'bg-indigo-100 text-indigo-700' :
                    'bg-slate-200 text-slate-600'
                  }`}>
                    {roles.find(r => r.id === usr.rol_id)?.nombre}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 pt-1.5 border-t border-slate-200/60">
                  <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider shrink-0">Cambiar Rol:</span>
                  <select
                    value={usr.rol_id}
                    onChange={(e) => handleUpdateUserRol(usr.id, e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded text-[11px] px-1.5 py-1 font-medium cursor-pointer focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                  >
                    {roles.map(r => (
                      <option key={r.id} value={r.id}>
                        {r.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>

          {/* Información explicativa */}
          <div className="bg-amber-50/50 border border-amber-100 p-4 rounded-lg flex items-start gap-2.5">
            <ShieldAlert size={16} className="text-amber-600 mt-0.5 shrink-0" />
            <div className="text-[11px] text-amber-900 leading-normal">
              <strong>Simulación en vivo:</strong> Puedes seleccionar un usuario en la cabecera del simulador en cualquier momento. El menú lateral, los botones de acción, y las capacidades de edición se reconfigurarán de inmediato según los permisos que definas aquí.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
