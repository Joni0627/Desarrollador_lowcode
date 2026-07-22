/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Evalúa una expresión de fórmula matemática basada en los valores actuales del registro.
 * Reemplaza tokens del tipo `{nombre_campo}` con sus valores numéricos y calcula el resultado.
 * Sanitiza rigurosamente la expresión antes del cálculo para evitar inyecciones.
 */
export function evaluateFormula(formula: string, data: Record<string, any>): number {
  if (!formula) return 0;
  
  try {
    let expression = formula;
    
    // Buscar todos los marcadores entre llaves {}
    const matches = formula.match(/\{([a-zA-Z0-9_\-]+)\}/g);
    if (matches) {
      for (const match of matches) {
        const fieldKey = match.slice(1, -1);
        const rawValue = data[fieldKey];
        
        // Convertir a número válido, ignorando nulos, vacíos y no-numéricos
        let valNum = 0;
        if (rawValue !== undefined && rawValue !== null && rawValue !== '') {
          const parsed = parseFloat(String(rawValue).replace(/[^\d.-]/g, ''));
          if (!isNaN(parsed)) {
            valNum = parsed;
          }
        }
        
        // Escapar regex y reemplazar todas las ocurrencias del token
        const escapedMatch = match.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
        expression = expression.replace(new RegExp(escapedMatch, 'g'), valNum.toString());
      }
    }

    // Sanitizar la expresión resultante: Permitir SOLAMENTE números, decimales,
    // operadores aritméticos básicos (+, -, *, /), espacios y paréntesis.
    const cleanExpression = expression.replace(/[^0-9+\-*/().\s]/g, '');
    
    if (!cleanExpression.trim()) {
      return 0;
    }

    // Evaluar la expresión segura de forma autónoma
    const result = new Function(`return (${cleanExpression})`)();
    
    if (typeof result === 'number' && isFinite(result)) {
      return result;
    }
    
    return 0;
  } catch (err) {
    console.warn('Error calculando la fórmula:', formula, err);
    return 0;
  }
}
