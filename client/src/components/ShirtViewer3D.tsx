import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import type { Shirt } from '@/types';
import { mediaUrl } from '@/utils/api';
import type { ShirtShape } from '@/three/buildShirt';
import { isBuilding, useRebuildModel3d } from '@/hooks/shirts';
import { useT } from '@/contexts/LocaleContext';
import NeckEditor from '@/components/NeckEditor';
import { Bar, MarkedShirt } from '@/components/MarkedShirt';
import ShirtViewer3DLegacy from '@/components/ShirtViewer3DLegacy';
import { FilterButton, Loading } from '@/components/ui';

const Wrap = styled.div`
  position: relative;
  height: 100%;
`;

/** Camisas com modelo preparado (uploads/3d/<id>/) usam o visualizador novo; as demais, o genérico. */
export default function ShirtViewer3D({ shirt, focus = null }: { shirt: Shirt; focus?: string | null }) {
  const { t } = useT();
  const [adjusting, setAdjusting] = useState(false);
  const rebuild = useRebuildModel3d(shirt.id);
  const status = shirt.model3dStatus;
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

  const tools = (
    <>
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
    </>
  );
  return (
    <Wrap>
      {shirt.model3d && shape.isPending ? (
        <Loading />
      ) : shape.data ? (
        <MarkedShirt shirt={shirt} base={base} shape={shape.data} focus={focus}>
          {tools}
        </MarkedShirt>
      ) : (
        <>
          <ShirtViewer3DLegacy shirt={shirt} />
          <Bar>{tools}</Bar>
        </>
      )}
      {adjusting && <NeckEditor shirtId={shirt.id} onClose={() => setAdjusting(false)} />}
    </Wrap>
  );
}
