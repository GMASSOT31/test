import { useRef, useState } from 'react';
import { PODCAST } from '../../shared/offer';

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Lecteur de podcast. Invisible tant qu'aucun fichier n'est configuré ; ne démarre jamais seul. */
export default function Podcast() {
  const audio = useRef<HTMLAudioElement>(null), [playing, setPlaying] = useState(false), [t, setT] = useState(0), [d, setD] = useState(0), [rate, setRate] = useState(1);
  if (!PODCAST || !/^(https:\/\/|\/)/.test(PODCAST.url)) return null;
  const toggle = () => { const a = audio.current; if (!a) return; if (a.paused) a.play(); else a.pause(); };
  const speed = () => { const next = rate === 1 ? 1.25 : rate === 1.25 ? 1.5 : 1; setRate(next); if (audio.current) audio.current.playbackRate = next; };
  return <section className="px-6 py-10" data-testid="podcast">
    <div className="rounded-3xl border border-line bg-card p-4">
      <div className="flex gap-4">
        {PODCAST.cover && <img src={PODCAST.cover} alt="" width={88} height={88} loading="lazy" className="h-22 w-22 shrink-0 rounded-xl object-cover" />}
        <div className="min-w-0"><div className="eyebrow">Podcast · {PODCAST.duration}</div><h2 className="title mt-1 text-2xl">{PODCAST.title}</h2><p className="mt-1 text-mute">{PODCAST.description}</p></div>
      </div>
      <audio ref={audio} src={PODCAST.url} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onTimeUpdate={(e) => setT(e.currentTarget.currentTime)} onLoadedMetadata={(e) => setD(e.currentTarget.duration)} />
      <div className="mt-4 flex items-center gap-3">
        <button onClick={toggle} aria-label={playing ? 'Mettre en pause' : 'Écouter le podcast'} className="h-14 w-14 shrink-0 rounded-full bg-accent text-xl font-bold text-onaccent">{playing ? '❚❚' : '▶'}</button>
        <input type="range" min={0} max={d || 1} step={1} value={t} aria-label="Position dans le podcast" className="min-w-0 flex-1 accent-[var(--color-accent)]" onChange={(e) => { if (audio.current) audio.current.currentTime = Number(e.target.value); }} />
        <span className="w-12 text-right text-sm text-mute">{mmss(t)}</span>
        <button onClick={speed} aria-label="Vitesse de lecture" className="h-11 rounded-full border border-line px-3 text-sm font-semibold">{String(rate).replace('.', ',')}×</button>
      </div>
      {PODCAST.source && <a href={PODCAST.source} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm text-data underline">Écouter sur la plateforme d’origine</a>}
    </div>
  </section>;
}
