import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { OBJECTIVES, ORIGIN_LABELS, OUTCOME_LABELS } from '../../shared/catalog';
import type { Diagnosis, Finding, Metrics, WindowId } from '../../shared/diagnostic';
import type { MatchStats } from '../../shared/stats';
import { api, dateFr } from '../api';
import { Btn, Card, Chip, Empty, ErrorBox, Segmented, Sheet, Spinner, useLoad } from '../ui';
import { DiagnosisCard, ShotMap, fr, type Go, type MapShot, type Team } from './shared';

interface M { id: string; opponent: string; date: string; kind: string; stats: MatchStats; metrics: Metrics; analysable: boolean }
interface Data {
  season: string; thresholds: { minShots: number }; matches: M[]; shots: (MapShot & { matchId: string; origin: string | null; period: number })[];
  diagnoses: Record<WindowId, Diagnosis>; objectives: { id: string; kind: string; ref: string; label: string; status: string; createdAt: number }[];
}
const C = { accent: '#B5F754', data: '#36C5E5', grid: '#2B3B50', mute: '#A9B6C7', warn: '#FFB547' };
const tip = { contentStyle: { background: '#192635', border: '1px solid #2B3B50', borderRadius: 12, color: '#FFFFFF' }, labelStyle: { color: '#A9B6C7' } };
const r2 = (n: number | null) => (n == null ? null : Math.round(n * 100) / 100);

function Chart({ title, hint, children }: { title: string; hint?: string; children: React.ReactElement }) {
  return <Card><div className="font-bold">{title}</div>{hint && <div className="text-sm text-mute">{hint}</div>}
    <div className="mt-3 h-52" role="img" aria-label={title}><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></div></Card>;
}
const axes = (unit?: string) => [<CartesianGrid key="g" stroke={C.grid} vertical={false} />,
  <XAxis key="x" dataKey="name" tick={{ fill: C.mute, fontSize: 11 }} tickLine={false} axisLine={{ stroke: C.grid }} interval="preserveStartEnd" />,
  <YAxis key="y" tick={{ fill: C.mute, fontSize: 11 }} tickLine={false} axisLine={false} width={34} unit={unit} />,
  <Tooltip key="t" {...tip} />, <Legend key="l" wrapperStyle={{ fontSize: 12 }} />];

