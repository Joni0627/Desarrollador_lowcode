/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Modulo, Campo } from '../types';

/**
 * Genera el script SQL inicial para configurar la base de datos base en Supabase.
 * Crea los esquemas de roles, usuarios_roles, permisos_modulos y funciones RLS helpers.
 */
export function generateBaseDatabaseSQL(): string {
  return `-- =========================================================================
-- ESQUEMA BASE DE DATOS - CHASIS LOW-CODE (SUPABASE)
-- Ejecutar en el SQL Editor de Supabase
-- =========================================================================

-- 1. Crear tabla de roles
CREATE TABLE IF NOT EXISTS public.roles (
    id TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    descripcion TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Habilitar RLS en roles
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;

-- Politica de lectura de roles
CREATE POLICY "Permitir lectura de roles a usuarios autenticados" ON public.roles
    FOR SELECT TO authenticated USING (true);


-- 2. Crear tabla de asignación de usuarios y roles
CREATE TABLE IF NOT EXISTS public.usuarios_roles (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    role_id TEXT NOT NULL REFERENCES public.roles(id) ON DELETE RESTRICT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Habilitar RLS en usuarios_roles
ALTER TABLE public.usuarios_roles ENABLE ROW LEVEL SECURITY;

-- Politicas para usuarios_roles
CREATE POLICY "Permitir lectura de usuarios_roles a todos los autenticados" ON public.usuarios_roles
    FOR SELECT TO authenticated USING (true);

CREATE POLICY "Solo administradores pueden modificar usuarios_roles" ON public.usuarios_roles
    FOR ALL TO authenticated USING (
        EXISTS (
            SELECT 1 FROM public.usuarios_roles ur 
            WHERE ur.user_id = auth.uid() AND ur.role_id = 'rol-admin'
        )
    );


-- 3. Crear tabla para almacenar las recetas de los Módulos
CREATE TABLE IF NOT EXISTS public.modulos_sistema (
    id TEXT PRIMARY KEY,
    slug TEXT UNIQUE NOT NULL,
    nombre TEXT NOT NULL,
    icono TEXT NOT NULL,
    grupo_slug TEXT,
    tipo_navegacion TEXT NOT NULL, -- 'estandar', 'contenedor', 'tabs'
    vista_defecto TEXT NOT NULL,   -- 'tabla', 'kanban', 'kpis'
    esquema JSONB NOT NULL,        -- Campos en formato JSON
    submodulos_slugs TEXT[],       -- Slugs hijos
    descripcion TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Habilitar RLS en modulos_sistema
ALTER TABLE public.modulos_sistema ENABLE ROW LEVEL SECURITY;

-- Politicas para modulos_sistema
CREATE POLICY "Permitir lectura de modulos a usuarios autenticados" ON public.modulos_sistema
    FOR SELECT TO authenticated USING (true);

CREATE POLICY "Solo administradores pueden gestionar modulos" ON public.modulos_sistema
    FOR ALL TO authenticated USING (
        EXISTS (
            SELECT 1 FROM public.usuarios_roles ur 
            WHERE ur.user_id = auth.uid() AND ur.role_id = 'rol-admin'
        )
    );


-- 4. Crear tabla de permisos por módulo y rol (Matriz RBAC)
CREATE TABLE IF NOT EXISTS public.permisos_modulos (
    id TEXT PRIMARY KEY,
    role_id TEXT NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
    modulo_slug TEXT NOT NULL,
    can_read BOOLEAN NOT NULL DEFAULT false,
    can_create BOOLEAN NOT NULL DEFAULT false,
    can_update BOOLEAN NOT NULL DEFAULT false,
    can_delete BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    UNIQUE(role_id, modulo_slug)
);

-- Habilitar RLS en permisos_modulos
ALTER TABLE public.permisos_modulos ENABLE ROW LEVEL SECURITY;

-- Politicas para permisos_modulos
CREATE POLICY "Permitir lectura de permisos a usuarios autenticados" ON public.permisos_modulos
    FOR SELECT TO authenticated USING (true);

CREATE POLICY "Solo administradores pueden gestionar la matriz de permisos" ON public.permisos_modulos
    FOR ALL TO authenticated USING (
        EXISTS (
            SELECT 1 FROM public.usuarios_roles ur 
            WHERE ur.user_id = auth.uid() AND ur.role_id = 'rol-admin'
        )
    );


-- -------------------------------------------------------------------------
-- 5. FUNCIÓN CENTRAL DE SEGURIDAD (RLS HELPER)
-- Permite validar dinámicamente el permiso del usuario actual
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_modulo_permiso(p_modulo_slug TEXT, p_accion TEXT)
RETURNS BOOLEAN AS $$
DECLARE
    v_user_id UUID;
    v_role_id TEXT;
    v_permiso_valido BOOLEAN := FALSE;
BEGIN
    -- Obtener UID del usuario autenticado en Supabase
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RETURN FALSE;
    END IF;

    -- Obtener el ID del rol asignado al usuario
    SELECT role_id INTO v_role_id 
    FROM public.usuarios_roles 
    WHERE user_id = v_user_id;

    -- Si no tiene rol asignado, denegar por seguridad
    IF v_role_id IS NULL THEN
        RETURN FALSE;
    END IF;

    -- Bypass inmediato para el rol de Administrador
    IF v_role_id = 'rol-admin' THEN
        RETURN TRUE;
    END IF;

    -- Consultar matriz de permisos según la acción solicitada
    CASE p_accion
        WHEN 'read' THEN
            SELECT can_read INTO v_permiso_valido 
            FROM public.permisos_modulos 
            WHERE role_id = v_role_id AND modulo_slug = p_modulo_slug;
        WHEN 'create' THEN
            SELECT can_create INTO v_permiso_valido 
            FROM public.permisos_modulos 
            WHERE role_id = v_role_id AND modulo_slug = p_modulo_slug;
        WHEN 'update' THEN
            SELECT can_update INTO v_permiso_valido 
            FROM public.permisos_modulos 
            WHERE role_id = v_role_id AND modulo_slug = p_modulo_slug;
        WHEN 'delete' THEN
            SELECT can_delete INTO v_permiso_valido 
            FROM public.permisos_modulos 
            WHERE role_id = v_role_id AND modulo_slug = p_modulo_slug;
        ELSE
            v_permiso_valido := FALSE;
    END CASE;

    RETURN COALESCE(v_permiso_valido, FALSE);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- 6. POBLAR SEMILLAS INICIALES DE ROLES
INSERT INTO public.roles (id, nombre, descripcion) VALUES
('rol-admin', 'Administrador', 'Control total de módulos, permisos y registros.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.roles (id, nombre, descripcion) VALUES
('rol-editor', 'Editor', 'Puede consultar, crear y modificar datos de negocio.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.roles (id, nombre, descripcion) VALUES
('rol-viewer', 'Lector', 'Solo puede consultar información sin realizar cambios.')
ON CONFLICT (id) DO NOTHING;


-- 7. DISPADOR AUTOMÁTICO PARA NUEVOS USUARIOS (TRIGGER)
-- Auto-asigna el rol 'rol-viewer' a cualquier usuario nuevo registrado en auth.users
CREATE OR REPLACE FUNCTION public.handle_new_user_role()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.usuarios_roles (user_id, role_id)
    VALUES (new.id, 'rol-viewer')
    ON CONFLICT (user_id) DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger sobre auth.users
-- Eliminar si ya existe
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_role();
`;
}

