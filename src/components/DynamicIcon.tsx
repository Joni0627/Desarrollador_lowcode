/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as Icons from 'lucide-react';

interface DynamicIconProps {
  name: string;
  className?: string;
  size?: number;
}

export function DynamicIcon({ name, className = '', size = 20 }: DynamicIconProps) {
  // Buscar el componente por su nombre en el diccionario de iconos de Lucide
  const IconComponent = (Icons as any)[name];

  if (!IconComponent) {
    // Si no se encuentra, retornar el icono de carpeta/archivo por defecto
    const Fallback = Icons.Folder;
    return <Fallback className={className} size={size} />;
  }

  return <IconComponent className={className} size={size} />;
}
