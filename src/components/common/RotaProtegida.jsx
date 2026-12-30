import React from 'react';
import { Navigate } from 'react-router-dom';
import { usePermissoes } from '@/contexts/PermissaoContext';
import { primeiraRotaPermitida } from '@/services/permissoes';

export default function RotaProtegida({ permissao, children }) {
  const { pode, papel, permissoesExtras, carregandoAcesso } = usePermissoes();

  if (carregandoAcesso) return null;

  if (permissao && !pode(permissao)) {
    const destino = primeiraRotaPermitida(papel, permissoesExtras);
    return <Navigate to={destino} replace />;
  }

  return children;
}