export default function Analysis({ team, go }: { team: Team; go: Go }) {
  const [scope, setScope] = useState('competitive'), [win, setWin] = useState<WindowId>('last5'), [adv, setAdv] = useState(false), [msg, setMsg] = useState('');
  const [mapSide, setMapSide] = useState<'both' | 'us' | 'them'>('both'), [mapMatch, setMapMatch] = useState(''), [mapPeriod, setMapPeriod] = useState(0), [addObj, setAddObj] = useState(false);
  const { data, error, reload } = useLoad(() => api<Data>(`/api/teams/${team.id}/analysis?scope=${scope}`), [team.id, scope]);
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!data) return <Spinner />;
  const ok = data.matches.filter((m) => m.analysable), skipped = data.matches.length - ok.length, lastMatch = ok[ok.length - 1];
  const axis = async (f: Finding, status: 'active' | 'ignored') => {
    await api(`/api/teams/${team.id}/objectives`, { body: { kind: 'axis', ref: f.axis, status, source: 'diagnostic' } });
    setMsg(status === 'active' ? `Axe retenu : ${f.axisLabel}. Retrouvez-le dans l’onglet Séances.` : 'Axe écarté. Vous restez seul juge.'); reload();
  };
  const series = ok.map((m) => ({
    name: dateFr(m.date), opp: m.opponent, 'Attendus créés': r2(m.metrics.xg), 'Attendus subis': r2(m.metrics.xgAg), 'Buts marqués': m.stats.us.shotGoals, 'Buts attendus': r2(m.stats.us.xg),
    'Qualité par tir': r2(m.metrics.xgPerShot), 'Points obtenus': m.stats.result === 'W' ? 3 : m.stats.result === 'D' ? 1 : 0, 'Points attendus': m.stats.xp ? r2(m.stats.xp.us) : null, 'Camp adverse': m.metrics.territory == null ? null : Math.round(m.metrics.territory * 100),
  }));
  const shots = data.shots.filter((s) => ok.some((m) => m.id === s.matchId));
  const origins = Object.entries(ORIGIN_LABELS).map(([k, name]) => { const l = shots.filter((s) => s.origin === k); return { name, Nous: l.filter((s) => s.team === 'us').length, Adversaires: l.filter((s) => s.team === 'them').length }; }).filter((o) => o.Nous + o.Adversaires > 0);
  const periods = [1, 2, 3, 4].map((p) => { const l = shots.filter((s) => s.period === p); return { name: `Période ${p}`, 'Attendus créés': r2(l.filter((s) => s.team === 'us').reduce((a, s) => a + (s.xg ?? 0), 0)), 'Attendus subis': r2(l.filter((s) => s.team === 'them').reduce((a, s) => a + (s.xg ?? 0), 0)), n: l.length }; }).filter((p) => p.n);
  const outcomes = (['goal', 'saved', 'off', 'blocked', 'post'] as const).map((o) => ({ name: OUTCOME_LABELS[o], Nous: shots.filter((s) => s.team === 'us' && s.outcome === o).length, Adversaires: shots.filter((s) => s.team === 'them' && s.outcome === o).length }));
  const mapShots = shots.filter((s) => (!mapMatch || s.matchId === mapMatch) && (!mapPeriod || s.period === mapPeriod));
  const first = series[0], last = series[series.length - 1];
  const headline = series.length >= 3 && first && last
    ? (last['Attendus créés']! > first['Attendus créés']! && last['Attendus subis']! <= first['Attendus subis']! ? 'Votre équipe crée davantage d’occasions et n’en concède pas plus qu’en début de période.'
      : last['Attendus créés']! > first['Attendus créés']! ? 'Votre équipe crée davantage d’occasions qu’en début de période.' : last['Attendus subis']! < first['Attendus subis']! ? 'Votre équipe concède moins d’occasions qu’en début de période.' : null) : null;
  const objectives = data.objectives.filter((o) => o.kind === 'objective' && o.status === 'active');

  return <div className="space-y-4">
    <button onClick={() => go('/analyse')} className="text-sm font-semibold text-mute">‹ Analyser</button>
    <Segmented value={win} onChange={setWin} options={[{ id: 'last', label: 'Dernier match' }, { id: 'last5', label: '5 derniers' }, { id: 'season', label: 'Saison' }]} />
    {msg && <p role="status" className="rounded-xl bg-card2 p-3 text-sm">{msg}</p>}
    <DiagnosisCard d={data.diagnoses[win]} team={team} onAxis={axis} />
    {win === 'last' && lastMatch && <Card onClick={() => go('/matchs/' + lastMatch.id)}><div className="eyebrow">Dernier match</div>
      <div className="mt-1 flex items-center justify-between gap-2"><span className="min-w-0 flex-1 truncate font-bold">{team.name} {lastMatch.stats.us.goals} — {lastMatch.stats.them.goals} {lastMatch.opponent}</span><span className="font-semibold text-data underline">Voir le rapport</span></div></Card>}
    {skipped > 0 && <p className="text-sm text-warn">{skipped} rencontre(s) non analysée(s) : moins de {data.thresholds.minShots} tirs relevés.</p>}

    {series.length > 0 && <Chart title="Évolution de l’équipe" hint={headline ?? `${series.length} rencontre(s) · buts attendus par match`}>
      <LineChart data={series} margin={{ left: 0, right: 8, top: 4 }}>{axes()}
        <Line dataKey="Attendus créés" stroke={C.accent} strokeWidth={3} dot={{ r: 3 }} /><Line dataKey="Attendus subis" stroke={C.data} strokeWidth={3} dot={{ r: 3 }} /></LineChart></Chart>}

    {shots.length > 0 && <Card>
      <div className="font-bold">Carte des occasions</div><div className="mb-2 text-sm text-mute">La taille du point représente la qualité estimée de l’occasion.</div>
      <Segmented value={mapSide} onChange={setMapSide} options={[{ id: 'both', label: 'Tous' }, { id: 'us', label: 'Nos tirs' }, { id: 'them', label: 'Tirs adverses' }]} />
      {team.modules.shotmap && <div className="mt-2 flex gap-2">
        <select className="field" value={mapMatch} onChange={(e) => setMapMatch(e.target.value)} aria-label="Rencontre"><option value="">Toutes les rencontres</option>{ok.map((m) => <option key={m.id} value={m.id}>{dateFr(m.date)} · {m.opponent}</option>)}</select>
        <select className="field w-36" value={mapPeriod} onChange={(e) => setMapPeriod(Number(e.target.value))} aria-label="Période"><option value={0}>Match entier</option><option value={1}>1re période</option><option value={2}>2e période</option></select></div>}
      <div className="mt-2"><ShotMap shots={mapShots} show={mapSide} /></div>
    </Card>}

    {team.modules.objectives && <section><div className="eyebrow mb-2">Objectifs de progression</div>
      {objectives.map((o) => { const def = OBJECTIVES.find((x) => x.id === o.ref); if (!def) return null;
        const pts = ok.filter((m) => m.date >= new Date(o.createdAt).toISOString().slice(0, 10)).map((m) => ({ name: dateFr(m.date), v: r2(def.metric === 'territory' ? (m.metrics.territory == null ? null : m.metrics.territory * 100) : (m.metrics as any)[def.metric]) }));
        return <Card key={o.id} className="mb-2"><div className="flex items-start justify-between gap-2"><div><div className="font-bold">{o.label}</div><div className="text-sm text-mute">{def.unit} par match · {def.better === 'up' ? 'à faire monter' : 'à faire baisser'}</div></div>
          <button className="text-sm text-mute underline" onClick={async () => { await api('/api/objectives/' + o.id, { method: 'PATCH', body: { status: 'done' } }); reload(); }}>Clore</button></div>
          {pts.length ? <div className="mt-2 flex items-end gap-1.5">{pts.slice(-8).map((p, i) => <div key={i} className="flex-1 text-center"><div className="display text-lg text-accent">{p.v == null ? '—' : fr(p.v, p.v >= 10 ? 0 : 1)}</div><div className="text-[10px] text-mute">{p.name}</div></div>)}</div>
            : <p className="mt-2 text-sm text-mute">Le suivi commencera à la prochaine rencontre observée.</p>}
          <p className="mt-2 text-xs text-mute">Un repère pour observer, pas une obligation de résultat.</p></Card>; })}
      <Btn kind="ghost" className="w-full" onClick={() => setAddObj(true)}>Choisir un objectif</Btn></section>}

    {series.length > 0 && <button className="w-full py-2 font-semibold text-data underline" onClick={() => setAdv(!adv)} aria-expanded={adv}>{adv ? 'Masquer les graphiques détaillés' : 'Voir plus de graphiques'}</button>}
    {adv && <div className="rise space-y-4">
      <Chart title="Points obtenus et points attendus (XP)" hint="Ce que le classement dit, et ce que les occasions laissaient espérer.">
        <BarChart data={series} margin={{ left: 0, right: 8, top: 4 }}>{axes()}<Bar dataKey="Points obtenus" fill={C.accent} radius={[4, 4, 0, 0]} /><Bar dataKey="Points attendus" fill={C.warn} radius={[4, 4, 0, 0]} /></BarChart></Chart>
      <Chart title="Buts réels et buts attendus" hint="Un écart durable est une piste à examiner, pas une preuve.">
        <BarChart data={series} margin={{ left: 0, right: 8, top: 4 }}>{axes()}<Bar dataKey="Buts marqués" fill={C.accent} radius={[4, 4, 0, 0]} /><Bar dataKey="Buts attendus" fill={C.data} radius={[4, 4, 0, 0]} /></BarChart></Chart>
      <Chart title="Qualité moyenne des tirs" hint="Buts attendus par tir."><LineChart data={series} margin={{ left: 0, right: 8, top: 4 }}>{axes()}<Line dataKey="Qualité par tir" stroke={C.accent} strokeWidth={3} dot={{ r: 3 }} connectNulls /></LineChart></Chart>
      {series.some((s) => s['Camp adverse'] != null) && <Chart title="Domination territoriale" hint="Part du temps renseigné passée dans le camp adverse.">
        <LineChart data={series} margin={{ left: 0, right: 8, top: 4 }}>{axes(' %')}<Line dataKey="Camp adverse" stroke={C.warn} strokeWidth={3} dot={{ r: 3 }} connectNulls /></LineChart></Chart>}
      {origins.length > 0 && <Chart title="Origine des occasions" hint="Nombre de tirs selon l’action qui les précède.">
        <BarChart data={origins} layout="vertical" margin={{ left: 8, right: 8 }}><CartesianGrid stroke={C.grid} horizontal={false} /><XAxis type="number" tick={{ fill: C.mute, fontSize: 11 }} allowDecimals={false} />
          <YAxis type="category" dataKey="name" width={104} tick={{ fill: C.mute, fontSize: 10 }} /><Tooltip {...tip} /><Legend wrapperStyle={{ fontSize: 12 }} /><Bar dataKey="Nous" fill={C.accent} /><Bar dataKey="Adversaires" fill={C.data} /></BarChart></Chart>}
      {periods.length > 0 && <Chart title="Occasions par période"><BarChart data={periods} margin={{ left: 0, right: 8, top: 4 }}>{axes()}<Bar dataKey="Attendus créés" fill={C.accent} radius={[4, 4, 0, 0]} /><Bar dataKey="Attendus subis" fill={C.data} radius={[4, 4, 0, 0]} /></BarChart></Chart>}
      <Chart title="Résultat des tirs"><BarChart data={outcomes} margin={{ left: 0, right: 8, top: 4 }}>{axes()}<Bar dataKey="Nous" fill={C.accent} radius={[4, 4, 0, 0]} /><Bar dataKey="Adversaires" fill={C.data} radius={[4, 4, 0, 0]} /></BarChart></Chart>
    </div>}

    {!data.matches.length && <Empty>Les analyses apparaîtront après votre première rencontre observée.<br /><button className="mt-2 font-semibold text-accent underline" onClick={() => go('/matchs')}>Créer un match</button></Empty>}
    <div className="flex items-center gap-2"><span className="text-sm text-mute">Rencontres prises en compte :</span>
      <select className="field flex-1" value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Rencontres prises en compte"><option value="competitive">Matchs officiels et amicaux</option><option value="training">Oppositions d’entraînement</option><option value="all">Toutes</option></select></div>
    <p className="text-xs text-mute">Saison {data.season}. Buts attendus (xG) estimés selon un modèle simplifié, ramenés à la durée d’un match de la catégorie. Ce sont des repères pour nourrir votre réflexion, pas des mesures scientifiquement validées.</p>
    {addObj && <Sheet onClose={() => setAddObj(false)} title="Choisir un objectif"><div className="space-y-2 pb-3">{OBJECTIVES.filter((o) => o.id !== 'territory' || team.modules.territory).map((o) => <Card key={o.id} onClick={async () => { await api(`/api/teams/${team.id}/objectives`, { body: { kind: 'objective', ref: o.id } }); setAddObj(false); reload(); }}>
      <div className="font-bold">{o.label}</div><div className="text-sm text-mute">Suivi : {o.unit} par match</div></Card>)}</div></Sheet>}
  </div>;
}
export { Chip };
