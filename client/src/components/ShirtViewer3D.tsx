import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import type { Shirt } from '@/types';
import { mediaUrl } from '@/utils/api';
import type { ShirtShape } from '@/three/buildShirt';
import { isBuilding, useRebuildModel3d } from '@/hooks/shirts';
import { useT } from '@/contexts/LocaleContext';
import NeckEditor from '@/components/NeckEditor';
import Shirt3D from '@/components/Shirt3D';
import ShirtViewer3DLegacy from '@/components/ShirtViewer3DLegacy';
import { FilterButton, Loading } from '@/components/ui';

const Wrap = styled.div`
  position: relative;
  height: 100%;
`;
const Bar = styled.div`
  position: absolute;
  inset: 12px 12px auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  pointer-events: none;

  > * {
    pointer-events: auto;
  }
  p {
    margin: 0 auto;
    padding: 6px 12px;
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--ink-2);
    font-size: var(--text-sm);
    text-align: center;
  }
  button {
    background: var(--surface);
  }
`;

/** Camisas com modelo preparado (uploads/3d/<id>/) usam o visualizador novo; as demais, o genérico. */
function Model({ shirt }: { shirt: Shirt }) {
  const base = mediaUrl(`/uploads/3d/${shirt.id}`);
  const shape = useQuery({
    queryKey: ['shape3d', shirt.id, shirt.model3dVersion],
    queryFn: async () => {
      const res = await fetch(`${base}/shape.json`, { cache: 'no-cache' });
      return res.ok ? ((await res.json()) as ShirtShape) : null;
    },
    enabled: shirt.model3d,
    staleTime: Infinity,
  });
  if (!shirt.model3d) return <ShirtViewer3DLegacy shirt={shirt} />;
  if (shape.isPending) return <Loading />;
  return shape.data ? <Shirt3D base={base} shape={shape.data} /> : <ShirtViewer3DLegacy shirt={shirt} />;
}

export default function ShirtViewer3D({ shirt }: { shirt: Shirt }) {
  const { t } = useT();
  const [adjusting, setAdjusting] = useState(false);
  const rebuild = useRebuildModel3d(shirt.id);
  const status = shirt.model3dStatus;

  return (
    <Wrap>
      <Model shirt={shirt} />
      <Bar>
        {isBuilding(shirt) && <p role="status">{t(status === 'queued' ? 'viewer.queued' : 'viewer.building')}</p>}
        {shirt.isMine && status === 'failed' && (
          <>
            <p role="status">{t('viewer.failed')}</p>
            <FilterButton disabled={rebuild.isPending} onClick={() => rebuild.mutate(undefined)}>
              {t('viewer.retry')}
            </FilterButton>
          </>
        )}
        {shirt.canAdjustNeck && status === 'ready' && <FilterButton onClick={() => setAdjusting(true)}>{t('viewer.adjustNeck')}</FilterButton>}
      </Bar>
      {adjusting && <NeckEditor shirtId={shirt.id} onClose={() => setAdjusting(false)} />}
    </Wrap>
  );
}
