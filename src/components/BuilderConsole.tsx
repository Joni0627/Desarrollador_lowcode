/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import * as Icons from 'lucide-react';
import { DatabaseService } from '../lib/supabase/client';
import { Modulo, Campo, TipoCampo, FormatoNumero, TipoNavegacion, VistaDefecto } from '../types';
import { generateBaseDatabaseSQL, generateModuleSQL } from '../utils/sqlGenerator';
import { 
  Settings, 
  Plus, 
  Trash2, 
  Copy, 
  Check, 
  Database, 
  Eye, 
  HelpCircle, 
  Save, 
  FileCode, 
  Info,
  ChevronRight,
  ListPlus,
  Play,
  RotateCcw
} from 'lucide-react';

const ICON_PRESETS = [
  'Package', 'Users', 'FileText', 'Cpu', 'TrendingUp', 'Settings', 
  'Briefcase', 'ShoppingCart', 'Calendar', 'MapPin', 'BarChart3', 'Shield', 
  'Clock', 'Database', 'FileSpreadsheet', 'FolderHeart', 'MessageSquare'
];

export function BuilderConsole() {
  const [modulosList, setModulosList] = useState<Modulo[]>([]);
  const [selectedModulo, setSelectedModulo] = useState<Modulo | null>(null);

  // Form states
  const [nombre, setNombre] = useState('');
  const [slug, setSlug] = useState('');
  const [icono, setIcono] = useState('Package');
  const [descripcion, setDescripcion] = useState('');
  const [tipoNavegacion, setTipoNavegacion] = useState<TipoNavegacion>('estandar');
  const [vistaDefecto, setVistaDefecto] = useState<VistaDefecto>('tabla');
  const [grupoSlug, setGrupoSlug] = useState('');
  
  // Si es contenedor/tabs: cuáles módulos contiene
  const [submodulosSlugs, setSubmodulosSlugs] = useState<string[]>([]);

  // Si es estándar: campos
  const [campos, setCampos] = useState<Campo[]>([]);

  // Estado del campo en edición/nuevo en la lista de campos
  const [newCampoLabel, setNewCampoLabel] = useState('');
  const [newCampoKey, setNewCampoKey] = useState('');
  const [newCampoTipo, setNewCampoTipo] = useState<TipoCampo>('text');
  const [newCampoRequerido, setNewCampoRequerido] = useState(false);
  const [newCampoMostrarTabla, setNewCampoMostrarTabla] = useState(true);
  
  // Configs secundarias para campos
  const [newCampoModuloTarget, setNewCampoModuloTarget] = useState('');
  const [newCampoCampoMostrar, setNewCampoCampoMostrar] = useState('');
  const [newCampoNumFormato, setNewCampoNumFormato] = useState<FormatoNumero>('integer');
  const [newCampoNumDecimales, setNewCampoNumDecimales] = useState(0);
  const [newCampoNumMin, setNewCampoNumMin] = useState<number | ''>('');
  const [newCampoNumMax, setNewCampoNumMax] = useState<number | ''>('');
  const [newCampoOpciones, setNewCampoOpciones] = useState('');
  const [newCampoFormula, setNewCampoFormula] = useState('');
  const [hasFormula, setHasFormula] = useState(false);

  // Control de pestañas del Builder
  const [activeTab, setActiveTab] = useState<'config' | 'campos' | 'sql'>('config');
  const [sqlTab, setSqlTab] = useState<'module' | 'base'>('module');

  // Copia visual state
  const [copiedSQL, setCopiedSQL] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    loadModulos();
  }, []);

  const loadModulos = async () => {
    const list = await DatabaseService.getModulos();
    setModulosList(list);
  };

  // Escuchar cambio automático del slug basado en el nombre (solo si es nuevo módulo)
  useEffect(() => {
    if (!selectedModulo) {
      const parsedSlug = nombre
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '') // Remover acentos
        .replace(/[^a-z0-9\s-]/g, '') // Remover caracteres raros
        .replace(/\s+/g, '-') // Espacios a guiones
        .trim();
      setSlug(parsedSlug);
    }
  }, [nombre, selectedModulo]);

  // Autorellenar campo key a partir de su etiqueta
  const handleLabelChangeForField = (val: string) => {
    setNewCampoLabel(val);
    const parsedKey = val
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s_]/g, '')
      .replace(/[\s-]+/g, '_')
      .trim();
    setNewCampoKey(parsedKey);
  };

  const handleSelectModulo = (mod: Modulo | null) => {
    setSelectedModulo(mod);
    if (mod) {
      setNombre(mod.nombre);
      setSlug(mod.slug);
      setIcono(mod.icono);
      setDescripcion(mod.descripcion || '');
      setTipoNavegacion(mod.tipo_navegacion);
      setVistaDefecto(mod.vista_defecto);
      setGrupoSlug(mod.grupo_slug || '');
      setSubmodulosSlugs(mod.submodulos_slugs || []);
      setCampos(mod.campos || []);
    } else {
      // Limpiar para uno nuevo
      setNombre('');
      setSlug('');
      setIcono('Package');
      setDescripcion('');
      setTipoNavegacion('estandar');
      setVistaDefecto('tabla');
      setGrupoSlug('');
      setSubmodulosSlugs([]);
      setCampos([]);
    }
    setActiveTab('config');
  };

  // Agregar un campo a la tabla
  const handleAddCampo = () => {
    if (!newCampoLabel.trim() || !newCampoKey.trim()) {
      alert('La etiqueta y el identificador técnico del campo son requeridos.');
      return;
    }

    // Validar duplicados de key
    if (campos.some(c => c.key === newCampoKey)) {
      alert(`Ya existe un campo con la clave técnica "${newCampoKey}". Elige otro identificador.`);
      return;
    }

    const nuevoCampo: Campo = {
      key: newCampoKey,
      label: newCampoLabel,
      tipo: newCampoTipo,
      requerido: newCampoRequerido,
      mostrar_en_tabla: newCampoMostrarTabla,
    };

    if (newCampoTipo === 'relation') {
      if (!newCampoModuloTarget) {
        alert('Debes seleccionar un módulo destino para la relación.');
        return;
      }
      nuevoCampo.modulo_target = newCampoModuloTarget;
      nuevoCampo.campo_mostrar = newCampoCampoMostrar || 'id';
    }

    if (newCampoTipo === 'number') {
      nuevoCampo.number_formato = newCampoNumFormato;
      nuevoCampo.number_decimales = newCampoNumDecimales;
      if (newCampoNumMin !== '') nuevoCampo.number_min = Number(newCampoNumMin);
      if (newCampoNumMax !== '') nuevoCampo.number_max = Number(newCampoNumMax);
    }

    if (newCampoTipo === 'select') {
      const ops = newCampoOpciones
        .split('\n')
        .map(o => o.trim())
        .filter(o => o.length > 0);
      if (ops.length === 0) {
        alert('Debes ingresar al menos una opción para el menú desplegable.');
        return;
      }
      nuevoCampo.opciones = ops;
    }

    if (hasFormula && newCampoFormula.trim()) {
      nuevoCampo.formula = newCampoFormula.trim();
    }

    setCampos([...campos, nuevoCampo]);

    // Limpiar estado del campo
    setNewCampoLabel('');
    setNewCampoKey('');
    setNewCampoTipo('text');
    setNewCampoRequerido(false);
    setNewCampoMostrarTabla(true);
    setNewCampoModuloTarget('');
    setNewCampoCampoMostrar('');
    setNewCampoNumFormato('integer');
    setNewCampoNumDecimales(0);
    setNewCampoNumMin('');
    setNewCampoNumMax('');
    setNewCampoOpciones('');
    setNewCampoFormula('');
    setHasFormula(false);
  };

  // Eliminar un campo de la lista
  const handleDeleteCampo = (keyToDelete: string) => {
    setCampos(campos.filter(c => c.key !== keyToDelete));
  };

  const handleToggleSubmodulo = (subSlug: string) => {
    if (submodulosSlugs.includes(subSlug)) {
      setSubmodulosSlugs(submodulosSlugs.filter(s => s !== subSlug));
    } else {
      setSubmodulosSlugs([...submodulosSlugs, subSlug]);
    }
  };

  const handleSaveModulo = async () => {
    if (!nombre.trim() || !slug.trim()) {
      alert('Nombre y slug del módulo son requeridos.');
      return;
    }

    if (tipoNavegacion === 'estandar' && campos.length === 0) {
      alert('Un módulo estándar debe tener al menos un campo definido.');
      return;
    }

    if ((tipoNavegacion === 'contenedor' || tipoNavegacion === 'tabs') && submodulosSlugs.length === 0) {
      alert('Un módulo contenedor o multi-pestana debe agrupar al menos un submódulo.');
      return;
    }

    const moduloGuardado: Modulo = {
      id: selectedModulo?.id || `mod-${slug}`,
      slug,
      nombre,
      icono,
      tipo_navegacion: tipoNavegacion,
      vista_defecto: vistaDefecto,
      grupo_slug: grupoSlug || undefined,
      descripcion: descripcion || undefined,
      submodulos_slugs: (tipoNavegacion === 'contenedor' || tipoNavegacion === 'tabs') ? submodulosSlugs : undefined,
      campos: tipoNavegacion === 'estandar' ? campos : [],
      created_at: selectedModulo?.created_at || new Date().toISOString()
    };

    await DatabaseService.saveModulo(moduloGuardado);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);

    // Disparar recarga
    window.dispatchEvent(new Event('chasis_modulos_change'));
    await loadModulos();
    
    // Seleccionar el módulo que acabamos de guardar
    setSelectedModulo(moduloGuardado);
  };

  const handleDeleteModulo = async () => {
    if (!selectedModulo) return;
    
    if (confirm(`¿Estás completamente seguro de eliminar el módulo "${selectedModulo.nombre}"? Esto eliminará también sus permisos y registros dinámicos asociados.`)) {
      await DatabaseService.deleteModulo(selectedModulo.slug);
      handleSelectModulo(null);
      window.dispatchEvent(new Event('chasis_modulos_change'));
      await loadModulos();
    }
  };

  const getSQLString = () => {
    if (sqlTab === 'base') {
      return generateBaseDatabaseSQL();
    }
    
    // Crear objeto módulo temporal para el script
    const tempMod: Modulo = {
      id: selectedModulo?.id || `mod-${slug}`,
      slug: slug || 'mi_modulo_nuevo',
      nombre: nombre || 'Módulo Nuevo',
      icono,
      tipo_navegacion: tipoNavegacion,
      vista_defecto: vistaDefecto,
      grupo_slug: grupoSlug || undefined,
      descripcion: descripcion || undefined,
      submodulos_slugs: submodulosSlugs,
      campos,
      created_at: new Date().toISOString()
    };

    return generateModuleSQL(tempMod);
  };

  const handleCopySQL = () => {
    navigator.clipboard.writeText(getSQLString());
    setCopiedSQL(true);
    setTimeout(() => setCopiedSQL(false), 2000);
  };

  return (
    <div className="space-y-6">
      
      {/* Cabecera del Builder */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Settings className="text-indigo-600 animate-spin-slow" size={24} />
            Constructor de Módulos Low-Code
          </h2>
          <p className="text-slate-500 text-sm mt-1">
            Diseña componentes visuales de negocio. Crea la tabla física, campos, selectores de relación, fórmulas y genera el script RLS robusto al instante.
          </p>
        </div>

        {/* Selección de Módulo a Editar */}
        <div className="flex items-center gap-2 w-full md:w-auto shrink-0">
          <select
            value={selectedModulo?.slug || ''}
            onChange={(e) => {
              const slugVal = e.target.value;
              if (slugVal === '') {
                handleSelectModulo(null);
              } else {
                const found = modulosList.find(m => m.slug === slugVal);
                handleSelectModulo(found || null);
              }
            }}
            className="w-full md:w-56 bg-slate-50 border border-slate-300 text-slate-800 text-xs rounded-lg px-3 py-2 font-medium focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 cursor-pointer"
          >
            <option value="">✨ Crear Nuevo Módulo...</option>
            {modulosList.map((m) => (
              <option key={m.slug} value={m.slug}>
                📂 {m.nombre} ({m.slug})
              </option>
            ))}
          </select>

          {selectedModulo && (
            <button
              onClick={() => handleSelectModulo(null)}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs px-3.5 py-2 rounded-lg cursor-pointer flex items-center gap-1 transition shrink-0"
            >
              <Plus size={14} /> Nuevo
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* LADO IZQUIERDO: CONFIGURADOR FORMULARIO */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          {/* Navegación interna de pestañas de configuración */}
          <div className="flex border-b border-slate-200 bg-slate-50/50">
            <button
              onClick={() => setActiveTab('config')}
              className={`flex-1 text-center py-3.5 text-xs font-bold transition-all border-b-2 cursor-pointer ${
                activeTab === 'config'
                  ? 'border-indigo-600 text-indigo-600 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              1. Definición General
            </button>
            <button
              onClick={() => setActiveTab('campos')}
              className={`flex-1 text-center py-3.5 text-xs font-bold transition-all border-b-2 cursor-pointer ${
                activeTab === 'campos'
                  ? 'border-indigo-600 text-indigo-600 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {tipoNavegacion === 'estandar' ? '2. Campos y Atributos' : '2. Submódulos del Grupo'}
            </button>
            <button
              onClick={() => setActiveTab('sql')}
              className={`flex-1 text-center py-3.5 text-xs font-bold transition-all border-b-2 cursor-pointer ${
                activeTab === 'sql'
                  ? 'border-indigo-600 text-indigo-600 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              3. Script SQL / RLS
            </button>
          </div>

          <div className="p-6">
            
            {/* PESTAÑA 1: METADATA GENERAL */}
            {activeTab === 'config' && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Nombre del Módulo <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value)}
                      placeholder="Ej: Maestro de Materiales"
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Slug Único en Base de Datos <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={slug}
                      onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                      placeholder="Ej: maestro-materiales"
                      disabled={!!selectedModulo}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-500 focus:outline-none disabled:cursor-not-allowed"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">
                      {selectedModulo ? 'El slug no puede cambiarse una vez creado el módulo.' : 'Se genera automáticamente y define la tabla física (`app_mod_<slug>`).'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Tipo de Navegación <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={tipoNavegacion}
                      onChange={(e) => {
                        const val = e.target.value as TipoNavegacion;
                        setTipoNavegacion(val);
                        if (val !== 'estandar') {
                          setVistaDefecto('tabla'); // Forzar tabla si no es estandar
                        }
                      }}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-850 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition cursor-pointer"
                    >
                      <option value="estandar">🖥️ Módulo Estándar (CRUD de Tabla/Kanban)</option>
                      <option value="contenedor">📦 Módulo Contenedor (Dashboard Grid de Hijos)</option>
                      <option value="tabs">📂 Módulo Multi-Solapa (Pestañas Superiores de Hijos)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Vista Principal por Defecto
                    </label>
                    <select
                      value={vistaDefecto}
                      disabled={tipoNavegacion !== 'estandar'}
                      onChange={(e) => setVistaDefecto(e.target.value as VistaDefecto)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-850 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition cursor-pointer disabled:bg-slate-50 disabled:text-slate-400"
                    >
                      <option value="tabla">📋 Tabla Estándar de Datos</option>
                      <option value="kanban">📊 Tablero Kanban de Estados</option>
                      <option value="kpis">📈 Reporte y Cuadro de Mando (KPIs)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Icono Representativo (Lucide)
                  </label>
                  <div className="grid grid-cols-6 sm:grid-cols-9 gap-2 bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                    {ICON_PRESETS.map((iconName) => {
                      const isSelected = icono === iconName;
                      const IconComp = (Icons as any)[iconName] || Icons.Folder;
                      
                      return (
                        <button
                          key={iconName}
                          type="button"
                          onClick={() => setIcono(iconName)}
                          title={iconName}
                          className={`p-2.5 rounded-lg border flex items-center justify-center transition cursor-pointer ${
                            isSelected 
                              ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm' 
                              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                          }`}
                        >
                          <IconComp size={18} />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Descripción del Módulo
                  </label>
                  <textarea
                    value={descripcion}
                    onChange={(e) => setDescripcion(e.target.value)}
                    rows={3}
                    placeholder="Describe brevemente el alcance de este módulo administrativo..."
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition"
                  ></textarea>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-5 mt-4">
                  <div>
                    {selectedModulo && (
                      <button
                        onClick={handleDeleteModulo}
                        className="text-red-600 hover:text-red-700 text-xs font-bold flex items-center gap-1 cursor-pointer transition"
                      >
                        <Trash2 size={15} /> Eliminar Módulo
                      </button>
                    )}
                  </div>
                  
                  <button
                    onClick={() => setActiveTab('campos')}
                    className="bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs px-4 py-2 rounded-lg cursor-pointer transition flex items-center gap-1"
                  >
                    Avanzar a Estructura <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}

            {/* PESTAÑA 2: ESTRUCTURA DE CAMPOS O SUBMÓDULOS */}
            {activeTab === 'campos' && (
              <div className="space-y-6">
                
                {/* SUB-FLUJO 2A: SI ES VIRTUAL (CONTENEDOR O TABS) */}
                {(tipoNavegacion === 'contenedor' || tipoNavegacion === 'tabs') ? (
                  <div className="space-y-4">
                    <div className="bg-indigo-50/50 border border-indigo-100 p-4 rounded-lg flex items-start gap-2.5">
                      <Info size={16} className="text-indigo-600 mt-0.5 shrink-0" />
                      <div className="text-xs text-indigo-900 leading-relaxed">
                        Este módulo está configurado como <strong>{tipoNavegacion === 'contenedor' ? 'Contenedor (Dashboard Grid)' : 'Multi-Solapa (Pestañas)'}</strong>. 
                        No almacena datos propios, sino que sirve para navegar hacia submódulos de manera agrupada. Selecciona los submódulos hijos:
                      </div>
                    </div>

                    <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 bg-white">
                      <div className="p-3.5 bg-slate-50 rounded-t-xl">
                        <span className="text-xs font-bold text-slate-700">Módulos Estándar Disponibles:</span>
                      </div>
                      
                      {modulosList
                        .filter(m => m.tipo_navegacion === 'estandar' && m.slug !== slug)
                        .map((mod) => {
                          const isChecked = submodulosSlugs.includes(mod.slug);
                          const IconComp = (Icons as any)[mod.icono] || Icons.Folder;
                          
                          return (
                            <label
                              key={mod.slug}
                              className="flex items-center justify-between p-4 hover:bg-slate-50 transition cursor-pointer"
                            >
                              <div className="flex items-center gap-3">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => handleToggleSubmodulo(mod.slug)}
                                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 w-4 h-4"
                                />
                                <div className="text-slate-400">
                                  <IconComp size={18} />
                                </div>
                                <div>
                                  <span className="block text-xs font-bold text-slate-800">{mod.nombre}</span>
                                  <span className="block text-[10px] text-slate-400 mt-0.5">{mod.descripcion || 'Sin descripción.'}</span>
                                </div>
                              </div>
                              <span className="text-[10px] bg-slate-100 text-slate-500 px-2 py-0.5 rounded font-semibold">
                                {mod.slug}
                              </span>
                            </label>
                          );
                        })}

                      {modulosList.filter(m => m.tipo_navegacion === 'estandar' && m.slug !== slug).length === 0 && (
                        <div className="p-6 text-center text-slate-400 text-xs">
                          No hay otros módulos estándar registrados en el sistema para agrupar. Crea uno primero.
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  
                  // SUB-FLUJO 2B: SI ES MÓDULO ESTÁNDAR (CAMPOS DENTRO DEL SCHEMA)
                  <div className="space-y-6">
                    
                    {/* Lista de Campos creados */}
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                        Estructura de Campos Actual ({campos.length})
                      </h3>
                      
                      <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 bg-slate-50 overflow-hidden">
                        {campos.map((campo, index) => (
                          <div key={campo.key} className="flex items-center justify-between p-3.5 bg-white hover:bg-slate-50/50 transition">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <span className="text-xs font-bold text-slate-400 w-5 text-right mt-0.5">{index + 1}.</span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs font-bold text-slate-800">{campo.label}</span>
                                  <span className="text-[10px] font-semibold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                                    {campo.key}
                                  </span>
                                  {campo.requerido && (
                                    <span className="text-[9px] font-semibold text-red-600 bg-red-50 border border-red-200/50 px-1 py-0.2 rounded">
                                      Obligatorio
                                    </span>
                                  )}
                                  {campo.mostrar_en_tabla && (
                                    <span className="text-[9px] font-semibold text-emerald-600 bg-emerald-50 border border-emerald-200/50 px-1 py-0.2 rounded">
                                      Visible Tabla
                                    </span>
                                  )}
                                </div>
                                <p className="text-[10px] text-slate-500 mt-0.5">
                                  Tipo: <strong className="text-indigo-600">{campo.tipo.toUpperCase()}</strong>
                                  {campo.tipo === 'relation' && ` ➜ Vinculado a "${campo.modulo_target}" (Muestra "${campo.campo_mostrar}")`}
                                  {campo.tipo === 'number' && ` ➜ Formato: ${campo.number_formato}`}
                                  {campo.tipo === 'select' && ` ➜ Opciones: [${campo.opciones?.join(', ')}]`}
                                  {campo.formula && <span className="block text-xs font-mono text-purple-600 bg-purple-50 px-1.5 py-0.5 rounded mt-1 border border-purple-200/50">🧮 Fórmula: {campo.formula}</span>}
                                </p>
                              </div>
                            </div>
                            <button
                              onClick={() => handleDeleteCampo(campo.key)}
                              className="text-slate-400 hover:text-red-600 p-1.5 rounded transition cursor-pointer shrink-0"
                              title="Eliminar campo"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        ))}

                        {campos.length === 0 && (
                          <div className="p-8 text-center text-slate-400 text-xs bg-white">
                            No has definido ningún campo todavía. Utiliza el formulario inferior para agregar los atributos de tu módulo.
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Formulario de Agregar Campo */}
                    <div className="bg-slate-50 rounded-xl p-5 border border-slate-200 space-y-4">
                      <div className="flex items-center gap-1.5 border-b border-slate-200 pb-2.5">
                        <ListPlus size={16} className="text-indigo-600" />
                        <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Diseñar Nuevo Campo</h4>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">Etiqueta de Campo (Label)</label>
                          <input
                            type="text"
                            value={newCampoLabel}
                            onChange={(e) => handleLabelChangeForField(e.target.value)}
                            placeholder="Ej: Precio Unitario"
                            className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">Identificador Técnico (Key)</label>
                          <input
                            type="text"
                            value={newCampoKey}
                            onChange={(e) => setNewCampoKey(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                            placeholder="Ej: precio_unitario"
                            className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">Tipo de Campo</label>
                          <select
                            value={newCampoTipo}
                            onChange={(e) => {
                              setNewCampoTipo(e.target.value as TipoCampo);
                              setHasFormula(false);
                            }}
                            className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none cursor-pointer"
                          >
                            <option value="text">🔤 Texto Estándar</option>
                            <option value="number">🔢 Número / Decimal</option>
                            <option value="date">📅 Fecha / Calendario</option>
                            <option value="select">☑️ Menú Desplegable (Select)</option>
                            <option value="boolean">🔘 Sí/No (Booleano)</option>
                            <option value="relation">🔗 Relación Foránea (Lookup)</option>
                          </select>
                        </div>

                        <div className="flex items-end gap-4 h-full pb-1.5">
                          <label className="flex items-center gap-1.5 cursor-pointer text-xs text-slate-600">
                            <input
                              type="checkbox"
                              checked={newCampoRequerido}
                              onChange={(e) => setNewCampoRequerido(e.target.checked)}
                              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            Requerido (Not Null)
                          </label>

                          <label className="flex items-center gap-1.5 cursor-pointer text-xs text-slate-600">
                            <input
                              type="checkbox"
                              checked={newCampoMostrarTabla}
                              onChange={(e) => setNewCampoMostrarTabla(e.target.checked)}
                              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            Mostrar en Tabla
                          </label>
                        </div>
                      </div>

                      {/* Configs específicas del tipo RELACIÓN */}
                      {newCampoTipo === 'relation' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-white p-3.5 rounded-lg border border-slate-200">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">Módulo Target (Destino)</label>
                            <select
                              value={newCampoModuloTarget}
                              onChange={(e) => {
                                const targetSlug = e.target.value;
                                setNewCampoModuloTarget(targetSlug);
                                const found = modulosList.find(m => m.slug === targetSlug);
                                if (found && found.campos.length > 0) {
                                  setNewCampoCampoMostrar(found.campos[0].key);
                                }
                              }}
                              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-xs focus:outline-none cursor-pointer"
                            >
                              <option value="">-- Seleccionar Módulo --</option>
                              {modulosList
                                .filter(m => m.tipo_navegacion === 'estandar' && m.slug !== slug)
                                .map(m => (
                                  <option key={m.slug} value={m.slug}>
                                    📂 {m.nombre}
                                  </option>
                                ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">Campo a Mostrar</label>
                            <select
                              value={newCampoCampoMostrar}
                              onChange={(e) => setNewCampoCampoMostrar(e.target.value)}
                              disabled={!newCampoModuloTarget}
                              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-xs focus:outline-none cursor-pointer disabled:opacity-50"
                            >
                              {modulosList
                                .find(m => m.slug === newCampoModuloTarget)
                                ?.campos.map(c => (
                                  <option key={c.key} value={c.key}>
                                    🔑 {c.label} ({c.key})
                                  </option>
                                )) || <option value="">Selecciona módulo target primero</option>}
                            </select>
                          </div>
                        </div>
                      )}

                      {/* Configs específicas del tipo NUMBER */}
                      {newCampoTipo === 'number' && (
                        <div className="bg-white p-4 rounded-lg border border-slate-200 space-y-4">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">Formato Numérico</label>
                              <select
                                value={newCampoNumFormato}
                                onChange={(e) => {
                                  const form = e.target.value as FormatoNumero;
                                  setNewCampoNumFormato(form);
                                  setNewCampoNumDecimales(form === 'integer' ? 0 : 2);
                                }}
                                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-xs cursor-pointer focus:outline-none"
                              >
                                <option value="integer">🔢 Entero</option>
                                <option value="decimal">🪙 Decimal Estándar</option>
                                <option value="currency">💲 Moneda ($)</option>
                              </select>
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">Decimales</label>
                              <input
                                type="number"
                                value={newCampoNumDecimales}
                                onChange={(e) => setNewCampoNumDecimales(Math.max(0, parseInt(e.target.value) || 0))}
                                disabled={newCampoNumFormato === 'integer'}
                                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-xs focus:outline-none disabled:opacity-50"
                              />
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">Mínimo</label>
                                <input
                                  type="number"
                                  value={newCampoNumMin}
                                  onChange={(e) => setNewCampoNumMin(e.target.value === '' ? '' : Number(e.target.value))}
                                  placeholder="No"
                                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-xs focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">Máximo</label>
                                <input
                                  type="number"
                                  value={newCampoNumMax}
                                  onChange={(e) => setNewCampoNumMax(e.target.value === '' ? '' : Number(e.target.value))}
                                  placeholder="No"
                                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-xs focus:outline-none"
                                />
                              </div>
                            </div>
                          </div>

                          {/* Sección Fórmula Calculada dentro de Número */}
                          <div className="border-t border-slate-100 pt-3">
                            <label className="flex items-center gap-1.5 cursor-pointer text-xs font-bold text-slate-700">
                              <input
                                type="checkbox"
                                checked={hasFormula}
                                onChange={(e) => setHasFormula(e.target.checked)}
                                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                              />
                              🧮 ¿Es un campo calculado (Fórmula)?
                            </label>

                            {hasFormula && (
                              <div className="mt-2.5 space-y-2">
                                <p className="text-[10px] text-slate-400">
                                  Define operaciones entre llaves conteniendo los identificadores de otros campos. Ejemplo: <code className="bg-slate-100 text-slate-800 px-1 rounded">{"{cantidad} * {precio_unitario}"}</code>
                                </p>
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    value={newCampoFormula}
                                    onChange={(e) => setNewCampoFormula(e.target.value)}
                                    placeholder="Ej: {cantidad} * {precio_unitario}"
                                    className="w-full font-mono bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-indigo-600 focus:outline-none"
                                  />
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  <span className="text-[10px] text-slate-400 font-semibold self-center mr-1">Campos sugeridos:</span>
                                  {campos.filter(c => c.tipo === 'number').map(c => (
                                    <button
                                      key={c.key}
                                      type="button"
                                      onClick={() => setNewCampoFormula(newCampoFormula + ` {${c.key}}`)}
                                      className="text-[10px] bg-indigo-50 hover:bg-indigo-100 text-indigo-600 px-2 py-0.5 rounded transition cursor-pointer"
                                    >
                                      +{c.label} ({"{" + c.key + "}"})
                                    </button>
                                  ))}
                                  {campos.filter(c => c.tipo === 'number').length === 0 && (
                                    <span className="text-[9px] text-slate-400 italic">Crea otros campos numéricos primero</span>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Configs específicas del tipo SELECT */}
                      {newCampoTipo === 'select' && (
                        <div className="bg-white p-3.5 rounded-lg border border-slate-200">
                          <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1">Opciones de Selección (Una por línea)</label>
                          <textarea
                            value={newCampoOpciones}
                            onChange={(e) => setNewCampoOpciones(e.target.value)}
                            rows={3}
                            placeholder="Ej:&#10;Borrador&#10;Procesado&#10;Entregado"
                            className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          ></textarea>
                        </div>
                      )}

                      {/* Botón de insertar campo */}
                      <div className="flex justify-end pt-2">
                        <button
                          type="button"
                          onClick={handleAddCampo}
                          className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2 rounded-lg cursor-pointer transition flex items-center gap-1"
                        >
                          <Plus size={14} /> Registrar Atributo en Receta
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-slate-100 pt-5 mt-4">
                  <button
                    onClick={() => setActiveTab('config')}
                    className="text-slate-500 hover:text-slate-800 text-xs font-bold flex items-center gap-1 cursor-pointer transition"
                  >
                    Regresar a Definición
                  </button>
                  
                  <button
                    onClick={() => setActiveTab('sql')}
                    className="bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs px-4 py-2 rounded-lg cursor-pointer transition flex items-center gap-1"
                  >
                    Ver Script SQL RLS <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}

            {/* PESTAÑA 3: SQL SCRIPT VIEW */}
            {activeTab === 'sql' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                  <div className="flex gap-1 bg-white p-1 rounded-md border border-slate-300">
                    <button
                      onClick={() => setSqlTab('module')}
                      className={`text-[11px] font-bold px-3 py-1.5 rounded transition cursor-pointer ${
                        sqlTab === 'module'
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      Script de este Módulo ({nombre || 'Módulo Nuevo'})
                    </button>
                    <button
                      onClick={() => setSqlTab('base')}
                      className={`text-[11px] font-bold px-3 py-1.5 rounded transition cursor-pointer ${
                        sqlTab === 'base'
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      Script de Base de Datos Inicial
                    </button>
                  </div>

                  <button
                    onClick={handleCopySQL}
                    className="bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition flex items-center gap-1.5"
                  >
                    {copiedSQL ? (
                      <>
                        <Check size={14} className="text-emerald-500" /> Copiado
                      </>
                    ) : (
                      <>
                        <Copy size={14} /> Copiar SQL
                      </>
                    )}
                  </button>
                </div>

                <div className="bg-slate-900 text-slate-100 font-mono text-[11px] leading-relaxed p-5 rounded-xl overflow-x-auto max-h-[420px] shadow-inner border border-slate-950">
                  <pre className="whitespace-pre-wrap">{getSQLString()}</pre>
                </div>

                <div className="flex items-center gap-2 bg-amber-50 border border-amber-200/60 p-4 rounded-lg">
                  <Info size={16} className="text-amber-600 shrink-0" />
                  <p className="text-[11px] text-amber-800 leading-normal">
                    <strong>¡IMPORTANTE!</strong> Copia este código SQL y ejecútalo en la pestaña <strong>SQL Editor</strong> de tu panel de control de Supabase para materializar las tablas físicas y políticas RLS robustas correspondientes.
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-5 mt-4">
                  <button
                    onClick={() => setActiveTab('campos')}
                    className="text-slate-500 hover:text-slate-800 text-xs font-bold flex items-center gap-1 cursor-pointer transition"
                  >
                    Regresar a Campos
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* GUARDADO DE RECETA COMPLETA */}
          <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex items-center justify-between">
            <span className="text-[11px] text-slate-400 italic">
              * Cambios guardados localmente para pruebas de renderizado instantáneo.
            </span>
            <button
              onClick={handleSaveModulo}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-5 py-2.5 rounded-lg cursor-pointer transition flex items-center gap-2 shadow-sm"
            >
              {saveSuccess ? (
                <>
                  <Check size={15} /> ¡Guardado Exitosamente!
                </>
              ) : (
                <>
                  <Save size={15} /> Guardar Receta del Módulo
                </>
              )}
            </button>
          </div>
        </div>

        {/* LADO DERECHO: LIVE PREVIEW & DOCUMENTACIÓN */}
        <div className="lg:col-span-5 space-y-6">
          {/* Tarjeta de visualización dinámica de la Receta JSON */}
          <div className="bg-slate-900 text-white rounded-xl border border-slate-950 overflow-hidden shadow-md">
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between bg-slate-950/40">
              <span className="text-xs font-bold tracking-wider text-slate-400 uppercase flex items-center gap-2">
                <FileCode size={15} className="text-indigo-400" />
                Receta JSON del Chasis
              </span>
              <span className="text-[10px] bg-slate-800 text-slate-300 font-semibold px-2 py-0.5 rounded font-mono">
                metadata.json
              </span>
            </div>
            
            <div className="p-5 font-mono text-[11px] overflow-y-auto max-h-[300px] leading-relaxed text-slate-300 shadow-inner">
              <pre>{JSON.stringify({
                id: selectedModulo?.id || `mod-${slug || 'nuevo'}`,
                slug: slug || 'modulo-nuevo',
                nombre: nombre || 'Módulo Sin Nombre',
                icono,
                tipo_navegacion: tipoNavegacion,
                vista_defecto: vistaDefecto,
                descripcion: descripcion || '',
                campos: campos,
                submodulos_slugs: submodulosSlugs
              }, null, 2)}</pre>
            </div>
          </div>

          {/* Tarjeta Informativa de Arquitectura */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <Database size={16} className="text-indigo-600" />
              Flujo Arquitectónico Supabase
            </h3>

            <div className="relative border-l border-indigo-100 pl-4 space-y-4 text-xs">
              <div className="relative">
                <div className="absolute -left-[21px] top-0.5 bg-indigo-600 w-2.5 h-2.5 rounded-full ring-4 ring-indigo-50"></div>
                <p className="font-bold text-slate-800">1. Definición JSON</p>
                <p className="text-slate-500 text-[11px] mt-0.5 leading-normal">
                  La estructura de columnas del módulo se guarda como un esquema JSON reactivo en la tabla <code className="bg-slate-100 text-slate-700 px-1 rounded font-mono">modulos_sistema</code>.
                </p>
              </div>

              <div className="relative">
                <div className="absolute -left-[21px] top-0.5 bg-indigo-600 w-2.5 h-2.5 rounded-full ring-4 ring-indigo-50"></div>
                <p className="font-bold text-slate-800">2. Generación Física (SQL)</p>
                <p className="text-slate-500 text-[11px] mt-0.5 leading-normal">
                  Copias el script SQL y creas la tabla real <code className="bg-slate-100 text-slate-700 px-1 rounded font-mono">app_mod_&lt;slug&gt;</code> en Supabase, estableciendo las relaciones foráneas automáticas.
                </p>
              </div>

              <div className="relative">
                <div className="absolute -left-[21px] top-0.5 bg-indigo-600 w-2.5 h-2.5 rounded-full ring-4 ring-indigo-50"></div>
                <p className="font-bold text-slate-800">3. Seguridad RLS Granular</p>
                <p className="text-slate-500 text-[11px] mt-0.5 leading-normal">
                  Las políticas RLS consultan dinámicamente el helper <code className="bg-slate-100 text-indigo-600 px-1 rounded font-mono">check_modulo_permiso()</code>, vinculando las solicitudes de los usuarios autenticados con la matriz de permisos RBAC.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
