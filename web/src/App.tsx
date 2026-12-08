import { ArrowLeft, CarFront, Droplets, GraduationCap, HeartPulse, Home, Info, Link2, Search, Shield, TrainFront, Trees, University, type LucideIcon } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { accidents, floods, geocode, LEISURE_LABELS, nearestColleges, nearestLeisure, type Accidents, type Colleges, type Leisure, insideCity, type Boundary, nearestHealth, nearestSchools, safety, transit, type Schools, type Data, type Flood, type Health, type Transit, type LngLat, type Place } from "./data";
import { Map } from "./Map";

const panel = "rounded-2xl border border-white/10 bg-slate-950/90 shadow-2xl backdrop-blur";
const fmt = (n: number) => n.toLocaleString("pt-BR");

function fromUrl(): Place | null {
  const params = new URLSearchParams(location.hash.slice(1));
  const lat = Number(params.get("lat"));
  const lon = Number(params.get("lon"));
  if (!lat || !lon) return null;
  return { point: [lon, lat], label: params.get("q") || "Ponto no mapa" };
}

export function App() {
  const [data, setData] = useState<Data | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [flood, setFlood] = useState<Flood | null>(null);
  const [crashes, setCrashes] = useState<Accidents | null>(null);
  const [leisure, setLeisure] = useState<Leisure | null>(null);
  const [colleges, setColleges] = useState<Colleges | null>(null);
  const [transitData, setTransit] = useState<Transit | null>(null);
  const [schools, setSchools] = useState<Schools | null>(null);
  const [boundary, setBoundary] = useState<Boundary | null>(null);
  const [error, setError] = useState("");
  const [place, setPlace] = useState<Place | null>(fromUrl);
  const [hotspots, setHotspots] = useState(true);
  const [about, setAbout] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/celulares.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setData)
      .catch(() => setError("Dados não encontrados. Rode scripts/gerar_celulares.py."));
  }, []);

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/saude.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/alagamento.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setFlood)
      .catch(() => setFlood(null));
  }, []);

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/faculdades.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setColleges)
      .catch(() => setColleges(null));
  }, []);

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/lazer.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setLeisure)
      .catch(() => setLeisure(null));
  }, []);

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/acidentes.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setCrashes)
      .catch(() => setCrashes(null));
  }, []);

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/transporte.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setTransit)
      .catch(() => setTransit(null));
  }, []);

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/escolas.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setSchools)
      .catch(() => setSchools(null));
  }, []);

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/limite.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setBoundary)
      .catch(() => setBoundary(null));
  }, []);

  function choose(next: Place | null) {
    if (next && boundary && !insideCity(boundary, next.point)) {
      setError("Esse ponto fica fora da cidade de São Paulo. Por enquanto, os dados cobrem só a capital.");
      return;
    }
    setPlace(next);
    setError("");
    const hash = next
      ? `#${new URLSearchParams({ lat: next.point[1].toFixed(5), lon: next.point[0].toFixed(5), q: next.label })}`
      : location.pathname;
    history.replaceState(null, "", hash);
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = String(new FormData(event.currentTarget).get("q")).trim();
    if (!query) return;
    setBusy(true);
    setError("");
    try {
      const found = await geocode(query);
      if (found) choose(found);
      else setError("Endereço não encontrado em São Paulo.");
    } catch {
      setError("A busca falhou. Clique em um ponto do mapa.");
    } finally {
      setBusy(false);
    }
  }

  const form = (
    <form onSubmit={search} className="flex gap-2">
      <input
        name="q"
        required
        aria-label="Endereço em São Paulo"
        placeholder="Rua e número"
        className="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/5 px-4 py-3 outline-none focus:border-emerald-400"
      />
      <button className="flex items-center gap-2 rounded-xl bg-emerald-400 px-4 font-medium text-slate-950 hover:bg-emerald-300">
        <Search size={18} aria-hidden />
        <span className="hidden sm:inline">{busy ? "Buscando…" : "Analisar"}</span>
      </button>
    </form>
  );

  return (
    <main className="relative h-full overflow-hidden">
      <Map
        data={data}
        flood={flood}
        crashes={crashes}
        leisure={leisure}
        colleges={colleges}
        health={health}
        transit={transitData}
        schools={schools}
        boundary={boundary}
        hotspots={hotspots}
        point={place?.point ?? null}
        onPick={(point: LngLat) => choose({ point, label: "Ponto no mapa" })}
      />

      <button
        onClick={() => setAbout(!about)}
        className={`${panel} absolute right-14 top-3 z-20 flex items-center gap-2 px-3 py-2 text-sm`}
      >
        <Info size={16} aria-hidden /> Como funciona
      </button>

      {!place && (
        <section className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-4">
          <div className={`${panel} pointer-events-auto w-full max-w-xl p-6 sm:p-8`}>
            <p className="text-sm font-medium text-emerald-300">Dá pra morar aqui?</p>
            <h1 className="mb-2 mt-1 text-3xl font-semibold sm:text-4xl">Onde você quer morar?</h1>
            <p className="mb-5 text-slate-400">Veja o que os dados públicos dizem sobre o entorno antes de assinar.</p>
            {form}
            <p className="mt-3 text-sm text-slate-500">Ou clique em um ponto do mapa. Por enquanto, só a cidade de São Paulo (área sem sombra).</p>
            {error && <p role="alert" className="mt-3 text-sm text-rose-400">{error}</p>}
          </div>
        </section>
      )}

      {place && (
        <aside className={`${panel} absolute bottom-0 left-0 z-10 max-h-[60%] w-full overflow-auto p-4 md:bottom-3 md:left-3 md:top-3 md:max-h-none md:w-[400px]`}>
          <button onClick={() => choose(null)} className="mb-3 flex items-center gap-1 text-sm text-slate-400 hover:text-white">
            <ArrowLeft size={16} aria-hidden /> Início
          </button>
          {form}
          {error && <p role="alert" className="mt-3 text-sm text-rose-400">{error}</p>}
          <Report data={data} schools={schools} transit={transitData} flood={flood} crashes={crashes} leisure={leisure} colleges={colleges} health={health} place={place} hotspots={hotspots} onHotspots={setHotspots} />
        </aside>
      )}

      {about && <About data={data} onClose={() => setAbout(false)} />}
    </main>
  );
}