/**
 * Genera el script SQL para la tabla física específica de un módulo y habilita RLS.
 */
export function generateModuleSQL(modulo: Modulo): string {
  const tableName = `app_mod_${modulo.slug.replace(/-/g, '_')}`;
  
  // No requiere tabla física si es un módulo meramente contenedor de navegación
  if (modulo.tipo_navegacion === 'contenedor' || modulo.tipo_navegacion === 'tabs') {
    return `-- =========================================================================
-- MÓDULO: ${modulo.nombre} (Slug: ${modulo.slug})
-- Tipo de Navegación: "${modulo.tipo_navegacion.toUpperCase()}"
-- NOTA: Este es un módulo virtual / de navegación agrupada.
-- No requiere una tabla física en base de datos.
-- =========================================================================
-- Para agregarlo al menú, agrégalo a la tabla modulos_sistema:
INSERT INTO public.modulos_sistema (id, slug, nombre, icono, grupo_slug, tipo_navegacion, vista_defecto, esquema, submodulos_slugs, descripcion)
VALUES (
  'mod-${modulo.slug}',
  '${modulo.slug}',
  '${modulo.nombre}',
  '${modulo.icono}',
  ${modulo.grupo_slug ? `'${modulo.grupo_slug}'` : 'NULL'},
  '${modulo.tipo_navegacion}',
  '${modulo.vista_defecto}',
  '[]'::jsonb,
  ARRAY[${(modulo.submodulos_slugs || []).map(s => `'${s}'`).join(', ')}],
  '${modulo.descripcion || ''}'
) ON CONFLICT (slug) DO UPDATE SET
  nombre = EXCLUDED.nombre,
  icono = EXCLUDED.icono,
  tipo_navegacion = EXCLUDED.tipo_navegacion,
  submodulos_slugs = EXCLUDED.submodulos_slugs,
  descripcion = EXCLUDED.descripcion;
`;
  }

  let columnsSQL = '';
  const foreignKeys: string[] = [];

  modulo.campos.forEach((campo) => {
    // Si es una fórmula calculada, no necesita almacenarse en DB física, o se comenta
    if (campo.formula) {
      columnsSQL += `    -- Campo Calculado: ${campo.key} (${campo.label}) -> Fórmula: ${campo.formula}\n`;
      return;
    }

    let colType = 'TEXT';
    let defaultValue = 'NULL';

    switch (campo.tipo) {
      case 'number':
        colType = campo.number_formato === 'integer' ? 'INTEGER' : 'NUMERIC(15,4)';
        defaultValue = campo.requerido ? '0' : 'NULL';
        break;
      case 'date':
        colType = 'DATE';
        break;
      case 'boolean':
        colType = 'BOOLEAN';
        defaultValue = 'FALSE';
        break;
      case 'relation':
        colType = 'UUID'; // Supabase UUID primarios
        const targetTable = `app_mod_${(campo.modulo_target || '').replace(/-/g, '_')}`;
        foreignKeys.push(`FOREIGN KEY (${campo.key}) REFERENCES public.${targetTable}(id) ON DELETE SET NULL`);
        break;
      case 'select':
      case 'text':
      default:
        colType = 'TEXT';
        break;
    }

    const nullableConstraint = campo.requerido ? 'NOT NULL' : '';
    const defaultConstraint = defaultValue !== 'NULL' ? `DEFAULT ${defaultValue}` : '';

    // Escribir columna
    columnsSQL += `    ${campo.key} ${colType} ${nullableConstraint} ${defaultConstraint},\n`;
  });

  const fkSQL = foreignKeys.length > 0 ? `,\n    ` + foreignKeys.join(',\n    ') : '';

  return `-- =========================================================================
-- MÓDULO: ${modulo.nombre} (Tabla: public.${tableName})
-- Ejecutar en el SQL Editor de Supabase
-- =========================================================================

-- 1. Crear la Tabla física
CREATE TABLE IF NOT EXISTS public.${tableName} (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    
    -- Campos Dinámicos configurados en el JSON Builder
${columnsSQL}
    -- Auditoría y Claves Foráneas
    CONSTRAINT fk_created_by FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL${fkSQL}
);

-- 2. Habilitar Row Level Security (RLS)
ALTER TABLE public.${tableName} ENABLE ROW LEVEL SECURITY;

-- 3. Crear Políticas de Seguridad RLS Dinámicas cruzadas con RBAC
DROP POLICY IF EXISTS "RLS_SELECT_${tableName}" ON public.${tableName};
CREATE POLICY "RLS_SELECT_${tableName}" ON public.${tableName}
    FOR SELECT TO authenticated
    USING (public.check_modulo_permiso('${modulo.slug}', 'read'));

DROP POLICY IF EXISTS "RLS_INSERT_${tableName}" ON public.${tableName};
CREATE POLICY "RLS_INSERT_${tableName}" ON public.${tableName}
    FOR INSERT TO authenticated
    WITH CHECK (
        public.check_modulo_permiso('${modulo.slug}', 'create') 
        -- Forzar que created_by sea el usuario logueado
        -- AND (created_by IS NULL OR created_by = auth.uid())
    );

DROP POLICY IF EXISTS "RLS_UPDATE_${tableName}" ON public.${tableName};
CREATE POLICY "RLS_UPDATE_${tableName}" ON public.${tableName}
    FOR UPDATE TO authenticated
    USING (public.check_modulo_permiso('${modulo.slug}', 'update'))
    WITH CHECK (public.check_modulo_permiso('${modulo.slug}', 'update'));

DROP POLICY IF EXISTS "RLS_DELETE_${tableName}" ON public.${tableName};
CREATE POLICY "RLS_DELETE_${tableName}" ON public.${tableName}
    FOR DELETE TO authenticated
    USING (public.check_modulo_permiso('${modulo.slug}', 'delete'));


-- 4. Disparador de Actualización Automática de 'updated_at'
CREATE OR REPLACE FUNCTION public.update_${tableName}_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_${tableName}_updated_at ON public.${tableName};
CREATE TRIGGER trigger_update_${tableName}_updated_at
    BEFORE UPDATE ON public.${tableName}
    FOR EACH ROW EXECUTE FUNCTION public.update_${tableName}_updated_at();


-- 5. Registrar el módulo en la tabla general de definición
INSERT INTO public.modulos_sistema (id, slug, nombre, icono, grupo_slug, tipo_navegacion, vista_defecto, esquema, submodulos_slugs, descripcion)
VALUES (
  'mod-${modulo.slug}',
  '${modulo.slug}',
  '${modulo.nombre}',
  '${modulo.icono}',
  ${modulo.grupo_slug ? `'${modulo.grupo_slug}'` : 'NULL'},
  '${modulo.tipo_navegacion}',
  '${modulo.vista_defecto}',
  '${JSON.stringify(modulo.campos).replace(/'/g, "''")}'::jsonb,
  NULL,
  '${(modulo.descripcion || '').replace(/'/g, "''")}'
) ON CONFLICT (slug) DO UPDATE SET
  nombre = EXCLUDED.nombre,
  icono = EXCLUDED.icono,
  tipo_navegacion = EXCLUDED.tipo_navegacion,
  esquema = EXCLUDED.esquema,
  descripcion = EXCLUDED.descripcion;
`;
}
