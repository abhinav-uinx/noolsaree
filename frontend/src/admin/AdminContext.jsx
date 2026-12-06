import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { adminLogout, adminMe } from './api';

const Ctx = createContext(null);
export const useAdmin = () => useContext(Ctx);

/** Holds the signed-in admin (checked with the backend on load). */
export function AdminProvider({ children }) {
  const [state, setState] = useState({ loading: true, admin: null });
  const refresh = useCallback(async () => {
    try { const r = await adminMe(); setState({ loading: false, admin: r.admin }); }
    catch { setState({ loading: false, admin: null }); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  const logout = async () => { try { await adminLogout(); } finally { setState({ loading: false, admin: null }); } };
  return <Ctx.Provider value={{ ...state, refresh, logout }}>{children}</Ctx.Provider>;
}