function Card({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
      <h3 className="mb-1 flex items-center gap-2 text-sm text-slate-400">
        <Icon size={16} aria-hidden /> {title}
      </h3>
      {children}
    </div>
  );
}

const soon = <p className="text-sm text-slate-500">Em breve. Ainda não analisamos este tema.</p>;

interface ReportProps {
  data: Data | null;
  health: Health | null;
  flood: Flood | null;
  crashes: Accidents | null;
  leisure: Leisure | null;
  colleges: Colleges | null;
  transit: Transit | null;
  schools: Schools | null;
  place: Place;
  hotspots: boolean;
  onHotspots: (value: boolean) => void;
}

function Report({ data, schools, transit: transitData, flood, crashes, leisure, colleges, health, place, hotspots, onHotspots }: ReportProps) {
  const [copied, setCopied] = useState("");
  if (!data) return <p className="mt-4 text-slate-400">Carregando dados…</p>;
  const s = safety(data, place.point, hotspots);

  async function share() {
    try {
      await navigator.clipboard.writeText(location.href);
      setCopied("Link copiado");
    } catch {
      setCopied("Copie o endereço da barra do navegador");
    }
  }

  return (
    <div aria-live="polite" className="mt-4 space-y-3">
      <div>
        <p className="text-sm text-slate-400">{place.label}</p>
        <h2 className="text-2xl font-semibold leading-tight">{s.level.headline}</h2>
      </div>

      <Card icon={Shield} title="Segurança do celular">
        <p className={`text-xl font-semibold ${s.level.color}`}>{s.level.text}</p>
        <p className="text-sm">
          {fmt(s.total)} boletins a até {data.radius} m: {fmt(s.roubo)} roubos e {fmt(s.furto)} furtos.
        </p>
        <div className="my-3 h-2 rounded-full bg-gradient-to-r from-emerald-400 via-amber-300 to-rose-500">
          <div className="relative -top-1 h-4 w-1 rounded bg-white" style={{ marginLeft: `${s.percentile}%` }} />
        </div>
        <p className="text-sm text-slate-400">
          Acima de cerca de {s.percentile}% das áreas comparadas. Mediana da cidade: {fmt(s.median)}.
        </p>
        <label className="mt-3 flex items-center gap-2 text-sm text-slate-400">
          <input type="checkbox" checked={hotspots} onChange={(e) => onHotspots(e.target.checked)} />
          Contar pontos de concentração
        </label>
      </Card>

      <Card icon={Droplets} title="Alagamento">
        {flood ? <FloodSummary flood={flood} point={place.point} /> : soon}
      </Card>
      <Card icon={CarFront} title="Acidentes de trânsito">
        {crashes ? <AccidentSummary data={crashes} point={place.point} /> : soon}
      </Card>
      <Card icon={TrainFront} title="Transporte">
        {transitData ? <TransitSummary data={transitData} point={place.point} /> : soon}
      </Card>
      <Card icon={GraduationCap} title="Escolas">
        {schools ? <SchoolList data={schools} point={place.point} /> : soon}
      </Card>
      <Card icon={University} title="Faculdades">
        {colleges ? <CollegeList data={colleges} point={place.point} /> : soon}
      </Card>
      <Card icon={Trees} title="Lazer e compras">
        {leisure ? <LeisureList data={leisure} point={place.point} /> : soon}
      </Card>
      <Card icon={HeartPulse} title="Saúde pública">
        {health ? <HealthList health={health} point={place.point} /> : soon}
      </Card>
      <Card icon={Home} title="Preço de venda">{soon}</Card>

      <div className="border-t border-white/10 pt-3 text-sm">
        <h3 className="font-medium">Antes de fechar, verifique</h3>
        <ul className="mt-1 list-disc pl-5 text-slate-400">
          <li>Visite à noite e no fim de semana.</li>
          <li>Pergunte a vizinhos e porteiros onde evitam usar o celular.</li>
          <li>Pergunte se a rua já alagou.</li>
        </ul>
      </div>

      <button onClick={share} className="flex items-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm hover:bg-white/5">
        <Link2 size={16} aria-hidden /> {copied || "Copiar link"}
      </button>
    </div>
  );
}

