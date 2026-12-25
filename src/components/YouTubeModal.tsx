import React, { CSSProperties, useState } from 'react';
import { ExternalLink, Play, Tv, X } from 'lucide-react';

export interface YouTubeChannelItem {
  id: string;
  videoId: string;
  title: string;
  artist: string;
  tag: string;
}

export const YOUTUBE_PLAYLIST: YouTubeChannelItem[] = [
  { id: 'yt_artist_1', videoId: 'JGwWNGJdvx8', title: 'Shape of You · Official Music Video', artist: 'Ed Sheeran', tag: 'Música' },
  { id: 'yt_artist_2', videoId: 'IHNzOHi8sJs', title: 'DDU-DU DDU-DU · Official Music Video', artist: 'BLACKPINK', tag: 'K-pop' },
  { id: 'yt_film_1', videoId: 'Way9Dexny3w', title: 'Dune: Part Two · Official Trailer', artist: 'Warner Bros. Pictures', tag: 'Cine' },
];

export function extractYouTubeId(raw: string): string | null {
  const s = raw.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const match = s.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{11})/);
  return match ? match[1] : null;
}

interface YouTubeTvModalProps {
  title: string;
  open: boolean;
  onClose: () => void;
  onPowerOff?: () => void;
  screenMode?: boolean;
  screenElementRef?: React.RefObject<HTMLDivElement | null>;
}

export const YouTubeTvModal: React.FC<YouTubeTvModalProps> = ({ title, open, onClose, onPowerOff, screenMode = false, screenElementRef }) => {
  const [selected, setSelected] = useState<YouTubeChannelItem>(YOUTUBE_PLAYLIST[0]);
  const [customInput, setCustomInput] = useState('');
  const [activeVideoId, setActiveVideoId] = useState<string>(YOUTUBE_PLAYLIST[0].videoId);

  const loadCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const id = extractYouTubeId(customInput);
    if (!id) return;
    setActiveVideoId(id);
    setSelected({ id: `custom_${id}`, videoId: id, title: 'Video personalizado', artist: 'YouTube', tag: 'Elegido' });
    setCustomInput('');
  };

  return (
    <>
      {/* This single iframe remains mounted while the channel selector opens and closes. */}
      <div ref={screenMode ? screenElementRef : undefined} style={screenMode ? { display: 'none', position: 'absolute', left: 0, top: 0, width: 1000, height: 562.5, transformOrigin: '0 0', willChange: 'transform' } : undefined} className={screenMode
        ? "pointer-events-auto absolute z-30 overflow-hidden bg-black text-white"
        : "fixed bottom-5 right-4 z-40 w-56 overflow-hidden rounded-2xl border border-white/20 bg-slate-950 text-white shadow-2xl"}>
        <div className={screenMode ? "absolute right-1 top-1 z-10 flex items-center gap-1 opacity-90" : "flex items-center justify-between px-3 py-2"}>
          <span className={screenMode ? "sr-only" : "text-[10px] font-bold"}>TV encendida · {selected.title}</span>
          <button type="button" onClick={onPowerOff} className="rounded-full bg-black/70 px-2 py-1 text-[9px]">Apagar</button>
        </div>
        <div className="aspect-video bg-black">
          <iframe
            src={`https://www.youtube.com/embed/${activeVideoId}?rel=0&modestbranding=1`}
            title={selected.title}
            allow="accelerometer; autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
            className="aspect-video h-full w-full border-0"
          />
        </div>
        {!screenMode && <button type="button" onClick={onClose} className="w-full bg-white/10 px-3 py-2 text-[10px] font-semibold">Cambiar vídeo</button>}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4" onClick={onClose}>
          <div className="anim-sheet w-full max-w-2xl overflow-hidden rounded-3xl bg-[#0F172A] text-white shadow-2xl ring-1 ring-white/15" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-600"><Tv className="h-4 w-4" /></span>
                <div><h3 className="text-sm font-bold">{title}</h3><p className="text-[11px] text-slate-400">El vídeo continúa en la TV mientras eliges otro.</p></div>
              </div>
              <button type="button" onClick={onClose} aria-label="Cerrar selector" className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10"><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-3 p-4">
              <form onSubmit={loadCustom} className="flex gap-2">
                <input value={customInput} onChange={(e) => setCustomInput(e.target.value)} placeholder="Pega un enlace o ID de YouTube…" className="min-w-0 flex-1 rounded-xl bg-white/10 px-3.5 py-2 text-xs text-white placeholder-slate-400 outline-none ring-1 ring-white/15 focus:ring-red-500" />
                <button type="submit" className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-4 text-xs font-bold"><Play className="h-3.5 w-3.5" /> Ver</button>
              </form>
              <div className="grid gap-2 sm:grid-cols-3">
                {YOUTUBE_PLAYLIST.map((item) => {
                  const active = activeVideoId === item.videoId;
                  return <button key={item.id} type="button" onClick={() => { setSelected(item); setActiveVideoId(item.videoId); }} className={`rounded-xl px-3 py-3 text-left text-xs ${active ? 'bg-red-600' : 'bg-white/10 hover:bg-white/20'}`}>
                    <span className="block font-semibold">{item.title}</span><span className="mt-1 block text-[10px] opacity-80">{item.artist} · {item.tag}</span>
                  </button>;
                })}
              </div>
              <a href={`https://www.youtube.com/watch?v=${activeVideoId}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] text-slate-300"><ExternalLink className="h-3.5 w-3.5" /> Abrir en YouTube</a>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
