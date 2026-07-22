/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { SimulationHeader } from './components/SimulationHeader';
import { BuilderConsole } from './components/BuilderConsole';
import { RbacConsole } from './components/RbacConsole';
import { DynamicScreen } from './components/DynamicScreen';
import { DatabaseService } from './lib/supabase/client';
import { Modulo } from './types';
import { RefreshCw, LayoutDashboard } from 'lucide-react';

export default function App() {
  const [route, setRoute] = useState<string>('');
  const [firstLoad, setFirstLoad] = useState(true);

  // Sincronizar el estado de React con el hash de la URL
  useEffect(() => {
    const handleHashChange = () => {
      // Obtener el hash removiendo el símbolo '#' inicial
      let currentHash = window.location.hash.replace(/^#\/?/, '');
      
      // Ruta por defecto si está vacío
      if (!currentHash) {
        currentHash = 'admin/builder';
        window.location.hash = '#/admin/builder';
      }
      
      setRoute(currentHash);
    };

    // Registrar evento y evaluar hash inicial
    window.addEventListener('hashchange', handleHashChange);
    handleHashChange();
    setFirstLoad(false);

    return () => {
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  const handleNavigate = (newRoute: string) => {
    window.location.hash = `#/${newRoute}`;
  };

  if (firstLoad) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center space-y-4">
        <RefreshCw className="animate-spin text-indigo-600" size={36} />
        <p className="text-sm text-slate-500 font-semibold uppercase tracking-wider">Cargando Chasis Low-Code...</p>
      </div>
    );
  }

  // Resolver qué panel principal renderizar en el Chasis
  const renderContent = () => {
    if (route === 'admin/builder') {
      return <BuilderConsole />;
    }
    
    if (route === 'admin/rbac') {
      return <RbacConsole />;
    }
    
    if (route.startsWith('m/')) {
      const slug = route.substring(2); // Obtener slug removiendo el "m/"
      return <DynamicScreen slug={slug} onNavigate={handleNavigate} />;
    }

    // Ruta fallida o de bienvenida general
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-6">
        <div className="w-16 h-16 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center mx-auto border border-indigo-100">
          <LayoutDashboard size={28} />
        </div>
        <div className="space-y-2">
          <h3 className="text-lg font-black text-slate-900">Bienvenido al Chasis Low-Code</h3>
          <p className="text-xs text-slate-500 leading-relaxed">
            Esta plataforma te permite definir módulos de negocio con campos, relaciones y cálculos personalizados de forma completamente interactiva.
          </p>
        </div>
        <button
          onClick={() => handleNavigate('admin/builder')}
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-5 py-2.5 rounded-lg transition"
        >
          Ir al Constructor de Módulos
        </button>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans select-none antialiased text-slate-800">
      
      {/* 1. Barra de Simulación Superior (Fijada en el Layout) */}
      <SimulationHeader />

      {/* 2. Cuerpo del Chasis con Sidebar y Panel de Contenido */}
      <div className="flex-1 flex overflow-hidden">
        
        {/* Sidebar izquierdo (Reactivo a módulos y roles) */}
        <Sidebar currentRoute={route} onNavigate={handleNavigate} />

        {/* Panel principal de contenido scrollable */}
        <main className="flex-1 overflow-y-auto px-6 py-8">
          <div className="max-w-7xl mx-auto space-y-6">
            {renderContent()}
          </div>
        </main>
      </div>
    </div>
  );
}
