import React, { useEffect, useState } from 'react';
import { Table2, Search, SlidersHorizontal, ArrowDown, ArrowUp, ArrowUpDown,
  ChevronLeft, ChevronRight, Copy as CopyIcon, Download, RotateCcw } from 'lucide-react';
import { Copy, Empty, External, Heading, JobSelect, Logo, Modal } from '../components/Shared.jsx';
import { go, num, request } from '../utils.js';

const initial = { q: '', source: '', city: '', from: '', to: '', email: '', sort: '', order: 'asc', page: 1 };
const columns = { metier: 'Offre', entreprise: 'Entreprise', ville: 'Ville', date_debut: 'Début', email: 'Email', source: 'Site' };
const display = (row) => row.titre || row.metier || row.refnr;
function Details({ row, close, alert }) {
  const fields = { entreprise: 'Entreprise', metier: 'Métier', ville: 'Ville', date_debut: 'Début',
    contact_nom: 'Contact', telephone: 'Téléphone', adresse: 'Adresse', type_contrat: 'Contrat',
    temps_travail: 'Temps de travail', salaire: 'Salaire', diplome_requis: 'Diplôme requis', duree: 'Durée',
    nombre_places: 'Places', date_publication: 'Publication', date_limite: 'Date limite', refnr: 'Référence',
    recherches: 'Recherches', erreur_detail: 'Erreur de détail' };
  return <Modal title={display(row)} close={close} wide>
    <div className="flex items-center flex-wrap gap-4 mb-5">
      <External url={row.url}>Offre originale</External>
      <External url={row.lien_candidature}>Lien de candidature</External>
    </div>
    {row.email?.map((mail) => <div className="flex items-center gap-2 break-all" key={mail}>
      {mail}<Copy value={mail} alert={alert}><CopyIcon/></Copy></div>)}
    <dl className="detailFields">{Object.entries(fields).map(([key, label]) =>
      row[key] != null && row[key] !== '' && <React.Fragment key={key}><dt>{label}</dt>
        <dd>{Array.isArray(row[key]) ? row[key].join(', ') : row[key]}</dd></React.Fragment>)}</dl>
    {row.description && <p className="description">{row.description}</p>}
  </Modal>;
}

