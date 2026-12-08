import {
  ArrowLeft, Bike as BikeIcon, Lock, SlidersHorizontal, Users, Car, CarFront, ChevronRight, Droplets, GraduationCap, HeartPulse, Home, Info, Link2, Moon, Search, Shield, Sun,
  TrainFront, Trees, University, X, type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { accidents, buildIndexes, busStops, floods, profile, safety, vehicles, type Area } from "./area";
import {
  geocode, insideCity, LANE_LABELS, LEISURE_LABELS, nearestBike, nearestColleges, nearestHealth, nearestLeisure, nearestSchools,
  transit, type Accidents, type Boundary, type Colleges, type Data, type Flood, type Health, type Leisure,
  type Bike, type Census, type LngLat, type Place, type Schools, type Transit, type Vehicles,
} from "./data";
import { Map, type Group } from "./Map";

const panel = "rounded-2xl border border-line bg-panel shadow-2xl backdrop-blur";
const fmt = (n: number) => n.toLocaleString("pt-BR");
const distance = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`);

function fromUrl(): Place | null {
  const params = new URLSearchParams(location.hash.slice(1));
  const lat = Number(params.get("lat"));
  const lon = Number(params.get("lon"));
  if (!lat || !lon) return null;
  return { point: [lon, lat], label: params.get("q") || "Ponto no mapa" };
}

/** Carrega um arquivo de public/data; null se ainda não foi gerado. */
function useData<T>(name: string, onMissing?: () => void) {
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/${name}.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setValue)
      .catch(() => onMissing?.());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);
  return value;
}

type Theme = "light" | "dark";
function useTheme() {
  const [theme, setTheme] = useState<Theme>(
    () => (localStorage.getItem("theme") as Theme) || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"),
  );
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("theme", theme);
  }, [theme]);
  return [theme, setTheme] as const;
}

interface Sources {
  data: Data | null;
  health: Health | null;
  flood: Flood | null;
  crashes: Accidents | null;
  leisure: Leisure | null;
  colleges: Colleges | null;
  transit: Transit | null;
  schools: Schools | null;
  cars: Vehicles | null;
  bike: Bike | null;
  census: Census | null;
}

export function App() {
  const [error, setError] = useState("");
  const sources: Sources = {
    data: useData<Data>("celulares", () => setError("Dados não encontrados. Rode scripts/gerar_celulares.py.")),
    health: useData<Health>("saude"),
    flood: useData<Flood>("alagamento"),
    crashes: useData<Accidents>("acidentes"),
    leisure: useData<Leisure>("lazer"),
    colleges: useData<Colleges>("faculdades"),
    transit: useData<Transit>("transporte"),
    schools: useData<Schools>("escolas"),
    cars: useData<Vehicles>("veiculos"),
    bike: useData<Bike>("bike"),
    census: useData<Census>("censo"),
  };
  const boundary = useData<Boundary>("limite");
  const [theme, setTheme] = useTheme();
  const [place, setPlace] = useState<Place | null>(fromUrl);
  const [hotspots, setHotspots] = useState(true);
  const [radius, setRadius] = useState(500);
  const indexes = useMemo(
    () => buildIndexes(sources.data, sources.crashes, sources.flood, sources.transit, sources.cars, sources.census),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sources.data, sources.crashes, sources.flood, sources.transit, sources.cars, sources.census],
  );
  const area: Area = { ...indexes, radius };
  const [about, setAbout] = useState(false);
  // card aberto no painel: o mapa mostra só as camadas dele
  const [focus, setFocus] = useState<string | null>(null);
  const focused = TOPICS.find((t) => t.id === focus && t.layers);
  const [busy, setBusy] = useState(false);

  function choose(next: Place | null) {
    if (next && boundary && !insideCity(boundary, next.point)) {
      setError("Esse ponto fica fora da cidade de São Paulo. Por enquanto, os dados cobrem só a capital.");
      return;
    }
    setPlace(next);
    setError("");
    if (!next) setFocus(null);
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

  const form = (big: boolean) => (
    <form onSubmit={search} className="flex gap-2">
      <input
        name="q"
        required
        aria-label="Endereço em São Paulo"
        placeholder="Rua e número"
        className={`min-w-0 flex-1 rounded-xl border border-line bg-raised px-4 text-ink outline-none placeholder:text-faint focus:border-accent ${big ? "py-3" : "py-2 text-sm"}`}
      />
      <button
        className={`flex items-center gap-2 rounded-xl bg-accent font-medium text-accent-ink hover:opacity-90 ${big ? "px-4" : "px-3 text-sm"}`}
      >
        <Search size={big ? 18 : 16} aria-hidden />
        <span className={big ? "hidden sm:inline" : "sr-only"}>{busy ? "Buscando…" : "Analisar"}</span>
      </button>
    </form>
  );

  return (
    <main className="relative h-full overflow-hidden">
      <Map
        key={theme}
        theme={theme}
        data={sources.data}
        flood={sources.flood}
        crashes={sources.crashes}
        leisure={sources.leisure}
        colleges={sources.colleges}
        health={sources.health}
        transit={sources.transit}
        schools={sources.schools}
        cars={sources.cars}
        bike={sources.bike}
        focus={focused ? { label: focused.title, groups: focused.layers! } : null}
        boundary={boundary}
        hotspots={hotspots}
        radius={radius}
        point={place?.point ?? null}
        onPick={(point: LngLat) => choose({ point, label: "Ponto no mapa" })}
      />

      <div className="absolute right-14 top-3 z-20 flex gap-2">
        <button
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          aria-label={theme === "dark" ? "Usar modo claro" : "Usar modo escuro"}
          className={`${panel} grid h-9 w-9 place-items-center text-muted hover:text-ink`}
        >
          {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
        </button>
        <button onClick={() => setAbout(!about)} className={`${panel} flex h-9 items-center gap-2 px-3 text-sm text-muted hover:text-ink`}>
          <Info size={16} aria-hidden /> Como funciona
        </button>
      </div>

      {!place && (
        <section className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-4">
          <div className={`${panel} pointer-events-auto w-full max-w-xl p-6 sm:p-8`}>
            <p className="text-sm font-medium text-accent">Como é morar aqui?</p>
            <h1 className="mb-2 mt-1 text-3xl font-semibold sm:text-4xl">Onde você quer morar?</h1>
            <p className="mb-5 text-muted">
              Transporte, segurança, escolas, saúde, lazer e quem mora no entorno, com dados públicos e uma nota
              ajustada ao que importa para você.
            </p>
            {form(true)}
            <p className="mt-3 text-sm text-faint">Ou clique em um ponto do mapa. Por enquanto, só a cidade de São Paulo (área sem sombra).</p>
            {error && <p role="alert" className="mt-3 text-sm text-bad">{error}</p>}
          </div>
        </section>
      )}

      {place && (
        <aside
          className={`${panel} absolute bottom-0 left-0 z-10 flex max-h-[62%] w-full flex-col overflow-hidden md:bottom-3 md:left-3 md:top-3 md:max-h-none md:w-[380px]`}
        >
          <div className="border-b border-line p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-semibold text-accent">Como é morar aqui?</span>
              <button onClick={() => choose(null)} aria-label="Fechar e voltar ao início" className="rounded-lg p-1 text-faint hover:bg-raised hover:text-ink">
                <X size={16} />
              </button>
            </div>
            {form(false)}
            {error && <p role="alert" className="mt-2 text-sm text-bad">{error}</p>}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            <Report key={place.point.join()} sources={sources} area={area} place={place} hotspots={hotspots} onHotspots={setHotspots} onRadius={setRadius} onFocus={setFocus} />
          </div>
        </aside>
      )}

      {about && <About data={sources.data} onClose={() => setAbout(false)} />}
    </main>
  );
}

/* ---------- resumo por tema ---------- */

type Status = "good" | "ok" | "warn" | "bad" | "none";
const TONE: Record<Status, { text: string; dot: string }> = {
  good: { text: "text-good", dot: "bg-good" },
  ok: { text: "text-info", dot: "bg-info" },
  warn: { text: "text-warn", dot: "bg-warn" },
  bad: { text: "text-bad", dot: "bg-bad" },
  none: { text: "text-faint", dot: "bg-faint" },
};

interface Summary {
  status: Status;
  /** comparação com a cidade, curta */
  label: string;
  /** o número que importa */
  value: string;
  /** nota de 0 a 100 do tema; sem nota, o tema fica fora do score */
  score?: number;
}

interface Ctx extends Sources {
  point: LngLat;
  area: Area;
  hotspots: boolean;
  onHotspots: (v: boolean) => void;
}

interface Topic {
  id: string;
  title: string;
  icon: LucideIcon;
  summary: (c: Ctx) => Summary | null;
  detail: (c: Ctx) => ReactNode;
  /** camadas do mapa que ficam visíveis com o card aberto */
  layers?: Group[];
  /** risco que aconteceu de fato: sempre entra na nota, com peso fixo */
  risk?: true;
}

/** 50 na mediana da cidade, perto de 100 bem mais perto, perto de 0 bem mais longe */
const closeness = (metres: number, median: number) => Math.round(100 / (1 + Math.pow(Math.max(metres, 0) / Math.max(median, 1), 1.5)));

const near = (metres: number, median: number): Pick<Summary, "status" | "label" | "score"> => ({
  score: closeness(metres, median),
  ...nearLabel(metres, median),
});
const nearLabel = (metres: number, median: number): Pick<Summary, "status" | "label"> =>
  metres <= median * 0.6
    ? { status: "good", label: "Bem mais perto que a mediana" }
    : metres <= median
      ? { status: "good", label: "Mais perto que a mediana" }
      : metres <= median * 1.6
        ? { status: "ok", label: "Um pouco mais longe" }
        : { status: "warn", label: "Mais longe que a mediana" };

const TOPICS: Topic[] = [
  {
    id: "transit",
    layers: ["transit"],
    title: "Transporte",
    icon: TrainFront,
    summary: ({ transit: t, point }) => {
      if (!t) return null;
      const r = transit(t, point);
      const rail = r.metro.metres <= r.trem.metres ? { kind: "Metrô", ...r.metro } : { kind: "Trem", ...r.trem };
      const status: Status = r.level.text === "Muito bom" ? "good" : r.level.text === "Bom" ? "ok" : "warn";
      return { status, label: r.level.text, value: `${rail.kind} ${rail.name} a ${distance(rail.metres)}`, score: closeness(rail.metres, rail.median) };
    },
    detail: ({ transit: t, point, area }) => t && <TransitDetail data={t} point={point} area={area} />,
  },
  {
    id: "bike",
    layers: ["bike"],
    title: "Bicicleta",
    icon: BikeIcon,
    summary: ({ bike, point, area }) => {
      if (!bike) return null;
      const b = nearestBike(bike, point, area.radius);
      return { ...near(b.lane.metres, bike.median), value: `${LANE_LABELS[b.lane.kind]} a ${distance(b.lane.metres)}` };
    },
    detail: ({ bike, point, area }) => bike && <BikeDetail data={bike} point={point} area={area} />,
  },
  {
    id: "security",
    risk: true,
    layers: ["crime"],
    title: "Celular",
    icon: Shield,
    summary: ({ data, point, hotspots, area }) => {
      if (!data || !area.thefts) return null;
      const s = safety(area, point, hotspots);
      return { status: s.level.status, label: s.level.text, value: `${fmt(s.total)} roubos e furtos em ${distance(area.radius)}`, score: 100 - s.percentile };
    },
    detail: (c) => c.data && c.area.thefts && <SecurityDetail {...c} data={c.data} />,
  },
  {
    id: "vehicles",
    risk: true,
    layers: ["vehicles"],
    title: "Veículos",
    icon: Car,
    summary: ({ cars, point, area }) => {
      if (!cars || !area.cars) return null;
      const v = vehicles(area, point);
      return { status: v.level.status, label: v.level.text, value: `${fmt(v.total)} carros e motos levados em ${distance(area.radius)}`, score: 100 - v.percentile };
    },
    detail: ({ cars, point, area }) => cars && area.cars && <VehicleDetail data={cars} point={point} area={area} />,
  },
  {
    id: "accidents",
    risk: true,
    layers: ["traffic"],
    title: "Trânsito",
    icon: CarFront,
    summary: ({ crashes, point, area }) => {
      if (!crashes || !area.refs.length) return null;
      const a = accidents(area, point);
      return { status: a.level.status, label: a.level.text, value: `${fmt(a.count)} acidentes com vítima em ${distance(area.radius)}`, score: 100 - a.percentile };
    },
    detail: ({ crashes, point, area }) => crashes && area.refs.length > 0 && <AccidentDetail data={crashes} point={point} area={area} />,
  },
  {
    id: "flood",
    risk: true,
    layers: ["flood"],
    title: "Alagamento",
    icon: Droplets,
    summary: ({ flood, point, area }) => {
      if (!flood || !area.refs.length) return null;
      const { count } = floods(area, flood, point);
      const r = distance(area.radius);
      return count === 0
        ? { status: "good", label: "Sem registro por perto", value: `Nenhuma ocorrência em ${r}`, score: 100 }
        : { status: count < 3 ? "warn" : "bad", label: "Há registros por perto", value: `${count} ${count === 1 ? "ocorrência" : "ocorrências"} em ${r}`, score: Math.max(10, 70 - 20 * count) };
    },
    detail: ({ flood, point, area }) => flood && area.refs.length > 0 && <FloodDetail flood={flood} point={point} area={area} />,
  },
  {
    id: "schools",
    layers: ["schools"],
    title: "Escolas",
    icon: GraduationCap,
    summary: ({ schools, point }) => {
      if (!schools) return null;
      const [pub, inf] = nearestSchools(schools, point);
      return { ...near(Math.max(pub.metres / pub.median.nearest, inf.metres / inf.median.nearest), 1), value: `Pública a ${distance(pub.metres)} · infantil a ${distance(inf.metres)}` };
    },
    detail: ({ schools, point }) => schools && <SchoolDetail data={schools} point={point} />,
  },
  {
    id: "health",
    layers: ["health"],
    title: "Saúde",
    icon: HeartPulse,
    summary: ({ health, point }) => {
      if (!health) return null;
      const [ubs] = nearestHealth(health, point);
      return { ...near(ubs.metres, ubs.median), value: `UBS a ${distance(ubs.metres)}` };
    },
    detail: ({ health, point }) => health && <HealthDetail health={health} point={point} />,
  },
  {
    id: "leisure",
    layers: ["leisure", "culture", "shops"],
    title: "Lazer",
    icon: Trees,
    summary: ({ leisure, point }) => {
      if (!leisure) return null;
      const l = nearestLeisure(leisure, point);
      return { ...near(l.park.metres, leisure.median.parque), value: l.park.metres === 0 ? `No parque ${l.park.name}` : `Parque a ${distance(l.park.metres)} · feira a ${distance(l.feira.metres)}` };
    },
    detail: ({ leisure, point }) => leisure && <LeisureDetail data={leisure} point={point} />,
  },
  {
    id: "colleges",
    layers: ["colleges"],
    title: "Faculdades",
    icon: University,
    summary: ({ colleges, point }) => {
      if (!colleges) return null;
      const [pub, priv] = nearestColleges(colleges, point);
      const best = pub.metres / pub.median.nearest < priv.metres / priv.median.nearest ? pub : priv;
      return { ...near(best.metres, best.median.nearest), value: `${best.acronym || best.name} a ${distance(best.metres)}` };
    },
    detail: ({ colleges, point }) => colleges && <CollegeDetail data={colleges} point={point} />,
  },
  {
    id: "profile",
    title: "Quem mora",
    icon: Users,
    summary: ({ census, point, area }) => {
      if (!census || !area.sectors) return null;
      const p = profile(area, census, point);
      const dense = p.density > p.median * 1.25 ? "Mais denso que a mediana" : p.density < p.median * 0.8 ? "Menos denso que a mediana" : "Densidade perto da mediana";
      return { status: "ok", label: dense, value: `${fmt(Math.round(p.density / 100) * 100)} hab/km² · ${p.district}` };
    },
    detail: ({ census, point, area }) => census && area.sectors && <ProfileDetail data={census} point={point} area={area} />,
  },
  {
    id: "price",
    title: "Preço",
    icon: Home,
    summary: () => ({ status: "none", label: "Em breve", value: "Preço de venda (ITBI)" }),
    detail: () => <p className="text-sm text-faint">Ainda não analisamos este tema.</p>,
  },
];

/* ---------- nota do entorno, com pesos do usuário ---------- */

type Weight = 0 | 1 | 2 | 3;
type Weights = Record<string, Weight>;
const WEIGHT_LABELS = ["Não importa", "Pouco", "Importa", "Muito"];
const BALANCED: Weights = {};
const PRESETS: { label: string; weights: Weights }[] = [
  { label: "Equilibrado", weights: BALANCED },
  { label: "Família", weights: { schools: 3, health: 3, leisure: 3, colleges: 0, bike: 1 } },
  { label: "Sem carro", weights: { transit: 3, bike: 3, health: 2, leisure: 2 } },
  { label: "Estudante", weights: { colleges: 3, transit: 3, bike: 2, schools: 0, health: 1 } },
];
const RISK_WEIGHT: Weight = 2;
const weightOf = (weights: Weights, id: string): Weight =>
  TOPICS.find((t) => t.id === id)?.risk ? RISK_WEIGHT : (weights[id] ?? 2);
const sameWeights = (a: Weights, b: Weights) => TOPICS.every((t) => weightOf(a, t.id) === weightOf(b, t.id));

function useWeights() {
  const [weights, setWeights] = useState<Weights>(() => {
    try {
      return JSON.parse(localStorage.getItem("weights") || "{}");
    } catch {
      return {};
    }
  });
  useEffect(() => localStorage.setItem("weights", JSON.stringify(weights)), [weights]);
  return [weights, setWeights] as const;
}

const grade = (score: number): { status: Status; text: string } =>
  score >= 75
    ? { status: "good", text: "Muito bom para você" }
    : score >= 60
      ? { status: "good", text: "Bom para você" }
      : score >= 45
        ? { status: "ok", text: "Na média da cidade" }
        : score >= 30
          ? { status: "warn", text: "Abaixo da média" }
          : { status: "bad", text: "Fraco para o que você busca" };

function ScoreCard({ rows }: { rows: { topic: Topic; summary: Summary | null }[] }) {
  const [weights, setWeights] = useWeights();
  const [editing, setEditing] = useState(false);
  const scored = rows.filter((r) => r.summary?.score != null);
  const total = scored.reduce((acc, r) => acc + weightOf(weights, r.topic.id), 0);
  const score = total ? Math.round(scored.reduce((acc, r) => acc + r.summary!.score! * weightOf(weights, r.topic.id), 0) / total) : null;
  const g = score == null ? null : grade(score);
  const preset = PRESETS.find((p) => sameWeights(p.weights, weights));
  const ring = 2 * Math.PI * 22;

  return (
    <div className="rounded-xl border border-line bg-raised p-3">
      <div className="flex items-center gap-3">
        <svg width="56" height="56" viewBox="0 0 56 56" className="shrink-0" aria-hidden>
          <circle cx="28" cy="28" r="22" fill="none" stroke="var(--line)" strokeWidth="5" />
          {score != null && (
            <circle
              cx="28" cy="28" r="22" fill="none" strokeWidth="5" strokeLinecap="round"
              stroke={`var(--${g!.status === "ok" ? "info" : g!.status})`}
              strokeDasharray={`${(ring * score) / 100} ${ring}`}
              transform="rotate(-90 28 28)"
            />
          )}
          <text x="28" y="33" textAnchor="middle" className="fill-[var(--ink)] text-[17px] font-semibold">{score ?? "–"}</text>
        </svg>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-faint">Nota do entorno · {preset ? preset.label : "Personalizado"}</p>
          {g ? <p className={`font-semibold ${TONE[g.status].text}`}>{g.text}</p> : <p className="text-faint">Carregando…</p>}
          <p className="text-[11px] text-faint">50 é a mediana da cidade</p>
        </div>
        <button
          onClick={() => setEditing(!editing)}
          aria-expanded={editing}
          className={`flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-xs ${editing ? "border-accent text-ink" : "border-line text-muted hover:text-ink"}`}
        >
          <SlidersHorizontal size={13} aria-hidden /> Pesos
        </button>
      </div>

      {editing && (
        <div className="mt-3 border-t border-line pt-3">
          <p className="mb-1.5 flex items-center gap-1 text-xs text-muted">
            <Lock size={11} aria-hidden /> Sempre contam
          </p>
          <ul className="mb-3 space-y-1">
            {scored
              .filter((r) => r.topic.risk)
              .map(({ topic, summary }) => (
                <li key={topic.id} className="flex items-center gap-2 text-xs">
                  <topic.icon size={13} className="text-muted" aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-ink">{topic.title}</span>
                  <span className="w-6 text-right tabular-nums text-faint" title="Nota do tema">{summary!.score}</span>
                </li>
              ))}
          </ul>
          <p className="mb-2 text-xs text-muted">O que importa no seu dia a dia?</p>
          <div className="mb-3 flex flex-wrap gap-1">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                onClick={() => setWeights(p.weights)}
                aria-pressed={preset === p}
                className={`rounded-full border px-2.5 py-0.5 text-xs ${preset === p ? "border-accent bg-accent text-accent-ink" : "border-line text-muted hover:text-ink"}`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <ul className="space-y-1.5">
            {scored.filter((r) => !r.topic.risk).map(({ topic, summary }) => {
              const w = weightOf(weights, topic.id);
              return (
                <li key={topic.id} className="flex items-center gap-2 text-xs">
                  <topic.icon size={13} className={w ? "text-muted" : "text-faint"} aria-hidden />
                  <span className={`min-w-0 flex-1 truncate ${w ? "text-ink" : "text-faint line-through"}`}>{topic.title}</span>
                  <span className="w-6 text-right tabular-nums text-faint" title="Nota do tema">{summary!.score}</span>
                  <div role="radiogroup" aria-label={`Peso de ${topic.title}`} className="flex gap-0.5 rounded-md bg-panel p-0.5">
                    {WEIGHT_LABELS.map((label, i) => (
                      <button
                        key={label}
                        role="radio"
                        aria-checked={w === i}
                        title={label}
                        onClick={() => setWeights({ ...weights, [topic.id]: i as Weight })}
                        className={`h-5 w-5 rounded text-[10px] ${w === i ? "bg-accent font-semibold text-accent-ink" : "text-faint hover:bg-raised hover:text-ink"}`}
                      >
                        {i === 0 ? "–" : "●".repeat(i)}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-[11px] leading-relaxed text-faint">
            Segurança, trânsito e alagamento são o que de fato acontece por perto e entram com peso fixo. Nos outros: – não
            conta · ● pouco · ●● importa · ●●● muito. Cada tema vale 50 na mediana da cidade. Os pesos ficam salvos neste
            navegador.
          </p>
        </div>
      )}
    </div>
  );
}

interface ReportProps {
  sources: Sources;
  area: Area;
  place: Place;
  hotspots: boolean;
  onHotspots: (value: boolean) => void;
  onRadius: (value: number) => void;
  onFocus: (topic: string | null) => void;
}

function Report({ sources, area, place, hotspots, onHotspots, onRadius, onFocus }: ReportProps) {
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    onFocus(open);
    return () => onFocus(null);
  }, [open, onFocus]);
  const [copied, setCopied] = useState("");
  const ctx: Ctx = { ...sources, point: place.point, area, hotspots, onHotspots };
  const rows = TOPICS.map((topic) => ({ topic, summary: topic.summary(ctx) }));
  const strong = rows.filter((r) => r.summary?.status === "good");
  const attention = rows.filter((r) => r.summary?.status === "warn" || r.summary?.status === "bad");

  async function share() {
    try {
      await navigator.clipboard.writeText(location.href);
      setCopied("Link copiado");
    } catch {
      setCopied("Copie o endereço da barra do navegador");
    }
  }

  const current = rows.find((r) => r.topic.id === open);
  if (current) {
    const { topic, summary } = current;
    return (
      <div aria-live="polite">
        <button onClick={() => setOpen(null)} className="mb-3 flex items-center gap-1 text-sm text-muted hover:text-ink">
          <ArrowLeft size={16} aria-hidden /> Resumo
        </button>
        <div className="mb-3 flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-raised text-ink">
            <topic.icon size={18} aria-hidden />
          </span>
          <div>
            <h2 className="text-lg font-semibold leading-tight">{topic.title}</h2>
            {summary && <p className={`text-sm font-medium ${TONE[summary.status].text}`}>{summary.label}</p>}
          </div>
        </div>
        <RadiusSlider value={area.radius} onChange={onRadius} />
        {topic.detail(ctx) ?? <p className="text-sm text-faint">Carregando…</p>}
      </div>
    );
  }

  return (
    <div aria-live="polite" className="space-y-4">
      <div>
        <p className="text-xs uppercase tracking-wide text-faint">Entorno de</p>
        <h2 className="text-xl font-semibold leading-tight">{place.label}</h2>
        <p className="mt-1 text-sm text-muted">
          {strong.length} {strong.length === 1 ? "ponto forte" : "pontos fortes"} e {attention.length}{" "}
          {attention.length === 1 ? "ponto de atenção" : "pontos de atenção"}, comparando com a mediana da cidade.
        </p>
      </div>

      <ScoreCard rows={rows} />

      <RadiusSlider value={area.radius} onChange={onRadius} />

      {(strong.length > 0 || attention.length > 0) && (
        <div className="space-y-2 text-xs">
          {strong.length > 0 && <Chips label="Pontos fortes" tone="good" items={strong.map((r) => r.topic)} onOpen={setOpen} />}
          {attention.length > 0 && <Chips label="Atenção" tone="warn" items={attention.map((r) => r.topic)} onOpen={setOpen} />}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        {rows.map(({ topic, summary }) => (
          <button
            key={topic.id}
            onClick={() => setOpen(topic.id)}
            className="group flex flex-col gap-1.5 rounded-xl border border-line bg-raised p-3 text-left transition hover:border-accent/50"
          >
            <span className="flex items-center gap-1.5 text-xs text-muted">
              <topic.icon size={14} aria-hidden /> {topic.title}
              <ChevronRight size={14} className="ml-auto opacity-0 transition group-hover:opacity-100" aria-hidden />
            </span>
            <span className="text-sm font-medium leading-snug text-ink">{summary?.value ?? "Carregando…"}</span>
            {summary && (
              <span className={`mt-auto flex items-center gap-1.5 text-xs ${TONE[summary.status].text}`}>
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${TONE[summary.status].dot}`} />
                {summary.label}
              </span>
            )}
          </button>
        ))}
      </div>

      <details className="rounded-xl border border-line p-3 text-sm">
        <summary className="cursor-pointer font-medium">Antes de fechar, verifique</summary>
        <ul className="mt-2 list-disc pl-5 text-muted">
          <li>Visite à noite e no fim de semana.</li>
          <li>Pergunte a vizinhos e porteiros onde evitam usar o celular.</li>
          <li>Pergunte se a rua já alagou.</li>
          <li>Faça o trajeto até o trabalho no horário de pico.</li>
        </ul>
      </details>

      <button onClick={share} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm text-muted hover:bg-raised hover:text-ink">
        <Link2 size={16} aria-hidden /> {copied || "Copiar link desta análise"}
      </button>
    </div>
  );
}

