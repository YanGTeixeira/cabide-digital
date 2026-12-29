import styled from 'styled-components';

const Svg = styled.svg`
  display: block;
  flex-shrink: 0;
`;

interface IconProps {
  size?: number;
  className?: string;
}

function base(paths: string) {
  return function Icon({ size = 18, className }: IconProps) {
    return (
      <Svg
        className={className}
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
        dangerouslySetInnerHTML={{ __html: paths }}
      />
    );
  };
}

export const ShirtIcon = base('<path d="M16 4l-4 3-4-3-5 3 2 4h3v10h8V11h3l2-4z"/>');
export const BellIcon = base('<path d="M6 9.500a6 6 0 0 1 12 0c0 5 2 6.500 2 6.500H4s2-1.500 2-6.500z"/><path d="M10 19.500a2.200 2.200 0 0 0 4 0"/>');
export const UserIcon = base('<circle cx="12" cy="8" r="3.4"/><path d="M5 20c1.2-4 4-6 7-6s5.8 2 7 6"/>');
export const LayersIcon = base('<path d="M12 3 3 8l9 5 9-5z"/><path d="M3 12l9 5 9-5M3 16l9 5 9-5"/>');
export const SearchIcon = base('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>');
export const PlusIcon = base('<path d="M12 5v14M5 12h14"/>');
export const HeartIcon = base('<path d="M12 21s-7-4.5-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6c-2.5 4.5-9.5 9-9.5 9z"/>');
export const CommentIcon = base('<path d="M21 11.5a8.4 8.4 0 0 1-8.9 8.4 9 9 0 0 1-3.8-.9L3 20l1.2-5.3A8.4 8.4 0 1 1 21 11.5z"/>');
export const CloseIcon = base('<path d="M18 6 6 18M6 6l12 12"/>');
export const EditIcon = base('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>');
export const TrophyIcon = base('<path d="M12 15a5 5 0 0 0 5-5V4H7v6a5 5 0 0 0 5 5z"/><path d="M8 21h8M12 17v4M6 5H4a2 2 0 0 0 0 4h2M18 5h2a2 2 0 0 1 0 4h-2"/>');
export const ChartIcon = base('<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>');
export const CalendarIcon = base('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 10h18M8 2v4M16 2v4"/>');
export const BarsIcon = base('<path d="M4 21V9M12 21V3M20 21v-7"/>');
export const StarIcon = base('<path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.3 5.9 20.6l1.4-6.8-5.1-4.7 6.9-.8z"/>');
export const CheckIcon = base('<path d="M20 6 9 17l-5-5"/>');
export const FlagIcon = base('<path d="M5 21V4M5 4h12l-2.500 4L17 12H5"/>');
export const LockIcon = base('<rect x="4" y="10" width="16" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>');
export const BoxIcon = base('<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>');
export const ArchiveIcon = base('<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8"/><path d="M10 13h4"/>');
export const BuildingIcon = base('<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 8h1M14 8h1M9 12h1M14 12h1M9 16h1M14 16h1"/>');
export const LeafIcon = base('<path d="M11 20A7 7 0 0 1 4 13V9a4 4 0 0 1 4-4h4a7 7 0 0 1 7 7v0a7 7 0 0 1-7 7h-1z"/><path d="M4 13c4-1 8-3 11-8"/>');
export const GemIcon = base('<path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20M11 3 8 9l4 12 4-12-3-6"/>');
export const ShieldIcon = base('<path d="M12 3l7 3v6c0 4.5-3 8-7 9-4-1-7-4.5-7-9V6z"/>');
export const LogOutIcon = base('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>');
export const ChatIcon = base('<path d="M21 11.5a8.4 8.4 0 0 1-8.9 8.4 9 9 0 0 1-3.8-.9L3 20l1.2-5.3A8.4 8.4 0 1 1 21 11.5z"/>');
export const PlayIcon = base('<path d="M8 5.500v13l10.500-6.500z"/>');
export const TurnIcon = base('<path d="M20 11a8 8 0 1 0-2.300 6.300"/><path d="M20.500 5v6h-6"/>');
export const LinkIcon = base('<path d="M14 5h5v5M19 5l-9 9"/><path d="M17 14v5H5V7h5"/>');
export const SendIcon = base('<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>');
export const ArrowLeftIcon = base('<path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/>');

export const UsersIcon = base('<circle cx="9" cy="8" r="3.2"/><path d="M2.5 20c1-3.8 3.600-5.600 6.500-5.600s5.500 1.800 6.500 5.600"/><path d="M16 5.200a3.200 3.200 0 0 1 0 5.800M18 14.800c1.900.8 3 2.500 3.600 5.200"/>');
export const CameraIcon = base('<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.500" r="3.500"/>');
export const TrashIcon = base('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>');
export const HangerIcon = base('<path d="M12 9V7.800c0-.9.600-1.300 1.200-1.800a2 2 0 1 0-3.200-1.600"/><path d="M12 9l9 6.800a1.200 1.200 0 0 1-.7 2.200H3.700a1.200 1.200 0 0 1-.7-2.200z"/>');

export const BADGE_ICONS: Record<string, ReturnType<typeof base>> = {
  shirt: ShirtIcon,
  box: BoxIcon,
  archive: ArchiveIcon,
  building: BuildingIcon,
  leaf: LeafIcon,
  gem: GemIcon,
  shield: ShieldIcon,
  layers: LayersIcon,
};
