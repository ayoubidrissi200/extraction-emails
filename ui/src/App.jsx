import React, { useEffect, useState, useRef } from 'react';
import {
  CirclePlus, Radio, Table2, History as HistoryIcon, Sun, Moon, CircleHelp,
  PanelLeft, ChevronRight, Menu, X, TriangleAlert, BookOpen,
} from 'lucide-react';
import { request, route, links, go, domains, nameOf } from './utils.js';
import { Modal, Toggle, External } from './components/Shared.jsx';
import NewJob from './pages/NewJob.jsx';
import LiveJob from './pages/LiveJob.jsx';
import Results from './pages/Results.jsx';
import History from './pages/History.jsx';

const pages = { new: NewJob, live: LiveJob, results: Results, history: History };
const icons = { new: CirclePlus, live: Radio, results: Table2, history: HistoryIcon };

export default function App() {
  const [{ page, id }, navigate] = useState(route);
  const [dark, setDark] = useState(() => localStorage.getItem('theme') !== 'light');
  const [collapsed, collapse] = useState(false);
  const [drawer, openDrawer] = useState(false);
  const [online, setOnline] = useState(false);
  const [sites, setSites] = useState({});
  const [jobs, setJobs] = useState([]);
  const [logs, setLogs] = useState({});
  const [modal, setModal] = useState(null);
  const [error, alert] = useState('');
  const [busy, setBusy] = useState(false);
  const [max, setMax] = useState('');
  const [actionId, setActionId] = useState('');
  const [draft, setDraft] = useState(null);
  const current = useRef();
  const running = jobs.filter((job) => job.state === 'running');
  const Page = pages[page];
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, [dark]);
  useEffect(() => {
    const handle = () => { navigate(route()); openDrawer(false); alert(''); window.scrollTo(0, 0); };
    const escape = (e) => { if (e.key === 'Escape') openDrawer(false); };
    window.addEventListener('hashchange', handle);
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('hashchange', handle);
      window.removeEventListener('keydown', escape);
    };
  }, []);
  useEffect(() => {
    document.title = links[page] + ' · Extraction Email';
    if (error) {
      const timer = setTimeout(() => alert(''), 6500);
      return () => clearTimeout(timer);
    }
  }, [page, error]);

  function merge(job) {
    setJobs((list) => {
      const old = list.find((j) => j.id === job.id);
      if (old?.updatedAt > job.updatedAt) return list;
      if (old) return list.map((j) => j.id === job.id ? job : j);
      return [job, ...list];
    });
  }

  // Le flux reste ouvert pendant les changements de page. Recharger le dernier
  // état à la reconnexion permet de rattraper les événements manqués.
  useEffect(() => {
    const stream = new EventSource('/api/events');
    const sync = async () => {
      try {
        const list = await request('/jobs');
        setJobs((prev) => {
          const next = new Map([...prev, ...list].map((j) => [j.id, j]));
          for (const j of prev) if (j.updatedAt > next.get(j.id).updatedAt) next.set(j.id, j);
          return [...next.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        });
      } catch { setOnline(false); }
    };
    stream.onopen = () => {
      setOnline(true);
      request('/sites').then(setSites).catch((e) => alert(e.message));
      sync();
    };
    stream.onerror = () => setOnline(false);
    stream.onmessage = (event) => {
      const { job, log } = JSON.parse(event.data);
      merge(job);
      if (log && current.current === job.id) {
        setLogs((prev) => ({ [job.id]: [...(prev[job.id] ?? []), log].slice(-300) }));
      }
    };
    window.addEventListener('focus', sync);
    return () => { stream.close(); window.removeEventListener('focus', sync); };
  }, []);

  const live = page === 'live' ? (jobs.find((job) => job.id === id) ?? running[0] ?? jobs[0]) : null;
  useEffect(() => {
    current.current = live?.id;
    if (!live || !online) return;
    const key = live.id;
    request('/jobs/' + key + '/logs').then((rows) => {
      if (current.current !== key) return;
      setLogs((prev) => ({ [key]: [...rows, ...(prev[key] ?? []).filter((log) =>
        !rows.length || log.time > rows.at(-1).time)].slice(-300) }));
    }).catch((e) => alert(e.message));
  }, [live?.id, online]);

  async function runAction(action, job, input = {}) {
    setBusy(true);
    try {
      const data = await request(job ? '/jobs/' + job.id + '/' + action : '/jobs', input);
      merge(data);
      setModal(null);
      if (['start', 'resume'].includes(action)) go('live', data.id);
    } catch (e) { alert(e.message); throw e; }
    finally { setBusy(false); }
  }
  function act(action, job) {
    if (action === 'stop' || (action === 'resume' && ['completed', 'failed'].includes(job.state))) {
      setModal({ kind: action, job });
      setMax(job.settings.max ?? '');
      setActionId('');
    } else runAction(action, job).catch(() => {});
  }
  const close = () => setModal(null);
  const help = () => setModal({ kind: 'help' });
  const Theme = dark ? Moon : Sun;
  return <div className={'app' + (collapsed ? ' collapsed' : '') + (drawer ? ' drawer' : '')}>
    {drawer && <button className="backdrop" aria-label="Fermer le menu" onClick={() => openDrawer(false)}/>}
    <aside>
      <div className="brand flex items-center"><img src="/mark.svg" alt="" />
        <span>Extraction<span>Email</span></span>
        <button className="mobile iconButton ml-auto" onClick={() => openDrawer(false)} aria-label="Fermer"><X/></button>
      </div>
      <nav>
        <div className="eyebrow">Espace de travail</div>
        {Object.entries(links).map(([key, label]) => {
          const Icon = icons[key];
          return <a href={'#' + key} key={key} title={label} onClick={() => openDrawer(false)}
            aria-current={page === key ? 'page' : undefined} className={'navItem' + (page === key ? ' selected' : '')}>
            <Icon/><span>{label}</span>
            {key === 'live' && !!running.length && <small>{running.length}</small>}
          </a>;
        })}
      </nav>
      <div className="sideBottom">
        <button className="navItem" onClick={help} title="Guide d’utilisation"><BookOpen/><span>Guide d’utilisation</span></button>
        <div className="navItem theme">
          <button onClick={() => setDark(!dark)} title="Changer le thème"><Theme/><span>Mode sombre</span></button>
          <Toggle checked={dark} onChange={setDark} label="Mode sombre"/>
        </div>
      </div>
    </aside>
    <div className="workspace">
      <header className="flex items-center justify-between">
        <div className="breadcrumb flex items-center">
          <button className="desktop iconButton" aria-label="Réduire ou déployer le menu" onClick={() => collapse(!collapsed)}><PanelLeft/></button>
          <button className="mobile iconButton" aria-label="Menu" onClick={() => openDrawer(true)}><Menu/></button>
          <span className="divider desktop"/><span className="desktop">Espace de travail</span>
          <ChevronRight className="desktop" size={15}/><strong>{links[page]}</strong>
        </div>
        <div className="flex items-center gap-4">
          <span className={'serverStatus' + (online ? ' online' : '')}><i/>
            <span>{online ? 'Serveur connecté' : 'Reconnexion…'}</span>
          </span>
          <span className="divider"/><button className="iconButton" onClick={help} title="Aide" aria-label="Aide"><CircleHelp/></button>
        </div>
      </header>
      <main className={'page ' + page}>
        <Page {...{ jobs, sites, id, busy, act, alert, online, draft, setDraft }} live={live}
          logs={logs[live?.id] ?? []} start={(input) => runAction('start', null, input)}/>
      </main>
    </div>
    {modal?.kind === 'help' && <Modal title="Guide d’utilisation" close={close}>
      <div className="guide">
        <h3>1. Préparer la recherche</h3>
        <p>Ouvrez une plateforme, cherchez un métier et copiez l’adresse de la page de résultats.</p>
        <div className="flex flex-wrap gap-3">{Object.entries(domains).map(([key, domain]) =>
          <External key={key} url={'https://www.' + domain}>{sites[key]?.label}</External>)}</div>
        <h3>2. Lancer et suivre</h3>
        <p>Collez l’URL sous Nouvelle collecte. Pour un premier essai, limitez la recherche à cinq offres. Vous pouvez lancer plusieurs collectes et changer de page à tout moment.</p>
        <h3>3. Consulter et exporter</h3>
        <p>Résultats permet de filtrer les offres et de télécharger la sélection complète. Retrouvez vos collectes dans Historique pour les reprendre.</p>
      </div>
    </Modal>}
    {modal?.job && <Modal title={modal.kind === 'stop' ? 'Arrêter la collecte ?' : 'Reprendre la collecte'} close={close}>
      <form onSubmit={(e) => {
        e.preventDefault();
        runAction(modal.kind, modal.job, modal.kind === 'stop' ? {} : {
          max: max ? Number(max) : null, ...(actionId ? { nextActionId: actionId } : {}),
        }).catch(() => {});
      }}>
        <h3 className="mb-3">{nameOf(modal.job)}</h3>
        {modal.kind === 'stop' ? <p>Les fiches enregistrées resteront disponibles. La collecte pourra être reprise depuis l’historique.</p>
          : <><p>Les fiches déjà récupérées seront réutilisées. Augmentez la limite pour poursuivre une recherche limitée.</p>
            <label className="field mt-5">Limite totale d’offres<input type="number" min="1" max="1000000" placeholder="Sans limite"
              value={max} onChange={(e) => setMax(e.target.value)}/></label>
            {modal.job.source === 'ausbildung-de' && <label className="field mt-4">Identifiant Next.js (facultatif)
              <input value={actionId} onChange={(e) => setActionId(e.target.value)}/></label>}
          </>}
        {error && <p role="alert" className="dangerText mt-4">{error}</p>}
        <div className="flex justify-end gap-3 mt-6">
          <button type="button" className="secondary" onClick={close}>Annuler</button>
          <button className={modal.kind === 'stop' ? 'danger' : 'primary'} disabled={busy}>
            {modal.kind === 'stop' ? 'Arrêter' : 'Reprendre'}</button>
        </div>
      </form>
    </Modal>}
    {!modal && error && <div role="alert" className="toast"><TriangleAlert/>{error}
      <button className="iconButton" onClick={() => alert('')} aria-label="Fermer"><X/></button></div>}
  </div>;
}
