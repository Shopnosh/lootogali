import { useMemo, useState } from 'react';
import { Award, Trophy, Users } from 'lucide-react';
import { STAGES } from '../constants';
import type { Language, LeaderboardEntry, PlayerProfile } from '../types';
import { ClanSquadView } from './ClanSquadView';

interface LeaderboardViewProps {
  lang: Language;
  entries: LeaderboardEntry[];
  profile: PlayerProfile | null;
  currentUid?: string;
  currentCity: string;
  isSignedIn: boolean;
  onRequireSignIn: () => void;
}

export function LeaderboardView({
  lang,
  entries,
  profile,
  currentUid,
  currentCity,
  isSignedIn,
  onRequireSignIn,
}: LeaderboardViewProps) {
  const [viewMode, setViewMode] = useState<'ranks' | 'clans'>('ranks');
  const [scope, setScope] = useState<'all' | 'city'>('all');

  const rows = useMemo(() => {
    const filtered = scope === 'city' ? entries.filter((e) => e.city === currentCity) : entries;
    return filtered.slice(0, 10);
  }, [entries, scope, currentCity]);

  const stageLabel = (stage: number) => {
    const s = STAGES.find((x) => x.stage === stage) || STAGES[0];
    return lang === 'ur' ? s.nameUr : s.nameEn;
  };

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#F4F1EA]">
            {viewMode === 'clans'
              ? lang === 'ur'
                ? 'Clan Squads & Live Chat'
                : 'Clan Squads & Live Chat'
              : lang === 'ur'
                ? 'Top 10 Leaderboard (Muqabla)'
                : 'Top 10 Leaderboard'}
          </h2>
          <p className="text-sm text-[#94A8AD]">
            {viewMode === 'clans'
              ? lang === 'ur'
                ? 'Mohalla teams ke sath weekly boss raid jeetein aur live chat karein.'
                : 'Team up in neighborhood squads for weekly boss raids and live chat.'
              : lang === 'ur'
                ? 'Public rankings — koi email, phone ya private wallet info yahan share nahi hota.'
                : 'Public rankings omit all emails, phones, and private wallet data.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#122126] border border-white/10 rounded-xl w-fit">
            <button
              type="button"
              onClick={() => setViewMode('ranks')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap ${
                viewMode === 'ranks' ? 'bg-[#F0B429] text-[#0B1518]' : 'text-[#94A8AD] hover:text-[#F4F1EA]'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              {lang === 'ur' ? 'Top 10' : 'Ranks'}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('clans')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap ${
                viewMode === 'clans' ? 'bg-emerald-500 text-[#0B1518]' : 'text-[#94A8AD] hover:text-[#F4F1EA]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              {lang === 'ur' ? 'Clan Squads' : 'Clans'}
            </button>
          </div>

          {viewMode === 'ranks' && (
            <div className="flex items-center gap-1 p-1 bg-[#122126] border border-white/10 rounded-xl w-fit">
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap ${
                  scope === 'all' ? 'bg-[#1F3A42] text-[#F4F1EA]' : 'text-[#94A8AD] hover:text-[#F4F1EA]'
                }`}
              >
                {lang === 'ur' ? 'Global' : 'Global'}
              </button>
              <button
                type="button"
                onClick={() => setScope('city')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap ${
                  scope === 'city' ? 'bg-[#1F3A42] text-[#F4F1EA]' : 'text-[#94A8AD] hover:text-[#F4F1EA]'
                }`}
              >
                {currentCity}
              </button>
            </div>
          )}
        </div>
      </div>

      {viewMode === 'clans' ? (
        <ClanSquadView
          lang={lang}
          profile={profile}
          currentCity={currentCity}
          isSignedIn={isSignedIn}
          onRequireSignIn={onRequireSignIn}
        />
      ) : (
        <>

      {!isSignedIn ? (
        <div className="rounded-2xl bg-[#122126] border border-white/10 p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#F0B429]/15 text-[#F0B429] flex items-center justify-center mx-auto">
            <Trophy className="w-6 h-6" />
          </div>
          <p className="text-sm text-[#94A8AD] max-w-sm mx-auto">
            {lang === 'ur'
              ? 'Apne mohalle aur shehar ke real players ka muqabla dekhne ke liye Google se sign in karein.'
              : 'Sign in with Google to view live verified city and global rankings.'}
          </p>
          <button
            type="button"
            onClick={onRequireSignIn}
            className="h-11 px-5 rounded-xl bg-[#F0B429] text-[#0B1518] font-bold text-sm"
          >
            {lang === 'ur' ? 'Sign In Karein' : 'Sign In'}
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl bg-[#122126] border border-white/10 p-8 text-center text-sm text-[#94A8AD]">
          {lang === 'ur'
            ? 'Is shehar mein abhi koi entry nahi — pehla box khol kar #1 banein!'
            : 'No explorers ranked in this city yet. Claim the first chest to lead the board.'}
        </div>
      ) : (
        <div className="rounded-2xl bg-[#122126] border border-white/10 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/8 text-xs text-[#94A8AD]">
                  <th className="py-3.5 px-4 font-medium">#</th>
                  <th className="py-3.5 px-4 font-medium">{lang === 'ur' ? 'Khiladi' : 'Player'}</th>
                  <th className="py-3.5 px-4 font-medium">{lang === 'ur' ? 'Shehar' : 'City'}</th>
                  <th className="py-3.5 px-4 font-medium">{lang === 'ur' ? 'Stage' : 'Stage'}</th>
                  <th className="py-3.5 px-4 font-medium text-right">{lang === 'ur' ? 'Boxes' : 'Boxes'}</th>
                  <th className="py-3.5 px-4 font-medium text-right">{lang === 'ur' ? 'Coins' : 'Coins'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6 text-sm">
                {rows.map((row, idx) => {
                  const isMe = row.uid === currentUid;
                  return (
                    <tr
                      key={row.uid}
                      className={isMe ? 'bg-[#F0B429]/8' : 'hover:bg-white/[0.02]'}
                    >
                      <td className="py-3.5 px-4 font-mono font-bold tabular-nums text-[#F0B429]">
                        {idx === 0 ? (
                          <Award className="w-4 h-4 text-[#F0B429] inline" />
                        ) : (
                          idx + 1
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#F4F1EA]">
                        {row.displayName} {isMe && <span className="text-xs text-emerald-400">(You)</span>}
                      </td>
                      <td className="py-3.5 px-4 text-[#94A8AD]">{row.city}</td>
                      <td className="py-3.5 px-4 text-xs text-[#D6E0E3]">{stageLabel(row.stage)}</td>
                      <td className="py-3.5 px-4 text-right font-mono text-[#94A8AD] tabular-nums">
                        {row.boxesOpened}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-[#F0B429] tabular-nums">
                        {row.coins.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
