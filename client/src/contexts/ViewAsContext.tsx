import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { setViewAs, type ViewAs } from '@/utils/api';

const ViewAsContext = createContext<{ viewAs: ViewAs | null; see: (as: ViewAs | null) => void }>({ viewAs: null, see: () => {} });

/** O dono andando pelo próprio museu como visitante. Quem decide o que aparece é o servidor. */
export function ViewAsProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [viewAs, setState] = useState<ViewAs | null>(null);
  const value = useMemo(
    () => ({
      viewAs,
      see(as: ViewAs | null) {
        setViewAs(as);
        setState(as);
        // o que está guardado foi respondido pra outra pessoa
        void queryClient.resetQueries();
      },
    }),
    [viewAs, queryClient]
  );
  useEffect(() => () => setViewAs(null), []);
  return <ViewAsContext.Provider value={value}>{children}</ViewAsContext.Provider>;
}
export const useViewAs = () => useContext(ViewAsContext);