/** Raio das contagens; o valor só vale ao soltar, para não recalcular a cada pixel. */
function RadiusSlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => draft !== value && onChange(draft);
  return (
    <div className="mb-3 rounded-xl border border-line p-3">
      <div className="mb-1 flex items-center justify-between text-xs">
        <label htmlFor="radius" className="text-muted">Raio das contagens</label>
        <span className="font-medium tabular-nums text-ink">{distance(draft)}</span>
      </div>
      <input
        id="radius"
        type="range"
        min={200}
        max={1500}
        step={100}
        value={draft}
        onChange={(e) => setDraft(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        className="w-full accent-[var(--accent)]"
      />
      <p className="text-[11px] text-faint">Vale para celular, veículos, trânsito, alagamento, ônibus e ciclovias. A cidade é medida no mesmo raio.</p>
    </div>
  );
}

function Chips({ label, tone, items, onOpen }: { label: string; tone: Status; items: Topic[]; onOpen: (id: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-full text-faint">{label}</span>
      {items.map((t) => (
        <button
          key={t.id}
          onClick={() => onOpen(t.id)}
          className={`flex items-center gap-1 rounded-full border border-line px-2 py-0.5 ${TONE[tone].text} hover:bg-raised`}
        >
          <t.icon size={12} aria-hidden /> {t.title}
        </button>
      ))}
    </div>
  );
}

/* ---------- detalhes ---------- */

function Row({ label, metres, median, name, note }: { label: string; metres: number; median: number; name: ReactNode; note?: ReactNode }) {
  return (
    <li className="border-b border-line py-2 text-sm last:border-0">
      <div className="flex justify-between gap-2">
        <b className="font-medium">{label}</b>
        <span className={`tabular-nums ${metres <= median ? "text-good" : "text-warn"}`}>{metres === 0 ? "aqui" : distance(metres)}</span>
      </div>
      <div className="text-muted">{name}</div>
      {note && <div className="text-xs text-faint">{note}</div>}
    </li>
  );
}

const Source = ({ children }: { children: ReactNode }) => <p className="mt-3 text-xs leading-relaxed text-faint">{children}</p>;
const Big = ({ children }: { children: ReactNode }) => <p className="text-sm leading-relaxed">{children}</p>;

function SecurityDetail({ data, point, area, hotspots, onHotspots }: { data: Data; point: LngLat; area: Area; hotspots: boolean; onHotspots: (v: boolean) => void }) {
  const s = safety(area, point, hotspots);
  return (
    <>
      <Big>
        {fmt(s.total)} boletins de celular a até {distance(area.radius)}: {fmt(s.roubo)} roubos e {fmt(s.furto)} furtos.
      </Big>
      <div className="my-4 h-2 rounded-full bg-gradient-to-r from-emerald-400 via-amber-300 to-rose-500">
        <div className="relative -top-1 h-4 w-1 rounded bg-ink" style={{ marginLeft: `${s.percentile}%` }} />
      </div>
      <p className="text-sm text-muted">
        Acima de cerca de {s.percentile}% das áreas comparadas. Mediana da cidade: {fmt(s.median)}.
      </p>
      <label className="mt-3 flex items-center gap-2 text-sm text-muted">
        <input type="checkbox" checked={hotspots} onChange={(e) => onHotspots(e.target.checked)} />
        Contar pontos de concentração
      </label>
      <Source>
        SSP-SP, {data.period[0]} a {data.period[1]}. Mais gente circulando tende a gerar mais boletins; o número não mede o
        risco por pessoa.
      </Source>
    </>
  );
}

function VehicleDetail({ data, point, area }: { data: Vehicles; point: LngLat; area: Area }) {
  const v = vehicles(area, point);
  return (
    <>
      <Big>
        {fmt(v.total)} veículos levados a até {distance(area.radius)}: {fmt(v.roubo)} roubados e {fmt(v.furto)} furtados.
        {v.total > 0 && ` ${Math.round((v.moto / v.total) * 100)}% eram motos.`}
      </Big>
      <div className="my-4 h-2 rounded-full bg-gradient-to-r from-emerald-400 via-amber-300 to-rose-500">
        <div className="relative -top-1 h-4 w-1 rounded bg-ink" style={{ marginLeft: `${v.percentile}%` }} />
      </div>
      <p className="text-sm text-muted">
        Acima de cerca de {v.percentile}% das áreas comparadas. Mediana da cidade: {fmt(v.median)}.
      </p>
      <Source>
        SSP-SP, {data.period[0]} a {data.period[1]}. Conta cada veículo uma vez por boletim; veículos recuperados depois
        continuam contando. Ruas com muito carro estacionado tendem a ter mais registros.
      </Source>
    </>
  );
}

function BikeDetail({ data, point, area }: { data: Bike; point: LngLat; area: Area }) {
  const b = nearestBike(data, point, area.radius);
  const km = (m: number) => (m / 1000).toFixed(1).replace(".", ",");
  return (
    <>
      <ul>
        <Row
          label={LANE_LABELS[b.lane.kind]}
          metres={b.lane.metres}
          median={data.median}
          name={b.lane.name || "Sem nome"}
          note={`Mediana da cidade: ${distance(data.median)}`}
        />
        {b.rack.name && (
          <Row
            label={b.rack.kind === "paraciclo" ? "Paraciclo" : "Bicicletário"}
            metres={b.rack.metres}
            median={Infinity}
            name={b.rack.name}
            note={b.rack.spots ? `${b.rack.spots} vagas` : undefined}
          />
        )}
      </ul>
      <p className="mt-2 text-sm">{km(b.inside)} km de via para bicicleta a até {distance(area.radius)}.</p>
      <Source>
        GeoSampa (CET): {fmt(data.km.ciclofaixa)} km de ciclofaixa, {fmt(data.km.ciclovia)} km de ciclovia e{" "}
        {fmt(data.km.ciclorrota)} km de ciclorrota na cidade. Bicicletários são os de estações e terminais.
      </Source>
    </>
  );
}

function ProfileDetail({ data, point, area }: { data: Census; point: LngLat; area: Area }) {
  const p = profile(area, data, point);
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const bands = [
    { label: "0 a 14 anos", here: p.kids, city: data.share.kids },
    { label: "15 a 29", here: p.young, city: data.share.young },
    { label: "30 a 59", here: p.adult, city: data.share.adult },
    { label: "60 ou mais", here: p.old, city: data.share.old },
  ];
  return (
    <>
      <Big>
        Cerca de {fmt(Math.round(p.people / 100) * 100)} moradores a até {distance(area.radius)}, no distrito {p.district}:{" "}
        {fmt(Math.round(p.density / 100) * 100)} hab/km², contra {fmt(Math.round(p.median / 100) * 100)} na mediana da cidade.
      </Big>
      <div className="mt-4 space-y-2">
        {bands.map((b) => (
          <div key={b.label} className="text-xs">
            <div className="mb-0.5 flex justify-between">
              <span className="text-muted">{b.label}</span>
              <span className="tabular-nums">
                {pct(b.here)} <span className="text-faint">· cidade {pct(b.city)}</span>
              </span>
            </div>
            <div className="relative h-1.5 rounded-full bg-raised">
              <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, b.here * 200)}%` }} />
              <div className="absolute -top-0.5 h-2.5 w-0.5 bg-ink" style={{ left: `${Math.min(100, b.city * 200)}%` }} title="Cidade" />
            </div>
          </div>
        ))}
      </div>
      <ul className="mt-3 text-sm">
        <li className="flex justify-between border-b border-line py-1.5">
          <span className="text-muted">Moradores por domicílio</span>
          <span className="tabular-nums">{p.perHome.toFixed(1).replace(".", ",")} <span className="text-faint">· cidade {String(data.share.perHome).replace(".", ",")}</span></span>
        </li>
        <li className="flex justify-between py-1.5">
          <span className="text-muted">Em favela ou comunidade urbana</span>
          <span className="tabular-nums">{pct(p.favela)} <span className="text-faint">· cidade {pct(data.share.favela)}</span></span>
        </li>
      </ul>
      <Source>
        IBGE, Censo {data.year}, por setor censitário (conta os setores cujo centro fica no raio). O Censo 2022 ainda não
        publicou renda por setor. Este tema descreve o entorno e não entra na nota.
      </Source>
    </>
  );
}

function AccidentDetail({ data, point, area }: { data: Accidents; point: LngLat; area: Area }) {
  const a = accidents(area, point);
  return (
    <>
      <Big>
        {fmt(a.count)} {a.count === 1 ? "acidente" : "acidentes"} com vítima a até {distance(area.radius)} em 12 meses
        {a.count > 0 && `: ${fmt(a.pedestrian)} ${a.pedestrian === 1 ? "atropelamento" : "atropelamentos"} e ${fmt(a.fatal)} com morte`}.
      </Big>
      <p className="mt-2 text-sm text-muted">Mediana da cidade no mesmo raio: {fmt(a.median)}.</p>
      <Source>
        Infosiga (Detran-SP), {data.period[0]} a {data.period[1]}. Avenidas movimentadas concentram registros;{" "}
        {data.missing}% dos acidentes não têm local e ficam de fora.
      </Source>
    </>
  );
}

function FloodDetail({ flood, point, area }: { flood: Flood; point: LngLat; area: Area }) {
  const { count, nearest, shareWithout } = floods(area, flood, point);
  return (
    <>
      <Big>
        {count} {count === 1 ? "ocorrência" : "ocorrências"} a até {distance(area.radius)}. A mais próxima está a {distance(nearest)}.
      </Big>
      <Source>
        Defesa Civil via GeoSampa, {flood.period[0]} a {flood.period[1]}. Em {shareWithout}% dos locais comparados não
        há registro no raio. Ausência de registro não garante que não alaga.
      </Source>
    </>
  );
}

function TransitDetail({ data, point, area }: { data: Transit; point: LngLat; area: Area }) {
  const t = transit(data, point);
  const stops = busStops(area, point);
  const rows = [
    { label: "Metrô", ...t.metro },
    { label: "Trem (CPTM)", ...t.trem },
    { label: "Terminal de ônibus", ...t.terminal },
  ];
  return (
    <>
      <ul>
        {rows.map((r) => (
          <Row
            key={r.label}
            label={r.label}
            metres={r.metres}
            median={r.median}
            name={
              <>
                {r.name}
                {r.lines && r.label !== "Terminal de ônibus" && ` · ${r.lines.includes(",") ? "linhas" : "linha"} ${r.lines}`}
              </>
            }
            note={`Mediana da cidade: ${distance(r.median)}`}
          />
        ))}
      </ul>
      {stops && (
        <p className="mt-2 text-sm">
          {stops.count} pontos de ônibus a até {distance(area.radius)} (mediana da cidade no mesmo raio: {stops.median}).
        </p>
      )}
      <Source>GeoSampa. Distância em linha reta, não a pé.</Source>
    </>
  );
}

function SchoolDetail({ data, point }: { data: Schools; point: LngLat }) {
  const km = `${data.countRadius / 1000} km`.replace(".", ",");
  return (
    <>
      <ul>
        {nearestSchools(data, point).map((s) => (
          <Row
            key={s.kind}
            label={s.label}
            metres={s.metres}
            median={s.median.nearest}
            name={`${s.name}${s.network && s.kind !== "particular" ? ` · ${s.network}` : ""}`}
            note={`${s.count} a até ${km} (mediana: ${s.median.count}). Mais próxima, na mediana: ${distance(s.median.nearest)}.`}
          />
        ))}
      </ul>
      <Source>GeoSampa. Distância em linha reta. A matrícula na rede pública segue o zoneamento, não a escola mais próxima.</Source>
    </>
  );
}

function CollegeDetail({ data, point }: { data: Colleges; point: LngLat }) {
  const km = `${data.countRadius / 1000} km`.replace(".", ",");
  return (
    <>
      <ul>
        {nearestColleges(data, point).map((c) => (
          <Row
            key={c.kind}
            label={c.label}
            metres={c.metres}
            median={c.median.nearest}
            name={`${c.name}${c.acronym && c.acronym.toLowerCase() !== c.name.toLowerCase() ? ` (${c.acronym})` : ""}`}
            note={`${fmt(c.students)} matrículas presenciais. ${c.count} a até ${km} (mediana: ${c.median.count}).`}
          />
        ))}
      </ul>
      <Source>
        Censo da Educação Superior {data.year} (INEP). O censo traz o endereço da sede de cada instituição, não de cada campus:
        quem tem vários campi aparece num ponto só.
      </Source>
    </>
  );
}

function LeisureDetail({ data, point }: { data: Leisure; point: LngLat }) {
  const l = nearestLeisure(data, point);
  const km = `${data.countRadius / 1000} km`.replace(".", ",");
  const m = data.median;
  return (
    <>
      <ul>
        <Row label="Parque municipal" metres={l.park.metres} median={m.parque} name={l.park.name} note={`Mediana da cidade: ${distance(m.parque)}`} />
        <Row
          label="Feira livre"
          metres={l.feira.metres}
          median={m.feira.nearest}
          name={`${l.feira.name} · ${l.feira.extra}`}
          note={`${l.feira.count} a até ${km}${l.feira.days.length ? ` (${l.feira.days.join(", ")})` : ""}. Mediana: ${m.feira.count}.`}
        />
        <Row
          label="Shopping"
          metres={l.shopping.metres}
          median={m.shopping.nearest}
          name={`${l.shopping.name}${l.shopping.extra ? ` · ${l.shopping.extra} lojas` : ""}`}
          note={`Mais próximo, na mediana: ${distance(m.shopping.nearest)}`}
        />
        <Row
          label="Cultura"
          metres={l.cultura.metres}
          median={m.cultura.nearest}
          name={`${l.cultura.name} · ${LEISURE_LABELS[l.cultura.kind].toLowerCase()}`}
          note={`${l.cultura.count} bibliotecas, museus, centros culturais, teatros e cinemas a até ${km} (mediana: ${m.cultura.count}).`}
        />
        <Row
          label="Esporte público"
          metres={l.esporte.metres}
          median={m.esporte.nearest}
          name={l.esporte.name}
          note={`${l.esporte.count} centros esportivos e clubes da comunidade a até ${km} (mediana: ${m.esporte.count}).`}
        />
      </ul>
      <Source>
        GeoSampa. Distância em linha reta; no parque, até a borda. Parques estaduais (Villa-Lobos, Juventude, Água Branca)
        ainda não entram.
      </Source>
    </>
  );
}

function HealthDetail({ health, point }: { health: Health; point: LngLat }) {
  return (
    <>
      <ul>
        {nearestHealth(health, point).map((h) => (
          <Row key={h.kind} label={h.label} metres={h.metres} median={h.median} name={h.name} note={`Mediana da cidade: ${distance(h.median)}`} />
        ))}
      </ul>
      <Source>CNES (Ministério da Saúde). Distância em linha reta. A unidade mais próxima pode não ser a de referência do endereço.</Source>
    </>
  );
}

function About({ data, onClose }: { data: Data | null; onClose: () => void }) {
  return (
    <div className={`${panel} absolute right-3 top-14 z-30 w-[min(380px,calc(100%-1.5rem))] p-4 text-sm`}>
      <h2 className="mb-2 text-base font-semibold">Como funciona</h2>
      <p className="mb-2 text-muted">
        Cada tema compara o endereço com a mediana dos locais da cidade. Clique num tema para ver o detalhe e a fonte.
      </p>
      <ul className="mb-3 list-disc space-y-0.5 pl-5 text-muted">
        <li>Celular: boletins de roubo e furto da SSP-SP{data && `, ${data.period[0]} a ${data.period[1]}`}.</li>
        <li>Trânsito: acidentes com vítima do Infosiga (Detran-SP), últimos 12 meses.</li>
        <li>Alagamento: ocorrências da Defesa Civil no GeoSampa.</li>
        <li>Transporte, escolas e lazer: camadas do GeoSampa (Prefeitura).</li>
        <li>Saúde: CNES (Ministério da Saúde), unidades que atendem pelo SUS.</li>
        <li>Faculdades: Censo da Educação Superior (INEP), endereço da sede.</li>
        <li>Limite do município: IBGE. Os dados cobrem só a cidade de São Paulo.</li>
      </ul>
      <p className="text-faint">Registros sem coordenada ficam de fora. Distâncias em linha reta.</p>
      <button onClick={onClose} className="mt-3 rounded-lg border border-line px-3 py-1 hover:bg-raised">Fechar</button>
    </div>
  );
}
