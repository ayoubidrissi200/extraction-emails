import React, { useState } from 'react';
import { History as HistoryIcon, Plus, Play, Radio, Search, Table2 } from 'lucide-react';
import { Badge, Empty, Heading, Logo } from '../components/Shared.jsx';
import { go, labels, nameOf, num, stamp } from '../utils.js';

export default function History({ jobs, sites, act, busy }) {
  const [text, search] = useState('');
  const [state, filter] = useState('');
  const shown = jobs.filter((job) => (!state || job.state === state)
    && [job.id, nameOf(job), sites[job.source]?.label].join(' ').toLowerCase().includes(text.toLowerCase()));
  if (!jobs.length) return <Empty icon={HistoryIcon} title="Votre historique est vide">
    Les collectes terminées ou interrompues apparaîtront ici.</Empty>;
  return <>
    <Heading title="Historique" action={<button className="primary" onClick={() => go('new')}><Plus/>Nouvelle collecte</button>}>
      Retrouvez vos recherches et reprenez une collecte enregistrée.</Heading>
    <section className="panel historyPanel">
      <div className="flex flex-wrap items-center gap-3 filterBar">
        <div className="control flex-1"><Search size={17}/>
          <input type="search" aria-label="Rechercher une collecte" placeholder="Rechercher une collecte…" value={text}
            onChange={(e) => search(e.target.value)}/>
        </div>
        <select value={state} aria-label="Statut" onChange={(e) => filter(e.target.value)}>
          <option value="">Tous les statuts</option>
          {Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </div>
      {!shown.length && <p className="p-8 text-center">Aucune collecte correspondante.</p>}
      {shown.map((job) => <article className="historyRow" key={job.id}>
        <Logo site={job.source}/>
        <div className="min-w-0">
          <button className="rowTitle" onClick={() => go('live', job.id)}>{nameOf(job)}</button>
          <p className="meta">{sites[job.source]?.label} · {stamp(job.createdAt)}</p>
        </div>
        <div className="counts">
          <strong>{num(job.stats.offers)} offres</strong>
          <p className="meta">{num(job.stats.uniqueEmails)} emails distincts</p>
        </div>
        <Badge state={job.state}/>
        <div className="flex gap-2 justify-end actions">
          <button className="secondary" onClick={() => go('results', job.id)}><Table2/>Résultats</button>
          {job.state === 'running' ? <button className="secondary" onClick={() => go('live', job.id)}><Radio/>Suivre</button>
            : <button className="resume secondary" disabled={busy} onClick={() => act('resume', job)}><Play/>Reprendre</button>}
        </div>
      </article>)}
    </section>
  </>;
}
