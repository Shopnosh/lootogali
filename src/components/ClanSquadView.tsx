import { useEffect, useRef, useState } from 'react';
import { Flame, MessageSquare, Plus, Send, Shield, Users } from 'lucide-react';
import { sfx } from '../lib/audioFx';
import {
  contributeClanRaidDamage,
  createClanSquad,
  fetchClanSquads,
  joinClanSquad,
  sendClanMessage,
  subscribeClanMessages,
} from '../lib/firestoreService';
import type { ClanMessage, ClanSquad, Language, PlayerProfile } from '../types';

interface ClanSquadViewProps {
  lang: Language;
  profile: PlayerProfile | null;
  currentCity: string;
  isSignedIn: boolean;
  onRequireSignIn: () => void;
}

const ACTIVE_CLAN_KEY = 'lootogali_active_clan_id';

export function ClanSquadView({
  lang,
  profile,
  currentCity,
  isSignedIn,
  onRequireSignIn,
}: ClanSquadViewProps) {
  const [clans, setClans] = useState<ClanSquad[]>([]);
  const [selectedClanId, setSelectedClanId] = useState<string>(() => {
    try {
      return window.localStorage.getItem(ACTIVE_CLAN_KEY) || '';
    } catch {
      return '';
    }
  });
  const [messages, setMessages] = useState<ClanMessage[]>([]);
  const [newClanName, setNewClanName] = useState('');
  const [chatText, setChatText] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const selectedClan = clans.find((c) => c.id === selectedClanId) || null;

  useEffect(() => {
    if (!isSignedIn) return;
    let cancelled = false;
    void fetchClanSquads()
      .then((list) => {
        if (cancelled) return;
        setClans(list);
        if (!selectedClanId && list.length > 0) {
          setSelectedClanId(list[0].id);
        }
      })
      .catch(() => {
        if (!cancelled) setClans([]);
      });
    return () => {
      cancelled = true;
    };
  }, [isSignedIn]);

  // Live Firestore chat subscription with clean unmount
  useEffect(() => {
    if (!isSignedIn || !selectedClanId) {
      setMessages([]);
      return;
    }
    try {
      window.localStorage.setItem(ACTIVE_CLAN_KEY, selectedClanId);
    } catch {
      // ignore
    }
    const unsub = subscribeClanMessages(
      selectedClanId,
      (msgs) => {
        setMessages(msgs);
        window.setTimeout(() => {
          endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
        }, 60);
      },
      () => {
        setStatusMsg('Could not sync live chat right now.');
      },
    );
    return () => unsub();
  }, [isSignedIn, selectedClanId]);

  if (!isSignedIn || !profile) {
    return (
      <div className="rounded-2xl bg-[#122126] border border-white/10 p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-300 flex items-center justify-center mx-auto">
          <Users className="w-6 h-6" />
        </div>
        <p className="text-sm text-[#94A8AD] max-w-sm mx-auto">
          {lang === 'ur'
            ? 'Mohalla clan join karne, weekly boss raid khelne aur live chat ke liye sign in karein.'
            : 'Sign in to join a neighborhood clan squad, battle weekly boss raids, and chat live.'}
        </p>
        <button
          type="button"
          onClick={onRequireSignIn}
          className="h-11 px-5 rounded-xl bg-[#F0B429] text-[#0B1518] font-bold text-sm"
        >
          {lang === 'ur' ? 'Sign In Karein' : 'Sign In'}
        </button>
      </div>
    );
  }

  const handleCreateClan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClanName.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const created = await createClanSquad({
        leader: profile,
        name: newClanName,
        city: currentCity,
      });
      setClans((prev) => [created, ...prev]);
      setSelectedClanId(created.id);
      setNewClanName('');
      setShowCreate(false);
      sfx.verify();
      setStatusMsg(
        lang === 'ur'
          ? `Clan "${created.name}" ban gaya! Doston ko invite karein.`
          : `Squad "${created.name}" created!`,
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to create clan.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (clan: ClanSquad) => {
    setBusy(true);
    try {
      await joinClanSquad(clan.id, clan.memberCount);
      setClans((prev) =>
        prev.map((c) => (c.id === clan.id ? { ...c, memberCount: c.memberCount + 1 } : c)),
      );
      setSelectedClanId(clan.id);
      sfx.verify();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not join clan.');
    } finally {
      setBusy(false);
    }
  };

  const handleRaidStrike = async () => {
    if (!selectedClan) return;
    setBusy(true);
    try {
      const dmg = 45 + Math.min(120, profile.stage * 20);
      const updated = await contributeClanRaidDamage(selectedClan, dmg);
      setClans((prev) =>
        prev.map((c) => (c.id === selectedClan.id ? { ...c, ...updated } : c)),
      );
      sfx.coinClaim();
      setStatusMsg(
        lang === 'ur'
          ? `Weekly Boss par +${dmg} raid damage! Team score barh gaya.`
          : `Dealt +${dmg} raid damage to the weekly clan boss!`,
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Raid strike failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClan || !chatText.trim()) return;
    const text = chatText.trim();
    setChatText('');
    try {
      await sendClanMessage({ clanId: selectedClan.id, profile, text });
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Message failed.');
    }
  };

  return (
    <div className="space-y-4">
      {statusMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/12 border border-emerald-400/30 text-xs text-emerald-200">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Neighborhood Clans List & Create Form */}
        <div className="lg:col-span-5 space-y-3">
          <div className="rounded-2xl bg-[#122126] border border-white/10 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-[#F4F1EA] flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#F0B429]" />
                {lang === 'ur' ? 'Mohalla Squads' : 'Clan Squads'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCreate((s) => !s)}
                className="h-8 px-2.5 rounded-lg bg-[#F0B429] text-[#0B1518] text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                {lang === 'ur' ? 'Naya Clan' : 'New Squad'}
              </button>
            </div>

            {showCreate && (
              <form onSubmit={handleCreateClan} className="flex items-center gap-2 pt-1">
                <input
                  required
                  minLength={2}
                  maxLength={48}
                  value={newClanName}
                  onChange={(e) => setNewClanName(e.target.value)}
                  placeholder={lang === 'ur' ? 'Maslan: Clifton Hunters' : 'e.g. Clifton Hunters'}
                  className="flex-1 h-10 px-3 rounded-xl bg-[#0B1518] border border-white/12 text-xs text-[#F4F1EA]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="h-10 px-3 rounded-xl bg-emerald-500 text-[#0B1518] text-xs font-bold shrink-0"
                >
                  Create
                </button>
              </form>
            )}

            <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
              {clans.length === 0 ? (
                <div className="py-6 text-center text-xs text-[#94A8AD]">
                  {lang === 'ur'
                    ? 'Abhi koi squad nahi — apna mohalla clan banayein!'
                    : 'No squads yet. Create the first neighborhood clan!'}
                </div>
              ) : (
                clans.map((clan) => {
                  const active = clan.id === selectedClanId;
                  return (
                    <button
                      key={clan.id}
                      type="button"
                      onClick={() => setSelectedClanId(clan.id)}
                      className={`w-full text-left p-3 rounded-xl border transition-colors ${
                        active
                          ? 'bg-[#1A333B] border-[#F0B429]/50'
                          : 'bg-[#0B1518] border-white/6 hover:border-white/15'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-[#F4F1EA] truncate">{clan.name}</span>
                        <span className="font-mono text-xs font-bold text-[#F0B429] tabular-nums shrink-0">
                          {clan.weeklyScore} pts
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-[#94A8AD]">
                        <span>{clan.city} · {clan.memberCount} members</span>
                        <span>Boss {Math.round((clan.bossDamage / clan.bossTarget) * 100)}%</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right: Selected Clan Boss Raid + Real-Time Firestore Chat */}
        <div className="lg:col-span-7 space-y-3">
          {selectedClan ? (
            <div className="rounded-2xl bg-[#122126] border border-white/10 p-4 space-y-4">
              {/* Weekly Raid Boss Progress */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-display text-lg font-bold text-[#F4F1EA]">{selectedClan.name}</h4>
                    <div className="text-xs text-[#94A8AD]">
                      {selectedClan.city} · Leader: {selectedClan.leaderName} · {selectedClan.memberCount} members
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleJoin(selectedClan)}
                      className="h-9 px-3 rounded-lg bg-white/8 hover:bg-white/14 text-xs font-semibold text-[#F4F1EA]"
                    >
                      + Join
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRaidStrike()}
                      className="h-9 px-3.5 rounded-lg bg-[#F0B429] hover:bg-[#F5C54E] text-[#0B1518] text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Flame className="w-3.5 h-3.5" />
                      Raid Hit
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono text-[#D6E0E3] tabular-nums">
                    <span>Weekly Boss Raid</span>
                    <span>
                      {selectedClan.bossDamage.toLocaleString()} / {selectedClan.bossTarget.toLocaleString()} HP
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#0B1518] overflow-hidden border border-white/8">
                    <div
                      className="h-full bg-gradient-to-r from-[#F0B429] to-emerald-400 transition-all duration-300"
                      style={{
                        width: `${Math.min(100, Math.round((selectedClan.bossDamage / selectedClan.bossTarget) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Real-Time Chat Messages */}
              <div className="border-t border-white/8 pt-3 space-y-2.5">
                <div className="text-xs font-semibold text-[#94A8AD] inline-flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
                  {lang === 'ur' ? 'Live Squad Chat' : 'Live Squad Chat'}
                </div>

                <div className="h-56 overflow-y-auto rounded-xl bg-[#0B1518] border border-white/8 p-3 space-y-2">
                  {messages.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-[#94A8AD]">
                      {lang === 'ur'
                        ? 'Pehla message bhejein aur team ko ready karein!'
                        : 'Say hello to rally your squad for the raid.'}
                    </div>
                  ) : (
                    messages.map((m) => {
                      const mine = m.senderUid === profile.uid;
                      return (
                        <div
                          key={m.id}
                          className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                        >
                          <div className="text-[10px] text-[#94A8AD] mb-0.5 px-1">
                            {mine ? 'You' : m.senderName}
                          </div>
                          <div
                            className={`max-w-[85%] px-3 py-2 rounded-2xl text-xs leading-relaxed break-words ${
                              mine
                                ? 'bg-[#F0B429] text-[#0B1518] font-medium'
                                : 'bg-[#172C33] text-[#F4F1EA]'
                            }`}
                          >
                            {m.text}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={endRef} />
                </div>

                <form onSubmit={handleSendChat} className="flex items-center gap-2">
                  <input
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    maxLength={280}
                    placeholder={lang === 'ur' ? 'Message likhein...' : 'Type a squad message...'}
                    className="flex-1 h-10 px-3 rounded-xl bg-[#0B1518] border border-white/12 text-xs text-[#F4F1EA]"
                  />
                  <button
                    type="submit"
                    aria-label="Send message"
                    className="h-10 w-10 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0B1518] flex items-center justify-center shrink-0"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-[#122126] border border-white/10 p-8 text-center text-sm text-[#94A8AD]">
              {lang === 'ur'
                ? 'Left side se koi clan select karein ya "Naya Clan" banayein.'
                : 'Select a squad or create a new one to start live chat and boss raids.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
