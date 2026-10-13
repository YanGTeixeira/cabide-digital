import { useMemo } from 'react';
import styled from 'styled-components';
import type { PublicUser, Shirt } from '@/types';
import { BADGES, computeLevel, computeXP } from '@/utils/shirtHelpers';
import { BADGE_ICONS, CalendarIcon, BarsIcon, ChartIcon, CheckIcon, EditIcon, LockIcon, TrophyIcon } from '@/components/icons';
import { OutlineButton } from '@/components/ui';
import { useT } from '@/contexts/LocaleContext';

const Layout = styled.div`
  display: grid;
  grid-template-columns: 1fr 300px;
  gap: 32px;
  align-items: start;

  @media (max-width: 860px) {
    grid-template-columns: 1fr;
  }
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  gap: 20px;
`;

const Avatar = styled.div<{ $img: string | null }>`
  width: 76px;
  height: 76px;
  border-radius: 50%;
  background: ${({ $img, theme }) => ($img ? `url(${$img})` : 'var(--surface-2)')};
  background-size: cover;
  background-position: center;
  border: 1.5px solid var(--border-strong);
  cursor: pointer;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  color: var(--text-tertiary);
`;

const Id = styled.div`
  .name {
    font-weight: 700;
    font-size: 18px;
  }
  .meta {
    font-size: 12px;
    color: var(--text-tertiary);
    margin-top: 3px;
  }
`;

const StatRow = styled.div`
  display: flex;
  gap: 28px;
  margin-top: 22px;
  padding: 18px 0;
  border-top: 1px solid var(--border-hairline);
  border-bottom: 1px solid var(--border-hairline);

  .num {
    font-weight: 800;
    font-size: 23px;
    letter-spacing: -0.5px;
    font-variant-numeric: tabular-nums;
  }
  .label {
    font-size: 10.5px;
    color: var(--text-tertiary);
    margin-top: 2px;
    text-transform: uppercase;
    letter-spacing: 0.4px;
  }
`;

const Bio = styled.div`
  font-size: 13.5px;
  color: var(--text-secondary);
  margin-top: 16px;
  line-height: 1.6;
  max-width: 480px;
`;

const FavTeams = styled.div`
  margin-top: 11px;
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
`;

const FavTeamChip = styled.span`
  border: 1px solid var(--border-hairline);
  color: var(--text-secondary);
  font-size: 11px;
  padding: 4px 11px;
  border-radius: 8px;
`;

const SectionTitle = styled.div`
  font-size: 13px;
  font-weight: 700;
  margin: 30px 0 14px;
  display: flex;
  align-items: center;
  gap: 8px;

  svg {
    color: var(--text-tertiary);
  }
`;

const MiniGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(90px, 1fr));
  gap: 10px;
`;

const MiniCard = styled.div<{ $img: string | null }>`
  aspect-ratio: 1 / 1.1;
  border-radius: 9px;
  background: var(--surface-2);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border: 1px solid var(--border-hairline);

  .thumb {
    width: 72%;
    height: 78%;
    background: ${({ $img }) => ($img ? `url(${$img})` : 'transparent')};
    background-size: cover;
    background-position: center;
  }
`;

const Sidebar = styled.aside`
  display: flex;
  flex-direction: column;
  gap: 20px;
`;

const Widget = styled.div`
  background: var(--surface-1);
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-lg);
  padding: 16px 17px;
`;

const WidgetTitle = styled.div`
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.6px;
  color: var(--text-tertiary);
  margin-bottom: 13px;
  display: flex;
  align-items: center;
  gap: 7px;
`;

const LevelRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 11.5px;
  color: var(--text-tertiary);
  margin-bottom: 8px;

  b {
    color: var(--text-primary);
    font-weight: 700;
    font-size: 14px;
  }
`;

const XpBarBg = styled.div`
  height: 5px;
  border-radius: 6px;
  background: var(--surface-3);
  overflow: hidden;
`;

