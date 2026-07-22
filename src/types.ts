/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type TipoCampo = 'text' | 'number' | 'date' | 'select' | 'boolean' | 'relation';

export type FormatoNumero = 'currency' | 'decimal' | 'integer';

export interface Campo {
  key: string;
  label: string;
  tipo: TipoCampo;
  requerido: boolean;
  mostrar_en_tabla: boolean;
  
  // Configuración para relación
  modulo_target?: string; // slug del módulo referenciado
  campo_mostrar?: string; // key del campo a mostrar del módulo target

  // Configuración para números
  number_formato?: FormatoNumero;
  number_decimales?: number;
  number_min?: number;
  number_max?: number;

  // Campos calculados
  formula?: string; // Ejemplo: "{cantidad} * {precio_unitario}"

  // Opciones para tipo select
  opciones?: string[];
}

export type TipoNavegacion = 'estandar' | 'contenedor' | 'tabs';
export type VistaDefecto = 'tabla' | 'kanban' | 'kpis';

export interface Modulo {
  id: string;
  slug: string;
  nombre: string;
  icono: string; // Nombre del icono de Lucide (ej: "Briefcase")
  grupo_slug?: string; // Slug del grupo padre (para agrupar en sidebar)
  tipo_navegacion: TipoNavegacion;
  vista_defecto: VistaDefecto;
  campos: Campo[];
  descripcion?: string;
  
  // Si es contenedor o tabs, lista de slugs de módulos contenidos
  submodulos_slugs?: string[];
  created_at: string;
}

export interface Rol {
  id: string;
  nombre: string;
  descripcion: string;
}

export interface Usuario {
  id: string;
  email: string;
  rol_id: string;
}

export interface PermisoModulo {
  id: string;
  role_id: string;
  modulo_slug: string;
  can_read: boolean;
  can_create: boolean;
  can_update: boolean;
  can_delete: boolean;
}

export interface Registro {
  id: string;
  created_at: string;
  created_by?: string;
  updated_at?: string;
  [key: string]: any; // Valores de los campos dinámicos
}
