import { createContext, useContext } from 'react';
import type { Me, WhyClosed } from '@/api/admin';

type Admin = {
  me: Me;
  /** For when the server no longer lets them in. */
  close: (why: WhyClosed) => void;
};

export const AdminContext = createContext<Admin | null>(null);

export function useAdmin(): Admin {
  const admin = useContext(AdminContext);
  if (!admin) throw new Error('Not in the admin panel');
  return admin;
}