const XpBarFill = styled.div<{ $pct: number }>`
  height: 100%;
  background: var(--accent);
  border-radius: 6px;
  width: ${({ $pct }) => $pct}%;
`;

const BreakdownBar = styled.div`
  display: flex;
  height: 8px;
  border-radius: 5px;
  overflow: hidden;
  background: var(--surface-3);
  margin-bottom: 12px;
`;

const BreakdownLegend = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const BreakdownRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;

  .dot {
    width: 8px;
    height: 8px;
    border-radius: 2px;
    flex-shrink: 0;
  }
  .label {
    color: var(--text-secondary);
    flex: 1;
  }
  .value {
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
`;

const TeamRank = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const TeamRow = styled.div`
  .row {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .rank {
    font-size: 11px;
    color: var(--text-tertiary);
    font-weight: 700;
    width: 14px;
  }
  .name {
    flex: 1;
    font-size: 12.5px;
    font-weight: 500;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .count {
    font-size: 11px;
    color: var(--text-tertiary);
    font-variant-numeric: tabular-nums;
  }
  .bar-bg {
    height: 4px;
    background: var(--surface-3);
    border-radius: 4px;
    margin-top: 5px;
    overflow: hidden;
  }
  .bar-fill {
    height: 100%;
    background: var(--accent);
    border-radius: 4px;
  }
`;

const Heatmap = styled.div`
  display: grid;
  grid-template-columns: repeat(14, 1fr);
  grid-auto-flow: column;
  gap: 3px;
`;

const HeatCell = styled.div<{ $lvl: number }>`
  aspect-ratio: 1;
  border-radius: 2.5px;
  background: ${({ $lvl, theme }) =>
    $lvl === 0
      ? 'var(--surface-3)'
      : $lvl === 1
      ? 'rgba(217,165,95,.35)'
      : $lvl === 2
      ? 'rgba(217,165,95,.6)'
      : 'var(--accent)'};
`;

const HeatmapCaption = styled.div`
  font-size: 10.5px;
  color: var(--text-tertiary);
  margin-top: 10px;
`;

const BadgeList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const BadgeRow = styled.div<{ $unlocked: boolean }>`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 0;
  border-bottom: 1px solid var(--border-hairline);

  &:last-child {
    border-bottom: none;
  }

  .icon-wrap {
    width: 28px;
    height: 28px;
    border-radius: 7px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    background: ${({ $unlocked, theme }) => ($unlocked ? 'var(--accent-subtle-bg)' : 'var(--surface-3)')};
    color: ${({ $unlocked, theme }) => ($unlocked ? 'var(--accent)' : 'var(--text-tertiary)')};
  }
  .label {
    flex: 1;
    font-size: 12px;
    color: ${({ $unlocked, theme }) => ($unlocked ? 'var(--text-primary)' : 'var(--text-secondary)')};
    font-weight: ${({ $unlocked }) => ($unlocked ? 500 : 400)};
  }
  .state {
    color: ${({ $unlocked, theme }) => ($unlocked ? 'var(--success)' : 'var(--text-tertiary)')};
    flex-shrink: 0;
  }
`;

const NoteBanner = styled.div`
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-md);
  padding: 13px 15px;
  font-size: 11.5px;
  color: var(--text-tertiary);
  line-height: 1.6;
  margin-top: 24px;
`;

interface ProfileViewProps {
  user: PublicUser;
  shirts: Shirt[];
  isOwn?: boolean;
  onEditProfile?: () => void;
  onEditAvatar?: (file: File) => void;
  onOpenShirt: (id: string) => void;
}

export function ProfileView({ user, shirts, isOwn = true, onEditProfile, onEditAvatar, onOpenShirt }: ProfileViewProps) {
  const { t, locale } = useT();
  const xp = useMemo(() => computeXP(shirts), [shirts]);
  const { level, into, needed } = useMemo(() => computeLevel(xp), [xp]);
  const distinctTeams = useMemo(() => new Set(shirts.map((s) => s.team).filter(Boolean)).size, [shirts]);
  const favoriteCount = shirts.filter((s) => s.favorite).length;
  const unlockedBadges = BADGES.filter((b) => b.check(shirts)).length;
  const teams = (user.teams || '').split(',').map((t) => t.trim()).filter(Boolean);
  const metaParts = [user.age ? t('profile.metaAge', { age: user.age }) : null, user.location || null].filter(Boolean);

  const total = shirts.length || 1;
  const counts = { colecao: 0, venda: 0, troca: 0 };
  shirts.forEach((s) => (counts[s.status] = (counts[s.status] || 0) + 1));
  const segs = [
    { key: 'colecao' as const, labelKey: 'status.colecao', color: '#d9a55f' },
    { key: 'venda' as const, labelKey: 'status.venda', color: '#3ecf8e' },
    { key: 'troca' as const, labelKey: 'status.troca', color: '#5b93ff' },
  ];

  const heatCells = useMemo(() => {
    const days = 98;
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const byDay = new Map<number, number>();
    shirts.forEach((s) => {
      if (!s.createdAt) return;
      const d = new Date(s.createdAt);
      d.setHours(0, 0, 0, 0);
      byDay.set(d.getTime(), (byDay.get(d.getTime()) || 0) + 1);
    });
    const cells: { lvl: number; title: string }[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const c = byDay.get(d.getTime()) || 0;
      const lvl = c === 0 ? 0 : c === 1 ? 1 : c === 2 ? 2 : 3;
      cells.push({ lvl, title: `${d.toLocaleDateString(locale)} · ${c}` });
    }
    return cells;
  }, [shirts, locale]);

  const topTeams = useMemo(() => {
    const counts: Record<string, number> = {};
    shirts.forEach((s) => {
      if (s.team) counts[s.team] = (counts[s.team] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [shirts]);
  const maxTeamCount = topTeams.length ? topTeams[0][1] : 1;

  return (
    <Layout>
      <div>
        <Header>
          <Avatar
            $img={user.avatar}
            onClick={isOwn ? () => document.getElementById('avatar-input')?.click() : undefined}
            style={{ cursor: isOwn ? 'pointer' : 'default' }}
          >
            {!user.avatar && 'foto'}
          </Avatar>
          {isOwn && (
            <input
              id="avatar-input"
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onEditAvatar?.(file);
                e.target.value = '';
              }}
            />
          )}
          <Id>
            <div className="name">{user.name}</div>
            <div className="meta">{metaParts.length ? metaParts.join(' · ') : t('profile.metaUnset')}</div>
          </Id>
        </Header>

        <StatRow>
          <div>
            <div className="num">{shirts.length}</div>
            <div className="label">{t('profile.stats.shirts')}</div>
          </div>
          <div>
            <div className="num">{distinctTeams}</div>
            <div className="label">{t('profile.stats.teams')}</div>
          </div>
          <div>
            <div className="num">{favoriteCount}</div>
            <div className="label">{t('profile.stats.favorites')}</div>
          </div>
          <div>
            <div className="num">{unlockedBadges}</div>
            <div className="label">{t('profile.stats.badges')}</div>
          </div>
        </StatRow>

        <Bio>{user.bio || t('profile.bioPlaceholder')}</Bio>
        {teams.length > 0 && (
          <FavTeams>
            {teams.map((team) => (
              <FavTeamChip key={team}>{team}</FavTeamChip>
            ))}
          </FavTeams>
        )}
        {isOwn && (
          <OutlineButton onClick={onEditProfile} style={{ marginTop: 16 }}>
            <EditIcon size={14} />
            {t('profile.editProfile')}
          </OutlineButton>
        )}

        <SectionTitle>
          <BarsIcon size={15} />
          {t('profile.yourCollection')}
        </SectionTitle>
        <MiniGrid>
          {shirts.length === 0 && <div style={{ color: '#565b6b', fontSize: 12.5 }}>{t('profile.noShirtsYet')}</div>}
          {shirts.slice(0, 12).map((s) => (
            <MiniCard key={s.id} $img={s.front} onClick={() => onOpenShirt(s.id)}>
              <div className="thumb" />
            </MiniCard>
          ))}
        </MiniGrid>
      </div>

      <Sidebar>
        <Widget>
          <WidgetTitle>
            <TrophyIcon size={13} />
            {t('profile.widget.level')}
          </WidgetTitle>
          <LevelRow>
            <b>{t('profile.widget.levelLabel', { level })}</b>
            <span>{t('profile.widget.xp', { into, needed })}</span>
          </LevelRow>
          <XpBarBg>
            <XpBarFill $pct={Math.round((into / needed) * 100)} />
          </XpBarBg>
        </Widget>

        <Widget>
          <WidgetTitle>
            <ChartIcon size={13} />
            {t('profile.widget.distribution')}
          </WidgetTitle>
          <BreakdownBar>
            {segs.map((seg) => {
              const pct = (counts[seg.key] / total) * 100;
              return pct > 0 ? <div key={seg.key} style={{ width: `${pct}%`, background: seg.color }} /> : null;
            })}
          </BreakdownBar>
          <BreakdownLegend>
            {segs.map((seg) => (
              <BreakdownRow key={seg.key}>
                <div className="dot" style={{ background: seg.color }} />
                <div className="label">{t(seg.labelKey)}</div>
                <div className="value">{counts[seg.key] || 0}</div>
              </BreakdownRow>
            ))}
          </BreakdownLegend>
        </Widget>

        <Widget>
          <WidgetTitle>
            <CalendarIcon size={13} />
            {t('profile.widget.activity')}
          </WidgetTitle>
          <Heatmap>
            {heatCells.map((c, i) => (
              <HeatCell key={i} $lvl={c.lvl} title={c.title} />
            ))}
          </Heatmap>
          <HeatmapCaption>{t('profile.widget.activityCaption')}</HeatmapCaption>
        </Widget>

        <Widget>
          <WidgetTitle>
            <BarsIcon size={13} />
            {t('profile.widget.topTeams')}
          </WidgetTitle>
          <TeamRank>
            {topTeams.length === 0 && <div style={{ color: '#565b6b', fontSize: 12 }}>{t('profile.widget.topTeamsEmpty')}</div>}
            {topTeams.map(([name, count], i) => (
              <TeamRow key={name}>
                <div className="row">
                  <span className="rank">{i + 1}</span>
                  <span className="name">{name}</span>
                  <span className="count">{count}</span>
                </div>
                <div className="bar-bg">
                  <div className="bar-fill" style={{ width: `${(count / maxTeamCount) * 100}%` }} />
                </div>
              </TeamRow>
            ))}
          </TeamRank>
        </Widget>

        <Widget>
          <WidgetTitle>
            <TrophyIcon size={13} />
            {t('profile.widget.badges')}
          </WidgetTitle>
          <BadgeList>
            {BADGES.map((b) => {
              const unlocked = b.check(shirts);
              const Icon = BADGE_ICONS[b.icon] || TrophyIcon;
              return (
                <BadgeRow key={b.id} $unlocked={unlocked}>
                  <div className="icon-wrap">
                    <Icon size={15} />
                  </div>
                  <div className="label">{t(`badge.${b.id}`)}</div>
                  <div className="state">{unlocked ? <CheckIcon size={15} /> : <LockIcon size={15} />}</div>
                </BadgeRow>
              );
            })}
          </BadgeList>
        </Widget>

        {isOwn && <NoteBanner>{t('profile.note')}</NoteBanner>}
      </Sidebar>
    </Layout>
  );
}
