import React, { useEffect, useRef, useState } from 'react';
import { Radio, Copy as CopyIcon, ArrowRight, Pause, Play, Square, Mail, Layers,
  Files, TriangleAlert, Terminal, ArrowDown } from 'lucide-react';
import { Badge, Copy, Empty, External, Heading, JobSelect, Logo } from '../components/Shared.jsx';
import { go, nameOf, num, stamp, time } from '../utils.js';

const counters = [
  ['offers', 'Offres récupérées', Layers], ['uniqueEmails', 'Emails distincts', Mail],
  ['duplicates', 'Doublons évités', Files], ['errors', 'Erreurs de détail', TriangleAlert],
];

export default function LiveJob({ jobs, sites, live: job, logs, busy, act, alert }) {
  const ref = useRef();
  const [follow, setFollow] = useState(true);
  useEffect(() => {
    if (ref.current && follow) ref.current.scrollTop = ref.current.scrollHeight;
  }, [logs, follow]);
  if (!job) return <Empty icon={Radio} title="Aucune collecte à suivre">
    Lancez une collecte pour suivre sa progression et ses événements en direct.</Empty>;
  const { id, source, stats, state } = job;
  const active = state === 'running';
  const done = state === 'completed';
  const percent = done ? 100 : stats.total ? Math.min(100, Math.floor(stats.processed / stats.total * 100)) : null;
  return <>
    <Heading title="Suivi en direct" action={<JobSelect {...{ jobs, sites }} value={id} change={(key) => go('live', key)}/>}>
      Suivez la progression de vos collectes.</Heading>
    <section className="panel overview">
      <div className="flex items-start gap-3">
        <Logo site={source}/>
        <div className="min-w-0 flex-1">
          <h2 className="break-words">{nameOf(job)}</h2>
          <p className="meta mt-1"><External url={job.url}>{sites[source]?.label}</External> · {stamp(job.createdAt)}</p>
        </div>
        <Badge state={state}/>
      </div>
      <div className="progressText flex justify-between gap-3">
        <span>{done ? num(stats.exported) + ' lignes exportées' : stats.total != null
          ? num(stats.processed) + ' / ' + num(stats.total) + ' fiches traitées'
          : 'Recherche des offres' + (stats.page ? ' · Page ' + stats.page : '')}</span>
        <strong>{percent != null ? percent + ' %' : active ? 'En cours…' : '—'}</strong>
      </div>
      <div className="track" role="progressbar" aria-label="Progression" aria-valuenow={percent ?? undefined}>
        <div className={active && percent == null ? 'scanning' : ''} style={{ width: (percent ?? 0) + '%' }}/>
      </div>
      {job.error && <p className="dangerText mt-4">{job.error}</p>}
      <div className="flex flex-wrap gap-3 items-center mt-6">
        <span className="meta mr-auto">{num(stats.offersWithEmail)} offres avec email
          {stats.totalVacancies != null && ' · ' + num(stats.totalVacancies) + ' places annoncées'}</span>
        {job.external ? <span>Gérée dans le terminal</span> : <>
          {active && <button className="secondary" disabled={busy} onClick={() => act('pause', job)}><Pause/>Pause</button>}
          {(active || state === 'paused') && <button className="outlineDanger" disabled={busy}
            onClick={() => act('stop', job)}><Square/>Arrêter</button>}
          {!active && (!done || stats.errors > 0) && <button className="primary" disabled={busy}
            onClick={() => act('resume', job)}><Play/>Reprendre</button>}
        </>}
        <button className={done ? 'primary' : 'secondary'} onClick={() => go('results', id)}>Résultats<ArrowRight/></button>
      </div>
    </section>
    <div className="stats grid grid-cols-2 lg:grid-cols-4 gap-4">
      {counters.map(([field, title, Icon]) => <section key={field} className={'panel stat ' + field}>
        <span><Icon size={18}/>{title}</span><strong>{num(stats[field])}</strong>
      </section>)}
    </div>
    <section className="panel logs">
      <div className="logTop flex gap-2 items-center">
        <Terminal size={19}/><h2 className="mr-auto">Journal d’activité</h2>
        {!follow && <button className="textLink" onClick={() => setFollow(true)}><ArrowDown size={16}/>Dernières lignes</button>}
        <Copy value={logs.map((log) => time(log.time) + ' ' + log.message).join('\n')} alert={alert}><CopyIcon size={16}/></Copy>
      </div>
      <div ref={ref} className="logBody" role="log" onScroll={(e) => {
        const node = e.currentTarget;
        setFollow(node.scrollHeight - node.scrollTop - node.clientHeight < 30);
      }}>
        {!logs.length && <span>{active ? 'En attente du premier événement…' : 'Aucun événement enregistré.'}</span>}
        {logs.map((log, i) => <div key={i} className={'logEntry ' + log.type}>
          <time>{time(log.time)}</time><span>{log.message}</span>
        </div>)}
      </div>
    </section>
  </>;
}
