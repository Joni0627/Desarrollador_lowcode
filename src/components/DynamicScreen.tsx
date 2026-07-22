/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as React from 'react';
import { useState, useEffect, useMemo } from 'react';
import { DatabaseService } from '../lib/supabase/client';
import { Modulo, Campo, Registro } from '../types';
import { usePermissions } from '../hooks/usePermissions';
import { evaluateFormula } from '../utils/formulas';
import { DynamicIcon } from './DynamicIcon';
import { 
  Plus, 
  Search, 
  Trash2, 
  Edit, 
  BarChart3, 
  Kanban, 
  Table as TableIcon, 
  X, 
  AlertTriangle, 
  Layers, 
  CheckCircle, 
  Calendar, 
  Link as LinkIcon,
  Sparkles,
  ArrowRight,
  RefreshCw
} from 'lucide-react';

interface DynamicScreenProps {
  slug: string;
  onNavigate: (route: string) => void;
}

export function DynamicScreen({ slug, onNavigate }: DynamicScreenProps) {
  const [modulo, setModulo] = useState<Modulo | null>(null);
  const [allModulos, setAllModulos] = useState<Modulo[]>([]);
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [loading, setLoading] = useState(true);

  // Almacén de registros de otros módulos (para resolver Relaciones de inmediato)
  const [relationalStore, setRelationalStore] = useState<{ [moduleSlug: string]: Registro[] }>({});

  // Control de vistas locales del módulo estándar (Permitir anular vista_defecto por clicks)
  const [viewMode, setViewMode] = useState<'tabla' | 'kanban' | 'kpis'>('tabla');

  // Búsqueda y filtros
  const [searchQuery, setSearchQuery] = useState('');
  const [filterValues, setFilterValues] = useState<{ [key: string]: string }>({});

  // CRUD modal states
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState<Registro | null>(null);
  const [formState, setFormState] = useState<{ [key: string]: any }>({});

  // Control de sub-pestaña para módulos con navegación de tipo "tabs"
  const [activeSubTabSlug, setActiveSubTabSlug] = useState<string>('');

  // Permisos del usuario actual sobre este modulo
  const { getModuloPermisos, currentUser, loading: permissionsLoading } = usePermissions();
  const permisos = getModuloPermisos(activeSubTabSlug || slug);

  // -------------------------------------------------------------
  // CARGA DE DATOS PRINCIPALES
  // -------------------------------------------------------------
  const loadScreenData = async () => {
    try {
      setLoading(true);
      const modulosList = await DatabaseService.getModulos();
      setAllModulos(modulosList);

      const foundMod = modulosList.find(m => m.slug === slug);
      setModulo(foundMod || null);

      if (foundMod) {
        // Inicializar modo de vista predeterminado
        setViewMode(foundMod.vista_defecto);

        // Si es tabs, preseleccionar la primera pestaña
        if (foundMod.tipo_navegacion === 'tabs' && foundMod.submodulos_slugs?.length) {
          setActiveSubTabSlug(foundMod.submodulos_slugs[0]);
        } else {
          setActiveSubTabSlug('');
        }

        // Cargar registros correspondientes
        if (foundMod.tipo_navegacion === 'estandar') {
          const regs = await DatabaseService.getRegistros(foundMod.slug);
          setRegistros(regs);
        }

        // Cargar bases para resolver relaciones (buscar qué campos son relations)
        const relationsToFetch = foundMod.campos
          .filter(c => c.tipo === 'relation' && c.modulo_target)
          .map(c => c.modulo_target!);

        // Cargar bases para sub-pestañas si es multi-solapa
        if (foundMod.tipo_navegacion === 'tabs' && foundMod.submodulos_slugs) {
          foundMod.submodulos_slugs.forEach(sub => {
            const subMod = modulosList.find(m => m.slug === sub);
            if (subMod) {
              subMod.campos
                .filter(c => c.tipo === 'relation' && c.modulo_target)
                .forEach(c => relationsToFetch.push(c.modulo_target!));
            }
          });
        }

        const store: typeof relationalStore = {};
        for (const target of relationsToFetch) {
          const targetRegs = await DatabaseService.getRegistros(target);
          store[target] = targetRegs;
        }
        setRelationalStore(store);
      }
    } catch (e) {
      console.error('Error cargando pantalla dinámica:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadScreenData();
  }, [slug]);

  // Si cambia la sub-pestaña activa (caso Multi-Solapas)
  useEffect(() => {
    const loadSubTabData = async () => {
      if (!activeSubTabSlug) return;
      
      const regs = await DatabaseService.getRegistros(activeSubTabSlug);
      setRegistros(regs);

      // Cargar relaciones correspondientes para esta pestaña
      const subMod = allModulos.find(m => m.slug === activeSubTabSlug);
      if (subMod) {
        setViewMode(subMod.vista_defecto);
        const store = { ...relationalStore };
        let updated = false;

        for (const campo of subMod.campos) {
          if (campo.tipo === 'relation' && campo.modulo_target && !store[campo.modulo_target]) {
            const targetRegs = await DatabaseService.getRegistros(campo.modulo_target);
            store[campo.modulo_target] = targetRegs;
            updated = true;
          }
        }
        if (updated) setRelationalStore(store);
      }
    };

    loadSubTabData();
  }, [activeSubTabSlug, allModulos]);

  // Escuchar actualizaciones externas (ej: agregar módulos o registros)
  useEffect(() => {
    const handleUpdate = () => {
      loadScreenData();
    };
    window.addEventListener('chasis_registros_change', handleUpdate);
    window.addEventListener('chasis_auth_change', handleUpdate);
    return () => {
      window.removeEventListener('chasis_registros_change', handleUpdate);
      window.removeEventListener('chasis_auth_change', handleUpdate);
    };
  }, [slug]);

  // -------------------------------------------------------------
  // FILTRADO Y BÚSQUEDA DE REGISTROS (CLIENT-SIDE)
  // -------------------------------------------------------------
  const filteredRegistros = useMemo(() => {
    const currentMod = activeSubTabSlug 
      ? allModulos.find(m => m.slug === activeSubTabSlug) 
      : modulo;

    if (!currentMod) return [];

    return registros.filter(reg => {
      // 1. Aplicar filtro de buscador de texto libre
      if (searchQuery.trim() !== '') {
        const query = searchQuery.toLowerCase();
        const matchesQuery = currentMod.campos.some(campo => {
          const val = reg[campo.key];
          if (val === undefined || val === null) return false;
          
          if (campo.tipo === 'relation') {
            // Resolver nombre de la relación para buscar por texto de relación
            const targetList = relationalStore[campo.modulo_target || ''] || [];
            const matchedTarget = targetList.find(t => t.id === val);
            const resolvedText = matchedTarget ? matchedTarget[campo.campo_mostrar || ''] : '';
            return String(resolvedText).toLowerCase().includes(query);
          }
          
          return String(val).toLowerCase().includes(query);
        });
        
        if (!matchesQuery) return false;
      }

      // 2. Aplicar selectores de filtros rápidos por columna
      for (const [key, filterVal] of Object.entries(filterValues)) {
        if (filterVal && reg[key] !== filterVal) {
          return false;
        }
      }

      return true;
    });
  }, [registros, searchQuery, filterValues, modulo, activeSubTabSlug, allModulos, relationalStore]);

  // Módulo actualmente activo para renderizado (el del slug o el de la solapa activa)
  const renderModulo = useMemo(() => {
    if (activeSubTabSlug) {
      return allModulos.find(m => m.slug === activeSubTabSlug) || null;
    }
    return modulo;
  }, [modulo, activeSubTabSlug, allModulos]);

  // -------------------------------------------------------------
  // CONTROLADORES CRUD DE REGISTROS
  // -------------------------------------------------------------
  const handleOpenCreateForm = () => {
    if (!permisos.can_create) return;
    
    // Rellenar con valores predeterminados
    const defaults: typeof formState = { id: `reg-${Date.now()}` };
    renderModulo?.campos.forEach(campo => {
      if (campo.tipo === 'boolean') {
        defaults[campo.key] = false;
      } else if (campo.tipo === 'number') {
        defaults[campo.key] = campo.number_min !== undefined ? campo.number_min : '';
      } else {
        defaults[campo.key] = '';
      }
    });

    setFormState(defaults);
    setEditingRecord(null);
    setShowFormModal(true);
  };

  const handleOpenEditForm = (record: Registro) => {
    if (!permisos.can_update) return;
    setFormState({ ...record });
    setEditingRecord(record);
    setShowFormModal(true);
  };

  const handleDeleteRecord = async (id: string) => {
    if (!permisos.can_delete) return;
    if (confirm('¿Estás seguro de eliminar de forma permanente este registro?')) {
      const activeSlug = activeSubTabSlug || slug;
      await DatabaseService.deleteRegistro(activeSlug, id);
      
      // Actualizar estado local
      setRegistros(registros.filter(r => r.id !== id));
      window.dispatchEvent(new Event('chasis_registros_change'));
    }
  };

  const handleFormChange = (key: string, value: any) => {
    setFormState(prev => {
      const updated = { ...prev, [key]: value };
      
      // Auto-calcular cualquier fórmula del formulario en tiempo real
      renderModulo?.campos.forEach(campo => {
        if (campo.formula) {
          updated[campo.key] = evaluateFormula(campo.formula, updated);
        }
      });
      
      return updated;
    });
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validaciones de requeridos
    for (const campo of (renderModulo?.campos || [])) {
      const val = formState[campo.key];
      if (campo.requerido && (val === undefined || val === null || val === '')) {
        alert(`El campo "${campo.label}" es obligatorio.`);
        return;
      }
    }

    // Calcular fórmulas por si acaso antes de enviar
    const recordToSave = { ...formState };
    renderModulo?.campos.forEach(campo => {
      if (campo.formula) {
        recordToSave[campo.key] = evaluateFormula(campo.formula, recordToSave);
      }
    });

    const activeSlug = activeSubTabSlug || slug;
    
    // Asignar autoría
    if (!editingRecord) {
      recordToSave.created_by = currentUser?.id || 'usr-1';
      recordToSave.created_at = new Date().toISOString();
    }

    await DatabaseService.saveRegistro(activeSlug, recordToSave as Registro);
    setShowFormModal(false);

    // Recargar tabla
    const regs = await DatabaseService.getRegistros(activeSlug);
    setRegistros(regs);
    window.dispatchEvent(new Event('chasis_registros_change'));
  };

  // -------------------------------------------------------------
  // RESOLVER VALORES VISUALES
  // -------------------------------------------------------------
  const resolveCellValue = (campo: Campo, value: any) => {
    if (value === undefined || value === null || value === '') {
      return <span className="text-slate-350 italic">—</span>;
    }

    if (campo.tipo === 'boolean') {
      return value ? (
        <span className="inline-flex items-center gap-1 text-[10px] bg-emerald-50 text-emerald-700 font-bold px-2 py-0.5 rounded-full border border-emerald-200">
          🟢 Activo
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 text-[10px] bg-slate-100 text-slate-500 font-bold px-2 py-0.5 rounded-full border border-slate-200">
          ⚪ Inactivo
        </span>
      );
    }

    if (campo.tipo === 'relation') {
      const targetList = relationalStore[campo.modulo_target || ''] || [];
      const matched = targetList.find(t => t.id === value);
      if (matched) {
        return (
          <span className="inline-flex items-center gap-1 text-xs text-indigo-700 bg-indigo-50 border border-indigo-100 px-1.5 py-0.5 rounded font-medium">
            <LinkIcon size={11} />
            {matched[campo.campo_mostrar || ''] || value}
          </span>
        );
      }
      return <span className="text-red-500 font-mono text-[10px]">{value} (Falta ref)</span>;
    }

    if (campo.tipo === 'number') {
      const num = Number(value);
      if (isNaN(num)) return value;
      
      const decimals = campo.number_decimales !== undefined ? campo.number_decimales : 2;
      
      if (campo.number_formato === 'currency') {
        return new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', minimumFractionDigits: decimals }).format(num);
      }
      if (campo.number_formato === 'decimal') {
        return num.toFixed(decimals);
      }
      return Math.round(num);
    }

    return String(value);
  };

  // -------------------------------------------------------------
  // CALCULADOR DE KPIS / METRICS (CUADRO DE MANDO)
  // -------------------------------------------------------------
  const computedKPIs = useMemo(() => {
    if (!renderModulo || registros.length === 0) return [];

    const kpis: { label: string; value: string | number; desc: string }[] = [
      { label: 'Total Registros', value: registros.length, desc: 'Cantidad total de entradas en la tabla.' }
    ];

    // Buscar campos numéricos para promediar o sumarizar
    renderModulo.campos.forEach(campo => {
      if (campo.tipo === 'number' && !campo.formula) {
        const valoresValidos = registros
          .map(r => Number(r[campo.key]))
          .filter(v => !isNaN(v) && v !== null);

        if (valoresValidos.length > 0) {
          const suma = valoresValidos.reduce((a, b) => a + b, 0);
          const prom = suma / valoresValidos.length;
          
          const formatter = (num: number) => {
            const dec = campo.number_decimales !== undefined ? campo.number_decimales : 0;
            if (campo.number_formato === 'currency') {
              return new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', minimumFractionDigits: dec }).format(num);
            }
            return num.toFixed(dec);
          };

          kpis.push({
            label: `Suma: ${campo.label}`,
            value: formatter(suma),
            desc: `Acumulado totalizado.`
          });

          kpis.push({
            label: `Promedio: ${campo.label}`,
            value: formatter(prom),
            desc: `Valor ponderado de los registros.`
          });
        }
      }
    });

    return kpis;
  }, [registros, renderModulo]);

  // -------------------------------------------------------------
  // RENDER INTERMEDIO DE ERRORES O LOADING
  // -------------------------------------------------------------
  if (loading || permissionsLoading) {
    return (
      <div className="flex flex-col items-center justify-center p-16 space-y-3">
        <RefreshCw className="animate-spin text-indigo-600" size={32} />
        <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider">Compilando Chasis Dinámico...</p>
      </div>
    );
  }

  if (!renderModulo) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-lg mx-auto space-y-4">
        <AlertTriangle size={48} className="text-amber-500 mx-auto" />
        <h3 className="text-base font-bold text-slate-900">Módulo No Encontrado</h3>
        <p className="text-slate-500 text-xs">
          La receta del módulo con slug <code className="bg-slate-100 px-1 py-0.5 rounded">{slug}</code> no existe en el sistema o fue removido por un administrador.
        </p>
        <button
          onClick={() => onNavigate('admin/builder')}
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2 rounded-lg cursor-pointer"
        >
          Crear Módulo en Builder
        </button>
      </div>
    );
  }

  // VALIDACIÓN DE PERMISOS DE ACCESO EN EL CHASIS (RBAC)
  if (!permisos.can_read) {
    return (
      <div className="bg-red-50/50 border border-red-200 text-red-900 rounded-xl p-10 text-center max-w-lg mx-auto space-y-4 shadow-sm">
        <AlertTriangle size={48} className="text-red-500 mx-auto" />
        <h3 className="text-base font-bold text-red-900">Acceso Denegado por Políticas RLS</h3>
        <p className="text-red-700 text-xs">
          Tu rol de usuario actual <strong>({currentUser?.rol_id === 'rol-editor' ? 'Editor' : 'Lector'})</strong> no tiene asignados privilegios de lectura para visualizar el módulo de <strong>"{renderModulo.nombre}"</strong>.
        </p>
        <p className="text-slate-500 text-[11px]">
          Solicita autorización a tu Administrador desde la pestaña de <strong>Matriz de Permisos RBAC</strong>.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      
      {/* Cabecera del Módulo */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200">
        <div className="flex items-center gap-3">
          <div className="bg-indigo-50 text-indigo-700 p-2.5 rounded-xl border border-indigo-100">
            <DynamicIcon name={renderModulo.icono} size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900 leading-none">{renderModulo.nombre}</h2>
              <span className="text-[10px] bg-slate-100 text-slate-500 font-mono font-bold px-2 py-0.5 rounded">
                /{renderModulo.slug}
              </span>
            </div>
            <p className="text-slate-500 text-xs mt-1">{renderModulo.descripcion || 'Sin descripción asignada.'}</p>
          </div>
        </div>

        {/* Acciones principales de vistas (Solo si es estándar) */}
        {renderModulo.tipo_navegacion === 'estandar' && (
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {/* Toggles de Vista local */}
            <div className="flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200">
              <button
                onClick={() => setViewMode('tabla')}
                className={`p-1.5 rounded transition ${viewMode === 'tabla' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                title="Vista Tabla"
              >
                <TableIcon size={14} />
              </button>
              <button
                onClick={() => setViewMode('kanban')}
                className={`p-1.5 rounded transition ${viewMode === 'kanban' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                title="Vista Kanban"
              >
                <Kanban size={14} />
              </button>
              <button
                onClick={() => setViewMode('kpis')}
                className={`p-1.5 rounded transition ${viewMode === 'kpis' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                title="Vista KPIs"
              >
                <BarChart3 size={14} />
              </button>
            </div>

            {/* Botón Crear */}
            {permisos.can_create && (
              <button
                onClick={handleOpenCreateForm}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-4 py-2 rounded-lg cursor-pointer transition flex items-center gap-1"
              >
                <Plus size={14} /> Agregar Registro
              </button>
            )}
          </div>
        )}
      </div>

      {/* -------------------------------------------------------------
          SUB-VISTA CONTAINER: RENDERIZA DASHBOARD DE HIJOS
          ------------------------------------------------------------- */}
      {renderModulo.tipo_navegacion === 'contenedor' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {renderModulo.submodulos_slugs?.map(subSlug => {
            const childMod = allModulos.find(m => m.slug === subSlug);
            if (!childMod) return null;
            
            return (
              <button
                key={subSlug}
                onClick={() => onNavigate(`m/${subSlug}`)}
                className="bg-white border border-slate-200 p-5 rounded-xl hover:border-indigo-600 hover:shadow-md transition text-left cursor-pointer group flex flex-col justify-between h-40"
              >
                <div className="flex items-center justify-between">
                  <div className="bg-indigo-50 text-indigo-700 p-2.5 rounded-lg border border-indigo-100 group-hover:bg-indigo-600 group-hover:text-white group-hover:border-indigo-600 transition">
                    <DynamicIcon name={childMod.icono} size={18} />
                  </div>
                  <ArrowRight size={16} className="text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-1 transition" />
                </div>
                
                <div className="mt-4">
                  <span className="block font-bold text-slate-900 text-sm group-hover:text-indigo-700 transition">{childMod.nombre}</span>
                  <p className="text-[11px] text-slate-400 mt-1 line-clamp-2 leading-relaxed">{childMod.descripcion || 'Presiona para abrir este submódulo estándar.'}</p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* -------------------------------------------------------------
          SUB-VISTA TABS: MULTI-SOLAPAS DE HIJOS
          ------------------------------------------------------------- */}
      {renderModulo.tipo_navegacion === 'tabs' && (
        <div className="space-y-6">
          {/* Barra de pestañas */}
          <div className="flex border-b border-slate-200 bg-white rounded-xl border p-1 shadow-sm gap-1">
            {renderModulo.submodulos_slugs?.map(subSlug => {
              const childMod = allModulos.find(m => m.slug === subSlug);
              if (!childMod) return null;

              const isSelected = activeSubTabSlug === subSlug;
              return (
                <button
                  key={subSlug}
                  onClick={() => setActiveSubTabSlug(subSlug)}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-xs font-bold rounded-lg cursor-pointer transition ${
                    isSelected 
                      ? 'bg-indigo-600 text-white shadow' 
                      : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <DynamicIcon name={childMod.icono} size={15} />
                  {childMod.nombre}
                </button>
              );
            })}
          </div>

          {/* Renderizado recursivo de la sub-vista estándar activa */}
          {activeSubTabSlug && (
            <div className="space-y-6">
              {/* Controles para la sub-pestaña */}
              <div className="flex justify-between items-center gap-4">
                <p className="text-xs text-slate-500 italic">
                  Mostrando sub-vista activa: <strong>{renderModulo.submodulos_slugs?.indexOf(activeSubTabSlug)! + 1}. {allModulos.find(m => m.slug === activeSubTabSlug)?.nombre}</strong>
                </p>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200">
                    <button
                      onClick={() => setViewMode('tabla')}
                      className={`p-1.5 rounded transition ${viewMode === 'tabla' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                      title="Vista Tabla"
                    >
                      <TableIcon size={14} />
                    </button>
                    <button
                      onClick={() => setViewMode('kanban')}
                      className={`p-1.5 rounded transition ${viewMode === 'kanban' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                      title="Vista Kanban"
                    >
                      <Kanban size={14} />
                    </button>
                    <button
                      onClick={() => setViewMode('kpis')}
                      className={`p-1.5 rounded transition ${viewMode === 'kpis' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                      title="Vista KPIs"
                    >
                      <BarChart3 size={14} />
                    </button>
                  </div>

                  {permisos.can_create && (
                    <button
                      onClick={handleOpenCreateForm}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg cursor-pointer transition flex items-center gap-1"
                    >
                      <Plus size={14} /> Agregar Registro
                    </button>
                  )}
                </div>
              </div>

              {/* Renders de subtablas */}
              {/* El código de abajo renderiza los contenidos específicos */}
            </div>
          )}
        </div>
      )}

      {/* -------------------------------------------------------------
          RUTAS ESTÁNDAR Y DE SELECCIÓN DE VISTA
          ------------------------------------------------------------- */}
      {renderModulo.tipo_navegacion === 'estandar' && (
        <div className="space-y-6">
          
          {/* BUSCADOR Y FILTROS */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col md:flex-row gap-3 shadow-sm">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
              <input
                type="text"
                placeholder="Búsqueda inteligente en tiempo real..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-9 pr-4 py-2 text-xs focus:ring-1 focus:ring-indigo-500 focus:outline-none"
              />
            </div>

            {/* Filtros para columnas tipo SELECT */}
            {renderModulo.campos
              .filter(c => c.tipo === 'select')
              .map(campo => (
                <div key={campo.key} className="w-full md:w-48">
                  <select
                    value={filterValues[campo.key] || ''}
                    onChange={(e) => setFilterValues({ ...filterValues, [campo.key]: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 text-xs focus:ring-1 focus:ring-indigo-500 focus:outline-none cursor-pointer"
                  >
                    <option value="">Filtrar {campo.label} (Todos)</option>
                    {campo.opciones?.map(opt => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
          </div>

          {/* -------------------------------------------
              MÉTODO 1: VISTA KPIS / REPORTING
              ------------------------------------------- */}
          {viewMode === 'kpis' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {computedKPIs.map((kpi, idx) => (
                  <div key={idx} className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">{kpi.label}</span>
                      <span className="text-2xl font-black text-slate-900 block mt-2 tracking-tight">{kpi.value}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-3 border-t border-slate-100 pt-2">{kpi.desc}</p>
                  </div>
                ))}

                {computedKPIs.length === 0 && (
                  <div className="p-10 text-center text-slate-400 text-xs bg-white border rounded-xl col-span-3">
                    No hay datos suficientes para generar KPI summaries. Registra entradas primero.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* -------------------------------------------
              MÉTODO 2: TABLERO KANBAN DE ESTADOS
              ------------------------------------------- */}
          {viewMode === 'kanban' && (() => {
            // Encontrar primer campo de tipo select para columnas del Kanban
            const kanbanCampo = renderModulo.campos.find(c => c.tipo === 'select');
            const columnas = kanbanCampo?.opciones || ['General'];

            return (
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4 overflow-x-auto pb-4">
                {columnas.map(col => {
                  const itemsCol = filteredRegistros.filter(r => {
                    if (!kanbanCampo) return true; // Todo a general
                    return r[kanbanCampo.key] === col;
                  });

                  return (
                    <div key={col} className="bg-slate-50 rounded-xl border border-slate-200 flex flex-col h-[500px] shrink-0 min-w-[240px]">
                      {/* Cabecera columna */}
                      <div className="px-4 py-3 border-b border-slate-200 bg-white rounded-t-xl flex items-center justify-between shadow-sm shrink-0">
                        <span className="text-xs font-bold text-slate-800">{col}</span>
                        <span className="text-[10px] bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full font-bold">
                          {itemsCol.length}
                        </span>
                      </div>

                      {/* Lista de registros en esta columna */}
                      <div className="p-3 overflow-y-auto flex-1 space-y-2.5">
                        {itemsCol.map(item => (
                          <div key={item.id} className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm space-y-2.5 hover:border-slate-300 transition group relative">
                            
                            {/* Mostrar campos marcados para mostrar_en_tabla */}
                            <div className="space-y-1.5">
                              {renderModulo.campos
                                .filter(c => c.mostrar_en_tabla && c.key !== kanbanCampo?.key)
                                .map(c => (
                                  <div key={c.key} className="text-xs">
                                    <span className="text-[10px] text-slate-400 font-semibold block uppercase leading-none">{c.label}:</span>
                                    <span className="block mt-0.5 text-slate-800 font-medium">{resolveCellValue(c, item[c.key])}</span>
                                  </div>
                                ))}
                            </div>

                            {/* Controles CRUD individuales */}
                            <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 mt-2 text-xs">
                              <span className="text-[9px] text-slate-400 font-mono">ID: {item.id.slice(0, 8)}</span>
                              
                              <div className="flex gap-1.5">
                                {permisos.can_update && (
                                  <button
                                    onClick={() => handleOpenEditForm(item)}
                                    className="text-slate-400 hover:text-indigo-600 p-1"
                                    title="Editar"
                                  >
                                    <Edit size={13} />
                                  </button>
                                )}
                                {permisos.can_delete && (
                                  <button
                                    onClick={() => handleDeleteRecord(item.id)}
                                    className="text-slate-400 hover:text-red-600 p-1"
                                    title="Eliminar"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}

                        {itemsCol.length === 0 && (
                          <div className="py-12 text-center text-slate-400 text-xs border border-dashed border-slate-200 rounded-lg">
                            Vacío
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}

          {/* -------------------------------------------
              MÉTODO 3: TABLA ESTÁNDAR DE REGISTROS
              ------------------------------------------- */}
          {viewMode === 'tabla' && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-400 text-[10px] uppercase font-bold border-b border-slate-200">
                      <th className="py-3 px-6">ID Registro</th>
                      {renderModulo.campos
                        .filter(c => c.mostrar_en_tabla)
                        .map(c => (
                          <th key={c.key} className="py-3 px-4">{c.label}</th>
                        ))}
                      <th className="py-3 px-6 text-right">Acciones RLS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRegistros.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/40 transition">
                        {/* ID */}
                        <td className="py-3.5 px-6 font-mono text-[11px] text-slate-400">
                          {item.id.slice(0, 8)}...
                        </td>

                        {/* Campos dinámicos */}
                        {renderModulo.campos
                          .filter(c => c.mostrar_en_tabla)
                          .map(c => (
                            <td key={c.key} className="py-3.5 px-4 text-xs font-medium text-slate-800">
                              {resolveCellValue(c, item[c.key])}
                            </td>
                          ))}

                        {/* Acciones CRUD */}
                        <td className="py-3.5 px-6 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {permisos.can_update ? (
                              <button
                                onClick={() => handleOpenEditForm(item)}
                                className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition cursor-pointer"
                                title="Editar registro"
                              >
                                <Edit size={14} />
                              </button>
                            ) : (
                              <span className="p-1.5 text-slate-200 cursor-not-allowed"><Edit size={14} /></span>
                            )}

                            {permisos.can_delete ? (
                              <button
                                onClick={() => handleDeleteRecord(item.id)}
                                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition cursor-pointer"
                                title="Eliminar registro"
                              >
                                <Trash2 size={14} />
                              </button>
                            ) : (
                              <span className="p-1.5 text-slate-200 cursor-not-allowed"><Trash2 size={14} /></span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}

                    {filteredRegistros.length === 0 && (
                      <tr>
                        <td colSpan={renderModulo.campos.filter(c => c.mostrar_en_tabla).length + 2} className="py-12 text-center text-slate-400 text-xs">
                          No se encontraron registros ingresados en este módulo.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* -------------------------------------------------------------
          FORMULARIO SLIDE-OVER / MODAL PARA CREACIÓN Y MODIFICACIÓN (CRUD)
          ------------------------------------------------------------- */}
      {showFormModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
            
            {/* Header Form */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <span className="text-indigo-600">
                  <Sparkles size={18} />
                </span>
                <h3 className="font-bold text-slate-900 text-sm">
                  {editingRecord ? 'Modificar Registro Existente' : 'Ingresar Nuevo Registro'}
                </h3>
              </div>
              <button
                onClick={() => setShowFormModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Inputs Form */}
            <form onSubmit={handleSaveForm}>
              <div className="p-6 space-y-4 max-h-[420px] overflow-y-auto">
                <div className="text-[11px] text-slate-400 font-mono mb-2">ID Registro: {formState.id}</div>
                
                {renderModulo?.campos.map((campo) => {
                  
                  // Caso 1: Campo CALCULADO (Solo lectura)
                  if (campo.formula) {
                    const calcVal = resolveCellValue(campo, formState[campo.key]);
                    return (
                      <div key={campo.key} className="bg-purple-50/50 p-3.5 rounded-lg border border-purple-200/40 space-y-1">
                        <label className="block text-[11px] font-bold text-purple-900 uppercase tracking-wide">
                          🧮 {campo.label} (Fórmula)
                        </label>
                        <div className="font-mono text-sm font-bold text-purple-700 pt-1">
                          {calcVal}
                        </div>
                        <span className="block text-[9px] text-purple-400">
                          Auto-calculado: {campo.formula}
                        </span>
                      </div>
                    );
                  }

                  // Caso 2: Campo BOOLEAN
                  if (campo.tipo === 'boolean') {
                    return (
                      <div key={campo.key} className="flex items-center justify-between p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                        <label className="text-xs font-bold text-slate-700 cursor-pointer" htmlFor={`chk-${campo.key}`}>
                          {campo.label} {campo.requerido && <span className="text-red-500">*</span>}
                        </label>
                        <input
                          id={`chk-${campo.key}`}
                          type="checkbox"
                          checked={formState[campo.key] || false}
                          onChange={(e) => handleFormChange(campo.key, e.target.checked)}
                          className="w-4 h-4 text-indigo-600 border-slate-300 rounded focus:ring-indigo-500"
                        />
                      </div>
                    );
                  }

                  // Caso 3: Campo MENU DESPLEGABLE (SELECT)
                  if (campo.tipo === 'select') {
                    return (
                      <div key={campo.key} className="space-y-1">
                        <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wide">
                          {campo.label} {campo.requerido && <span className="text-red-500">*</span>}
                        </label>
                        <select
                          value={formState[campo.key] || ''}
                          onChange={(e) => handleFormChange(campo.key, e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none cursor-pointer"
                        >
                          <option value="">-- Seleccionar Opción --</option>
                          {campo.opciones?.map(opt => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  }

                  // Caso 4: Campo RELACIÓN FORÁNEA
                  if (campo.tipo === 'relation') {
                    const relRegs = relationalStore[campo.modulo_target || ''] || [];
                    return (
                      <div key={campo.key} className="space-y-1">
                        <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wide">
                          {campo.label} {campo.requerido && <span className="text-red-500">*</span>}
                        </label>
                        <select
                          value={formState[campo.key] || ''}
                          onChange={(e) => handleFormChange(campo.key, e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none cursor-pointer"
                        >
                          <option value="">-- Seleccionar de {campo.modulo_target} --</option>
                          {relRegs.map(reg => (
                            <option key={reg.id} value={reg.id}>
                              🔗 {reg[campo.campo_mostrar || ''] || reg.id}
                            </option>
                          ))}
                        </select>
                        <span className="block text-[9px] text-slate-400">
                          Apunta de manera segura a la clave primaria UUID del maestro "{campo.modulo_target}".
                        </span>
                      </div>
                    );
                  }

                  // Caso 5: Campo DATE
                  if (campo.tipo === 'date') {
                    return (
                      <div key={campo.key} className="space-y-1">
                        <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wide">
                          {campo.label} {campo.requerido && <span className="text-red-500">*</span>}
                        </label>
                        <input
                          type="date"
                          value={formState[campo.key] || ''}
                          onChange={(e) => handleFormChange(campo.key, e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none"
                        />
                      </div>
                    );
                  }

                  // Caso 6: Campo NUMBER
                  if (campo.tipo === 'number') {
                    return (
                      <div key={campo.key} className="space-y-1">
                        <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wide">
                          {campo.label} {campo.requerido && <span className="text-red-500">*</span>}
                        </label>
                        <input
                          type="number"
                          min={campo.number_min}
                          max={campo.number_max}
                          value={formState[campo.key] === undefined ? '' : formState[campo.key]}
                          onChange={(e) => handleFormChange(campo.key, e.target.value === '' ? '' : Number(e.target.value))}
                          placeholder={campo.number_formato === 'currency' ? '$ CLP' : 'Número'}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none"
                        />
                      </div>
                    );
                  }

                  // Caso Default: TEXT
                  return (
                    <div key={campo.key} className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wide">
                        {campo.label} {campo.requerido && <span className="text-red-500">*</span>}
                      </label>
                      <input
                        type="text"
                        value={formState[campo.key] || ''}
                        onChange={(e) => handleFormChange(campo.key, e.target.value)}
                        placeholder={`Ingresar ${campo.label.toLowerCase()}...`}
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none"
                      />
                    </div>
                  );
                })}
              </div>

              {/* Acciones del formulario */}
              <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 px-4 py-2 rounded-lg text-xs font-bold cursor-pointer transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 rounded-lg text-xs font-bold cursor-pointer transition shadow-sm"
                >
                  Confirmar Guardado
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