export default function Results({ jobs, sites, id, alert }) {
  const [filters, set] = useState(initial);
  const [extra, show] = useState(false);
  const [data, setData] = useState(null);
  const [loading, wait] = useState(true);
  const [row, view] = useState(null);
  const [download, setDownload] = useState(false);
  const [error, fail] = useState('');
  const [refresh, reload] = useState(0);
  const job = jobs.find((j) => j.id === id);
  const root = id ? '/jobs/' + encodeURIComponent(id) : '';
  const active = id ? job?.state === 'running' : jobs.some((j) => j.state === 'running');
  const change = (key, value) => set((old) => ({ ...old, page: 1, [key]: value }));
  const query = new URLSearchParams(filters).toString();
  const { page } = filters;
  const count = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(count / 25));
  const selected = ['q', 'source', 'city', 'from', 'to', 'email'].filter((key) => filters[key]).length;
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => reload((n) => n + 1), 3500);
    return () => clearInterval(timer);
  }, [active]);
  useEffect(() => {
    let disposed = false;
    wait(true);
    const timer = setTimeout(() => {
      request(root + '/results?' + query).then((value) => {
        if (!disposed) { setData(value); fail(''); }
      }).catch((e) => { if (!disposed) fail(e.message); })
        .finally(() => { if (!disposed) wait(false); });
    }, 180);
    return () => { clearTimeout(timer); disposed = true; };
  }, [root, query, refresh, active, jobs.length, job?.state]);
  async function save(format) {
    setDownload(format);
    try {
      const res = await fetch('/api' + root + '/export/' + format + '?' + query);
      if (!res.ok) throw new Error((await res.json()).error);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(await res.blob());
      link.download = 'offres-' + (id?.slice(0, 8) || 'toutes') + '-' + new Date().toISOString().slice(0, 10) + '.' + format;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch (e) { alert(e.message); }
    finally { setDownload(false); }
  }
  if (!jobs.length) return <Empty title="Aucun résultat pour le moment" icon={Table2}>
    Lancez une collecte pour consulter et exporter les offres.</Empty>;
  return <>
    <Heading title="Résultats" action={<button className="primary" disabled={!count || loading || !!error}
      onClick={() => setDownload(true)}><Download/>Exporter</button>}>
      {active ? 'Collecte en cours. Les résultats sont provisoires.' : 'Recherchez, filtrez et exportez vos offres.'}
    </Heading>
    <section className="panel tablePanel">
      <div className="filterBar">
        <div className="flex gap-3 flex-wrap">
          <div className="control flex-1"><Search size={17}/>
            <input placeholder="Métier, entreprise, email…" type="search" aria-label="Rechercher une offre"
              value={filters.q} onChange={(e) => change('q', e.target.value)}/></div>
          <JobSelect jobs={jobs} sites={sites} all value={id} change={(key) => { set(initial); go('results', key); }}/>
          <button className={'secondary' + (extra ? ' resume' : '')} aria-expanded={extra} onClick={() => show(!extra)}>
            <SlidersHorizontal/>Filtres{selected ? ' (' + selected + ')' : ''}</button>
        </div>
        {extra && <div className="filters grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3 mt-4">
          <label className="field">Site<select value={filters.source} onChange={(e) => change('source', e.target.value)}>
            <option value="">Tous les sites</option>{Object.entries(sites).map(([key, s]) =>
              <option key={key} value={key}>{s.label}</option>)}</select></label>
          <label className="field">Ville<input placeholder="Toutes les villes" value={filters.city}
            onChange={(e) => change('city', e.target.value)}/></label>
          <label className="field">Début à partir du<input type="date" value={filters.from} max={filters.to}
            onChange={(e) => change('from', e.target.value)}/></label>
          <label className="field">Début jusqu’au<input type="date" value={filters.to} min={filters.from}
            onChange={(e) => change('to', e.target.value)}/></label>
          <label className="field">Adresse email<select value={filters.email} onChange={(e) => change('email', e.target.value)}>
            <option value="">Toutes</option><option value="yes">Avec email</option><option value="no">Sans email</option>
          </select></label>
        </div>}
        <div className="flex items-center justify-between gap-3 mt-4 meta">
          <span>{loading ? 'Actualisation…' : num(count) + ' résultats'}</span>
          {selected > 0 && <button className="textLink" onClick={() => set(initial)}><RotateCcw size={14}/>Effacer les filtres</button>}
        </div>
      </div>
      {!!data?.unavailable.length && <p className="dangerText p-4">Certaines collectes sont illisibles et ont été exclues.</p>}
      {error ? <p className="dangerText p-6" role="alert">{error}</p> :
        data && count > 0 ? <div className="tableWrap">
          <div className="compactSort">
            <label htmlFor="orderBy">Trier par</label>
            <select id="orderBy" value={filters.sort} onChange={(e) => change('sort', e.target.value)}>
              <option value="">Ordre de collecte</option>
              {Object.entries(columns).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
            <button className="iconButton" disabled={!filters.sort} aria-label="Inverser le tri"
              onClick={() => change('order', filters.order === 'asc' ? 'desc' : 'asc')}>
              {filters.order === 'asc' ? <ArrowUp/> : <ArrowDown/>}
            </button>
          </div>
          <table><thead><tr>{Object.entries(columns).map(([key, label]) => {
          const Icon = filters.sort !== key ? ArrowUpDown : filters.order === 'asc' ? ArrowUp : ArrowDown;
          return <th key={key}><button onClick={() => set({ ...filters, sort: key, page: 1,
            order: filters.sort === key && filters.order === 'asc' ? 'desc' : 'asc' })}>{label}<Icon size={13}/></button></th>;
        })}</tr></thead><tbody>
          {data.rows.map((o, index) => <tr key={index} onClick={() => view(o)}>
            <td><button className="rowTitle" title={display(o)}>{display(o)}</button></td>
            <td className="company">{o.entreprise || '—'}</td><td className="city">{o.ville || '—'}</td><td className="startDate">{o.date_debut || '—'}</td>
            <td className="address">{o.email?.length ? <div className="flex gap-1 items-center" onClick={(e) => e.stopPropagation()}>
              <button className="email" title={o.email.join(', ')} onClick={() => view(o)}>{o.email[0]}</button>
              {o.email.length > 1 && <small>+{o.email.length - 1}</small>}
              <Copy value={o.email.join('; ')} alert={alert}><CopyIcon size={15}/></Copy>
            </div> : '—'}</td>
            <td className="source"><span className="flex items-center gap-2"><Logo site={o.source}/>{sites[o.source]?.label}</span></td>
          </tr>)}
        </tbody></table></div> : <p className="text-center p-10">{loading ? 'Chargement…' : 'Aucune offre ne correspond à cette sélection.'}</p>}
      {count > 0 && <div className="pager flex gap-3 items-center justify-end">
        <button className="secondary" aria-label="Page précédente" disabled={page <= 1} onClick={() => change('page', page - 1)}>
          <ChevronLeft/></button>Page {page} sur {pages}
        <button className="secondary" aria-label="Page suivante" disabled={page >= pages} onClick={() => change('page', page + 1)}>
          <ChevronRight/></button>
      </div>}
    </section>
    {row && <Details row={row} close={() => view(null)} alert={alert}/>}
    {download && <Modal title="Exporter les résultats" close={() => setDownload(false)}>
      <p>Téléchargez les {num(count)} lignes correspondant à vos filtres, toutes pages confondues.</p>
      <div className="flex flex-wrap gap-3 mt-6">{['json', 'csv', 'xlsx'].map((format) =>
        <button key={format} disabled={download !== true} className="secondary flex-1" onClick={() => save(format)}>
          <Download/>{download === format ? 'Préparation…' : format.toUpperCase()}</button>)}</div>
    </Modal>}
  </>;
}