function SchoolList({ data, point }: { data: Schools; point: LngLat }) {
  const km = `${data.countRadius / 1000} km`.replace(".", ",");
  return (
    <>
      <ul className="space-y-2">
        {nearestSchools(data, point).map((s) => (
          <li key={s.kind} className="text-sm">
            <div className="flex justify-between gap-2">
              <b>{s.label}</b>
              <span className={s.metres <= s.median.nearest ? "text-emerald-300" : "text-amber-300"}>{distance(s.metres)}</span>
            </div>
            <div className="text-slate-400">
              {s.name}
              {s.network && s.kind !== "particular" && ` · ${s.network}`}
            </div>
            <div className="text-xs text-slate-500">
              {s.count} a até {km} (mediana da cidade: {s.median.count}). Mais próxima, na mediana: {distance(s.median.nearest)}.
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-slate-500">
        GeoSampa. Distância em linha reta. A matrícula na rede pública segue o zoneamento, não a escola mais próxima.
      </p>
    </>
  );
}

function TransitSummary({ data, point }: { data: Transit; point: LngLat }) {
  const t = transit(data, point);
  const rows = [
    { label: "Metrô", ...t.metro },
    { label: "Trem (CPTM)", ...t.trem },
    { label: "Terminal de ônibus", ...t.terminal },
  ];
  return (
    <>
      <p className={`text-xl font-semibold ${t.level.color}`}>{t.level.text}</p>
      <ul className="mt-2 space-y-2">
        {rows.map((r) => (
          <li key={r.label} className="text-sm">
            <div className="flex justify-between gap-2">
              <b>{r.label}</b>
              <span className={r.metres <= r.median ? "text-emerald-300" : "text-amber-300"}>{distance(r.metres)}</span>
            </div>
            <div className="text-slate-400">
              {r.name}
              {r.lines && r.label !== "Terminal de ônibus" && ` · ${r.lines.includes(",") ? "linhas" : "linha"} ${r.lines}`}
            </div>
            <div className="text-xs text-slate-500">Mediana da cidade: {distance(r.median)}</div>
          </li>
        ))}
      </ul>
      {t.stops !== null && (
        <p className="mt-2 text-sm">
          {t.stops} pontos de ônibus a até {data.stopRadius} m
          {data.median.stops !== undefined && ` (mediana da cidade: ${data.median.stops})`}.
        </p>
      )}
      <p className="mt-2 text-xs text-slate-500">GeoSampa. Distância em linha reta, não a pé.</p>
    </>
  );
}

function FloodSummary({ flood, point }: { flood: Flood; point: LngLat }) {
  const { count, nearest } = floods(flood, point);
  const [text, color] =
    count === 0
      ? ["Nenhum registro por perto", "text-emerald-300"]
      : count < 3
        ? ["Há registros por perto", "text-amber-300"]
        : ["Vários registros por perto", "text-rose-400"];
  return (
    <>
      <p className={`text-xl font-semibold ${color}`}>{text}</p>
      <p className="text-sm">
        {count} {count === 1 ? "ocorrência" : "ocorrências"} a até {flood.radius} m. A mais próxima está a {distance(nearest)}.
      </p>
      <p className="mt-2 text-xs text-slate-500">
        Defesa Civil via GeoSampa, {flood.period[0]} a {flood.period[1]}. Em {flood.shareWithout}% dos locais comparados
        não há registro no raio. Ausência de registro não garante que não alaga.
      </p>
    </>
  );
}

function CollegeList({ data, point }: { data: Colleges; point: LngLat }) {
  const km = `${data.countRadius / 1000} km`.replace(".", ",");
  return (
    <>
      <ul className="space-y-2">
        {nearestColleges(data, point).map((c) => (
          <li key={c.kind} className="text-sm">
            <div className="flex justify-between gap-2">
              <b>{c.label}</b>
              <span className={c.metres <= c.median.nearest ? "text-emerald-300" : "text-amber-300"}>{distance(c.metres)}</span>
            </div>
            <div className="text-slate-400">
              {c.name}
              {c.acronym && c.acronym.toLowerCase() !== c.name.toLowerCase() && ` (${c.acronym})`}
            </div>
            <div className="text-xs text-slate-500">
              {fmt(c.students)} matrículas presenciais. {c.count} a até {km} (mediana da cidade: {c.median.count}).
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-slate-500">
        Censo da Educação Superior {data.year} (INEP). O censo traz o endereço da sede de cada instituição, não de cada
        campus: quem tem vários campi aparece num ponto só.
      </p>
    </>
  );
}

function LeisureList({ data, point }: { data: Leisure; point: LngLat }) {
  const l = nearestLeisure(data, point);
  const km = `${data.countRadius / 1000} km`.replace(".", ",");
  const m = data.median;
  const rows = [
    {
      label: "Parque municipal",
      name: l.park.name,
      metres: l.park.metres,
      median: m.parque,
      note: `Mediana da cidade: ${distance(m.parque)}`,
    },
    {
      label: "Feira livre",
      name: `${l.feira.name} · ${l.feira.extra}`,
      metres: l.feira.metres,
      median: m.feira.nearest,
      note: `${l.feira.count} a até ${km}${l.feira.days.length ? ` (${l.feira.days.join(", ")})` : ""}. Mediana da cidade: ${m.feira.count}.`,
    },
    {
      label: "Shopping",
      name: `${l.shopping.name}${l.shopping.extra ? ` · ${l.shopping.extra} lojas` : ""}`,
      metres: l.shopping.metres,
      median: m.shopping.nearest,
      note: `Mais próximo, na mediana: ${distance(m.shopping.nearest)}`,
    },
    {
      label: "Cultura",
      name: `${l.cultura.name} · ${LEISURE_LABELS[l.cultura.kind].toLowerCase()}`,
      metres: l.cultura.metres,
      median: m.cultura.nearest,
      note: `${l.cultura.count} bibliotecas, museus, centros culturais, teatros e cinemas a até ${km} (mediana: ${m.cultura.count}).`,
    },
    {
      label: "Esporte público",
      name: l.esporte.name,
      metres: l.esporte.metres,
      median: m.esporte.nearest,
      note: `${l.esporte.count} centros esportivos e clubes da comunidade a até ${km} (mediana: ${m.esporte.count}).`,
    },
  ];
  return (
    <>
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.label} className="text-sm">
            <div className="flex justify-between gap-2">
              <b>{r.label}</b>
              <span className={r.metres <= r.median ? "text-emerald-300" : "text-amber-300"}>
                {r.metres === 0 ? "aqui" : distance(r.metres)}
              </span>
            </div>
            <div className="text-slate-400">{r.name}</div>
            <div className="text-xs text-slate-500">{r.note}</div>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-slate-500">
        GeoSampa. Distância em linha reta; no parque, até a borda. Parques estaduais (Villa-Lobos, Juventude, Água Branca)
        ainda não entram.
      </p>
    </>
  );
}

function AccidentSummary({ data, point }: { data: Accidents; point: LngLat }) {
  const a = accidents(data, point);
  return (
    <>
      <p className={`text-xl font-semibold ${a.level.color}`}>{a.level.text}</p>
      <p className="text-sm">
        {fmt(a.count)} {a.count === 1 ? "acidente" : "acidentes"} com vítima a até {data.radius} m em 12 meses
        {a.count > 0 && `: ${fmt(a.pedestrian)} ${a.pedestrian === 1 ? "atropelamento" : "atropelamentos"} e ${fmt(a.fatal)} com morte`}.
      </p>
      <p className="mt-2 text-xs text-slate-500">
        Infosiga (Detran-SP), {data.period[0]} a {data.period[1]}. Mediana da cidade: {data.median}. Avenidas movimentadas
        concentram registros; {data.missing}% dos acidentes não têm local e ficam de fora.
      </p>
    </>
  );
}

const distance = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`);

function HealthList({ health, point }: { health: Health; point: LngLat }) {
  return (
    <>
      <ul className="space-y-2">
        {nearestHealth(health, point).map((h) => (
          <li key={h.kind} className="text-sm">
            <div className="flex justify-between gap-2">
              <b>{h.label}</b>
              <span className={h.metres <= h.median ? "text-emerald-300" : "text-amber-300"}>{distance(h.metres)}</span>
            </div>
            <div className="text-slate-400">{h.name}</div>
            <div className="text-xs text-slate-500">Mediana da cidade: {distance(h.median)}</div>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-slate-500">
        Distância em linha reta. A unidade mais próxima pode não ser a de referência do endereço.
      </p>
    </>
  );
}

function About({ data, onClose }: { data: Data | null; onClose: () => void }) {
  return (
    <div className={`${panel} absolute right-3 top-16 z-30 w-[min(360px,calc(100%-1.5rem))] p-4 text-sm`}>
      <h2 className="mb-2 text-base font-semibold">Como funciona</h2>
      <ol className="mb-3 list-decimal pl-5 text-slate-300">
        <li>Baixamos a planilha de celulares subtraídos da SSP-SP.</li>
        <li>Um script em Python filtra roubos e furtos da capital e agrega por coordenada.</li>
        <li>O navegador soma o que está dentro do raio escolhido.</li>
        <li>Limite do município: malha municipal do IBGE. Os dados cobrem só a cidade de São Paulo.</li>
        <li>Escolas: equipamentos de educação públicos e particulares do GeoSampa.</li>
        <li>Transporte: estações de metrô e trem, terminais e pontos de ônibus do GeoSampa.</li>
        <li>Alagamento vem das ocorrências publicadas no GeoSampa.</li>
        <li>Faculdades: Censo da Educação Superior (INEP), endereço da sede convertido em coordenada pelo OpenStreetMap.</li>
        <li>Lazer e compras: parques municipais, shoppings, cultura, esporte e feiras livres do GeoSampa.</li>
        <li>Acidentes: sinistros de trânsito com vítima do Infosiga (Detran-SP), últimos 12 meses.</li>
        <li>Saúde vem do CNES (Ministério da Saúde): unidades ativas que atendem pelo SUS; hospitais, só os da administração pública.</li>
      </ol>
      <p className="text-slate-400">
        {data && `Período: ${data.period[0]} a ${data.period[1]}. `}
        Mais gente circulando tende a gerar mais boletins; o número não mede o risco por pessoa. Registros sem
        coordenada ficam de fora.
      </p>
      <button onClick={onClose} className="mt-3 rounded-lg border border-white/15 px-3 py-1">Fechar</button>
    </div>
  );
}
