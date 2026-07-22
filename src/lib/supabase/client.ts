/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { createClient } from '@supabase/supabase-js';
import { Modulo, Rol, PermisoModulo, Usuario, Registro } from '../../types';

// Leer variables de entorno (Vite usa import.meta.env)
const SUPABASE_URL = (((import.meta as any).env?.VITE_SUPABASE_URL) || '').trim();
const SUPABASE_ANON_KEY = (((import.meta as any).env?.VITE_SUPABASE_ANON_KEY) || '').trim();

// Inicializar el cliente oficial solo si están las variables configuradas
export const supabase = SUPABASE_URL && SUPABASE_ANON_KEY 
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) 
  : null;

// ==========================================
// MOCK DATA INICIAL (Simulador)
// ==========================================

const DEFAULT_ROLES: Rol[] = [
  { id: 'rol-admin', nombre: 'Administrador', descripcion: 'Control total de módulos, permisos y registros.' },
  { id: 'rol-editor', nombre: 'Editor', descripcion: 'Puede consultar, crear y modificar datos de negocio.' },
  { id: 'rol-viewer', nombre: 'Lector', descripcion: 'Solo puede consultar información sin realizar cambios.' }
];

const DEFAULT_USUARIOS: Usuario[] = [
  { id: 'usr-1', email: 'admin@empresa.com', rol_id: 'rol-admin' },
  { id: 'usr-2', email: 'editor@empresa.com', rol_id: 'rol-editor' },
  { id: 'usr-3', email: 'viewer@empresa.com', rol_id: 'rol-viewer' }
];

const DEFAULT_MODULOS: Modulo[] = [];

const DEFAULT_PERMISOS: PermisoModulo[] = [];
// Rellenar permisos por defecto: admin tiene todo, editor tiene can_read/create/update, viewer solo read
DEFAULT_ROLES.forEach(rol => {
  DEFAULT_MODULOS.forEach(mod => {
    DEFAULT_PERMISOS.push({
      id: `perm-${rol.id}-${mod.slug}`,
      role_id: rol.id,
      modulo_slug: mod.slug,
      can_read: true,
      can_create: rol.id !== 'rol-viewer',
      can_update: rol.id !== 'rol-viewer',
      can_delete: rol.id === 'rol-admin'
    });
  });
});

const DEFAULT_REGISTROS: { [key: string]: Registro[] } = {};

// ==========================================
// INICIALIZACIÓN DE LOCAL STORAGE STORE
// ==========================================

const initLocalStorage = () => {
  if (!localStorage.getItem('chasis_roles')) {
    localStorage.setItem('chasis_roles', JSON.stringify(DEFAULT_ROLES));
  }
  if (!localStorage.getItem('chasis_usuarios')) {
    localStorage.setItem('chasis_usuarios', JSON.stringify(DEFAULT_USUARIOS));
  }
  if (!localStorage.getItem('chasis_modulos')) {
    localStorage.setItem('chasis_modulos', JSON.stringify(DEFAULT_MODULOS));
  }
  if (!localStorage.getItem('chasis_permisos')) {
    localStorage.setItem('chasis_permisos', JSON.stringify(DEFAULT_PERMISOS));
  }
  if (!localStorage.getItem('chasis_registros')) {
    localStorage.setItem('chasis_registros', JSON.stringify(DEFAULT_REGISTROS));
  }
  if (!localStorage.getItem('chasis_current_user')) {
    localStorage.setItem('chasis_current_user', JSON.stringify(DEFAULT_USUARIOS[0])); // Por defecto admin
  }
};

// Asegurar ejecución segura del lado del cliente
if (typeof window !== 'undefined') {
  initLocalStorage();
}

// ==========================================
// SERVICIO DE ABSTRACCIÓN UNIFICADO
// ==========================================

