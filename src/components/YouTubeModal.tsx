import React, { useState } from 'react';
import { ExternalLink, Play, Tv, X } from 'lucide-react';

export interface YouTubeChannelItem {
  id: string;
  videoId: string;
  title: string;
  artist: string;
  tag: string;
}

export const YOUTUBE_PLAYLIST: YouTubeChannelItem[] = [
  {
    id: 'yt_artist_1',
    videoId: 'JGwWNGJdvx8',
    title: 'Shape of You · Official Music Video',
    artist: 'Ed Sheeran',
    tag: 'Música',
  },
  {
    id: 'yt_artist_2',
    videoId: 'IHNzOHi8sJs',
    title: 'DDU-DU DDU-DU · Official Music Video',
    artist: 'BLACKPINK',
    tag: 'K-pop',
  },
  {
    id: 'yt_film_1',
    videoId: 'Way9Dexny3w',
    title: 'Dune: Part Two · Official Trailer',
    artist: 'Warner Bros. Pictures',
    tag: 'Cine',
  },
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
}

export const YouTubeTvModal: React.FC<YouTubeTvModalProps> = ({ title, open, onClose, onPowerOff }) => {
  const [selected, setSelected] = useState<YouTubeChannelItem>(YOUTUBE_PLAYLIST[0]);
  const [customInput, setCustomInput] = useState('');
  const [activeVideoId, setActiveVideoId] = useState<string>(YOUTUBE_PLAYLIST[0].videoId);

  const loadCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const id = extractYouTubeId(customInput);
    if (!id) return;
    setActiveVideoId(id);
    setSelected({
      id: `custom_${id}`,
      videoId: id,
      title: 'Video personalizado',
      artist: 'YouTube',
      tag: 'Elegido',
    });
    setCustomInput('');
  };

  return (
    <>
      {open ? (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
      onClick={onClose}
    >
      <div
        className="anim-sheet w-full max-w-3xl overflow-hidden rounded-3xl bg-[#0F172A] text-white shadow-2xl ring-1 ring-white/15"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-600 text-white">
              <Tv className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold leading-tight">{title}</h3>
              <p className="text-[11px] text-slate-400">
                Pega cualquier enlace o ID de YouTube para verlo aquí
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Apagar TV"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Real Working YouTube Iframe */}
        <div className="relative aspect-video w-full bg-black">
          <iframe
            key={activeVideoId}
            src={`https://www.youtube.com/embed/${activeVideoId}?rel=0&modestbranding=1`}
            title={selected.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="h-full w-full border-0"
          />
        </div>

        <div className="space-y-3 p-4">
          <form onSubmit={loadCustom} className="flex gap-2">
            <input
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="Pega enlace de YouTube (ej. videoclip de tu artista favorito)…"
              className="flex-1 rounded-xl bg-white/10 px-3.5 py-2 text-xs text-white placeholder-slate-400 outline-none ring-1 ring-white/15 focus:ring-red-500"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-4 text-xs font-bold text-white hover:bg-red-500"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Ver</span>
            </button>
          </form>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {YOUTUBE_PLAYLIST.map((item) => {
              const active = activeVideoId === item.videoId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelected(item);
                    setActiveVideoId(item.videoId);
                  }}
                  className={`shrink-0 rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                    active ? 'bg-red-600 text-white' : 'bg-white/10 text-slate-200 hover:bg-white/20'
                  }`}
                >
                  <div className="font-semibold leading-tight">{item.title}</div>
                  <div className="text-[10px] opacity-80">{item.artist} · {item.tag}</div>
                </button>
              );
            })}
            <a
              href={`https://www.youtube.com/watch?v=${activeVideoId}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-white/10 px-3 py-2 text-[11px] font-medium text-slate-200 hover:bg-white/20"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>YouTube</span>
            </a>
          </div>
        </div>
      </div>
    </div>
      ) : (
        <div className="fixed bottom-5 right-4 z-40 w-56 overflow-hidden rounded-2xl border border-white/20 bg-slate-950 text-white shadow-2xl">
          <div className="flex items-center justify-between px-3 py-2">
            <span className="text-[10px] font-bold">TV encendida · {selected.title}</span>
            <button type="button" onClick={onPowerOff} className="rounded-full bg-white/10 px-2 py-1 text-[9px]">Apagar</button>
          </div>
          <div className="aspect-video bg-black">
            <iframe key={activeVideoId} src={`https://www.youtube.com/embed/${activeVideoId}?rel=0&modestbranding=1`} title={selected.title} allow="autoplay; encrypted-media; picture-in-picture" className="h-full w-full border-0" />
          </div>
          <button type="button" onClick={onClose} className="w-full bg-white/10 px-3 py-2 text-[10px] font-semibold">Cambiar vídeo</button>
        </div>
      )}
    </>
  );
};