export const DatabaseService = {
  isSupabaseConfigured(): boolean {
    return !!supabase;
  },

  getSupabaseConfig() {
    return {
      url: SUPABASE_URL,
      key: SUPABASE_ANON_KEY ? 'Configurada (Anon Key)' : 'No configurada'
    };
  },

  // -----------------------
  // ROL ACTUAL DEL USUARIO LOGUEADO
  // -----------------------
  async getCurrentUser(): Promise<Usuario> {
    if (typeof window === 'undefined') return DEFAULT_USUARIOS[0];
    const usr = localStorage.getItem('chasis_current_user');
    return usr ? JSON.parse(usr) : DEFAULT_USUARIOS[0];
  },

  async setCurrentUser(usuario: Usuario): Promise<void> {
    if (typeof window !== 'undefined') {
      localStorage.setItem('chasis_current_user', JSON.stringify(usuario));
      // Despachar evento para notificar cambio a componentes React
      window.dispatchEvent(new Event('chasis_auth_change'));
    }
  },

  async getUsuarios(): Promise<Usuario[]> {
    if (typeof window === 'undefined') return DEFAULT_USUARIOS;
    const items = localStorage.getItem('chasis_usuarios');
    return items ? JSON.parse(items) : DEFAULT_USUARIOS;
  },

  async updateUsuarioRol(userId: string, rolId: string): Promise<void> {
    if (typeof window === 'undefined') return;
    const usrs = await this.getUsuarios();
    const actualizados = usrs.map(u => u.id === userId ? { ...u, rol_id: rolId } : u);
    localStorage.setItem('chasis_usuarios', JSON.stringify(actualizados));

    // Si modificamos el usuario activo, actualizarlo también
    const active = await this.getCurrentUser();
    if (active.id === userId) {
      await this.setCurrentUser({ ...active, rol_id: rolId });
    }
  },

  // -----------------------
  // OPERACIONES CON MÓDULOS
  // -----------------------
  async getModulos(): Promise<Modulo[]> {
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('modulos_sistema')
          .select('*')
          .order('created_at', { ascending: true });
        if (error) throw error;
        // Transformar esquema si es necesario
        return data as Modulo[];
      } catch (e) {
        console.warn('Fallo consultando Supabase, usando fallback local:', e);
      }
    }
    const items = localStorage.getItem('chasis_modulos');
    return items ? JSON.parse(items) : DEFAULT_MODULOS;
  },

  async saveModulo(modulo: Modulo): Promise<void> {
    if (supabase) {
      try {
        const { error } = await supabase
          .from('modulos_sistema')
          .upsert({
            id: modulo.id,
            slug: modulo.slug,
            nombre: modulo.nombre,
            icono: modulo.icono,
            grupo_slug: modulo.grupo_slug,
            tipo_navegacion: modulo.tipo_navegacion,
            vista_defecto: modulo.vista_defecto,
            esquema: JSON.stringify(modulo.campos),
            submodulos_slugs: modulo.submodulos_slugs,
            descripcion: modulo.descripcion,
            created_at: modulo.created_at
          });
        if (error) throw error;
      } catch (e) {
        console.error('Error insertando en Supabase:', e);
      }
    }

    // Guardar en simulador local
    const modulos = await this.getModulos();
    const index = modulos.findIndex(m => m.slug === modulo.slug);
    if (index >= 0) {
      modulos[index] = modulo;
    } else {
      modulos.push(modulo);
    }
    localStorage.setItem('chasis_modulos', JSON.stringify(modulos));

    // Asegurar que existan permisos para los roles sobre este nuevo módulo
    const roles = await this.getRoles();
    const permisos = await this.getPermisosModulos();
    let nuevosPermisosAgregados = false;
    
    roles.forEach(rol => {
      const existe = permisos.some(p => p.role_id === rol.id && p.modulo_slug === modulo.slug);
      if (!existe) {
        permisos.push({
          id: `perm-${rol.id}-${modulo.slug}`,
          role_id: rol.id,
          modulo_slug: modulo.slug,
          can_read: true,
          can_create: rol.id !== 'rol-viewer',
          can_update: rol.id !== 'rol-viewer',
          can_delete: rol.id === 'rol-admin'
        });
        nuevosPermisosAgregados = true;
      }
    });

    if (nuevosPermisosAgregados) {
      localStorage.setItem('chasis_permisos', JSON.stringify(permisos));
    }
  },

  async deleteModulo(slug: string): Promise<void> {
    if (supabase) {
      try {
        const { error } = await supabase
          .from('modulos_sistema')
          .delete()
          .eq('slug', slug);
        if (error) throw error;
      } catch (e) {
        console.error('Error eliminando en Supabase:', e);
      }
    }

    const modulos = await this.getModulos();
    const filtrados = modulos.filter(m => m.slug !== slug);
    localStorage.setItem('chasis_modulos', JSON.stringify(filtrados));

    // Limpiar permisos vinculados
    const permisos = await this.getPermisosModulos();
    const permisosFiltrados = permisos.filter(p => p.modulo_slug !== slug);
    localStorage.setItem('chasis_permisos', JSON.stringify(permisosFiltrados));

    // Limpiar registros vinculados
    const regs = localStorage.getItem('chasis_registros');
    if (regs) {
      const jsonRegs = JSON.parse(regs);
      delete jsonRegs[slug];
      localStorage.setItem('chasis_registros', JSON.stringify(jsonRegs));
    }
  },

  // -----------------------
  // ROLES Y MATRIZ DE PERMISOS
  // -----------------------
  async getRoles(): Promise<Rol[]> {
    if (supabase) {
      try {
        const { data, error } = await supabase.from('roles').select('*');
        if (error) throw error;
        return data;
      } catch (e) {
        // Fallback
      }
    }
    const items = localStorage.getItem('chasis_roles');
    return items ? JSON.parse(items) : DEFAULT_ROLES;
  },

  async getPermisosModulos(): Promise<PermisoModulo[]> {
    if (supabase) {
      try {
        const { data, error } = await supabase.from('permisos_modulos').select('*');
        if (error) throw error;
        return data;
      } catch (e) {
        // Fallback
      }
    }
    const items = localStorage.getItem('chasis_permisos');
    return items ? JSON.parse(items) : DEFAULT_PERMISOS;
  },

  async savePermisosModulos(permisos: PermisoModulo[]): Promise<void> {
    if (supabase) {
      try {
        const { error } = await supabase.from('permisos_modulos').upsert(permisos);
        if (error) throw error;
      } catch (e) {
        console.error(e);
      }
    }
    localStorage.setItem('chasis_permisos', JSON.stringify(permisos));
    // Despachar evento para forzar recarga en sidebar y páginas
    window.dispatchEvent(new Event('chasis_permisos_change'));
  },

  // -----------------------
  // CRUD DE REGISTROS DINÁMICOS
  // -----------------------
  async getRegistros(moduloSlug: string): Promise<Registro[]> {
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from(`app_mod_${moduloSlug.replace(/-/g, '_')}`)
          .select('*')
          .order('created_at', { ascending: false });
        if (error) throw error;
        return data;
      } catch (e) {
        // Fallback
      }
    }

    const regsString = localStorage.getItem('chasis_registros');
    const allRegs = regsString ? JSON.parse(regsString) : DEFAULT_REGISTROS;
    return allRegs[moduloSlug] || [];
  },

  async saveRegistro(moduloSlug: string, registro: Registro): Promise<void> {
    if (supabase) {
      try {
        const { error } = await supabase
          .from(`app_mod_${moduloSlug.replace(/-/g, '_')}`)
          .upsert({
            ...registro,
            updated_at: new Date().toISOString()
          });
        if (error) throw error;
      } catch (e) {
        console.error('Error insertando registro real en Supabase:', e);
      }
    }

    const regsString = localStorage.getItem('chasis_registros');
    const allRegs = regsString ? JSON.parse(regsString) : DEFAULT_REGISTROS;
    if (!allRegs[moduloSlug]) {
      allRegs[moduloSlug] = [];
    }

    const modRegs = allRegs[moduloSlug];
    const index = modRegs.findIndex((r: any) => r.id === registro.id);
    if (index >= 0) {
      modRegs[index] = { ...modRegs[index], ...registro, updated_at: new Date().toISOString() };
    } else {
      modRegs.push({
        ...registro,
        created_at: registro.created_at || new Date().toISOString()
      });
    }

    allRegs[moduloSlug] = modRegs;
    localStorage.setItem('chasis_registros', JSON.stringify(allRegs));
  },

  async deleteRegistro(moduloSlug: string, id: string): Promise<void> {
    if (supabase) {
      try {
        const { error } = await supabase
          .from(`app_mod_${moduloSlug.replace(/-/g, '_')}`)
          .delete()
          .eq('id', id);
        if (error) throw error;
      } catch (e) {
        console.error('Error eliminando registro en Supabase:', e);
      }
    }

    const regsString = localStorage.getItem('chasis_registros');
    const allRegs = regsString ? JSON.parse(regsString) : DEFAULT_REGISTROS;
    if (allRegs[moduloSlug]) {
      allRegs[moduloSlug] = allRegs[moduloSlug].filter((r: any) => r.id !== id);
      localStorage.setItem('chasis_registros', JSON.stringify(allRegs));
    }
  },

  // -----------------------
  // SEED DE REESTABLECIMIENTO
  // -----------------------
  resetSimulationToDefault() {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('chasis_roles');
      localStorage.removeItem('chasis_usuarios');
      localStorage.removeItem('chasis_modulos');
      localStorage.removeItem('chasis_permisos');
      localStorage.removeItem('chasis_registros');
      localStorage.removeItem('chasis_current_user');
      initLocalStorage();
      window.location.reload();
    }
  }
};
