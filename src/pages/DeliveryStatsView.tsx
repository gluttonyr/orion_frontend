import { useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CircleDollarSign, Inbox, PackageCheck, Percent } from "lucide-react";
import { formatCfa } from "../OrionContext";
import { OrionLoader } from "../components/OrionLoader";
import { CourierPhoto, Heading, duration, useLive } from "../components/DeliveryUi";
import { getDeliveryStats, type DeliveryPeriod, type DeliveryStats } from "../lib/delivery-service";

const PERIODS: Array<{ id: DeliveryPeriod; label: string; before: string }> = [
  { id: "semaine", label: "7 jours", before: "les 7 jours d’avant" },
  { id: "mois", label: "30 jours", before: "les 30 jours d’avant" },
  { id: "annee", label: "12 mois", before: "les 12 mois d’avant" },
];
const dayOf = (key: string, options: Intl.DateTimeFormatOptions) => {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day || 1).toLocaleDateString("fr-FR", options);
};
const shortLabel = (key: string, period: DeliveryPeriod) => dayOf(key, period === "annee" ? { month: "short" } : period === "semaine" ? { weekday: "short", day: "numeric" } : { day: "numeric", month: "short" });
const longLabel = (key: string, period: DeliveryPeriod) => dayOf(key, period === "annee" ? { month: "long", year: "numeric" } : { weekday: "long", day: "numeric", month: "long" });
const percent = (value: number | null) => value === null ? "—" : `${value} %`;
const signed = (value: number, format: (value: number) => string) => value === 0 ? "Comme" : `${value > 0 ? "+" : "−"}${format(Math.abs(value))} par rapport à`;
const axis = { tickLine: false, axisLine: false, fontSize: 11, stroke: "var(--dl-axis)" } as const;

function Panel({ title, hint, legend, children }: { title: string; hint: string; legend?: ReactNode; children: ReactNode }) {
  return <section className="panel dl-panel"><div className="panel-heading"><div><h2>{title}</h2><p className="dl-panel-hint">{hint}</p></div>{legend}</div>{children}</section>;
}

export function DeliveryStatsView() {
  const [period, setPeriod] = useState<DeliveryPeriod>("semaine");
  const { data, error } = useLive<DeliveryStats>((token) => getDeliveryStats(token, period), [period], 0);
  const before = PERIODS.find((item) => item.id === period)!.before;
  const unit = period === "annee" ? "mois" : "jour";
  const rows = data?.serie.map((row) => ({ ...row, label: shortLabel(row.periode, data.periode), long: longLabel(row.periode, data.periode) })) ?? [];
  const totals = data?.totaux;
  const longTitle = (_: unknown, payload: ReadonlyArray<{ payload?: { long?: string } }>) => payload[0]?.payload?.long ?? "";

  return <div className="management-view dl-view">
    <Heading eyebrow="Statistiques" title="Bilan des livraisons" description="Livraisons, revenus et résultats de chaque livreur." action={<div className="dl-tabs dl-tabs-compact" role="tablist">{PERIODS.map((item) => <button type="button" role="tab" aria-selected={period === item.id} key={item.id} className={period === item.id ? "is-active" : ""} onClick={() => setPeriod(item.id)}>{item.label}</button>)}</div>} />
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    {!data && !error ? <OrionLoader label="Calcul des statistiques…" /> : null}
    {data && totals ? <>
      <div className="dl-kpis">
        <div className="dl-kpi is-primary"><span><CircleDollarSign size={17} /> Revenus</span><strong>{formatCfa(totals.frais)}</strong><small>{signed(totals.frais - data.precedent.frais, formatCfa)} {before}</small></div>
        <div className="dl-kpi"><span><PackageCheck size={17} /> Livraisons terminées</span><strong>{totals.livrees}</strong><small>{signed(totals.livrees - data.precedent.livrees, String)} {before}</small></div>
        <div className="dl-kpi"><span><Percent size={17} /> Taux de livraison</span><strong>{percent(totals.taux)}</strong><small>{data.precedent.taux === null ? "Des commandes prises en charge" : `${data.precedent.taux} % ${before}`}</small></div>
        <div className="dl-kpi"><span><Inbox size={17} /> Prises en charge</span><strong>{totals.recues}</strong><small>{totals.enCours} encore en cours, {totals.annulees} annulée{totals.annulees > 1 ? "s" : ""}</small></div>
      </div>
      <dl className="dl-facts">
        <div><dt>Attente avant récupération du colis</dt><dd>{duration(totals.attenteMoyenneMinutes)}</dd></div>
        <div><dt>Du colis récupéré à la remise</dt><dd>{duration(totals.trajetMoyenMinutes)}</dd></div>
        <div><dt>Durée totale moyenne</dt><dd>{duration(totals.dureeMoyenneMinutes)}</dd></div>
        <div><dt>Gain moyen par livraison</dt><dd>{totals.fraisMoyen === null ? "—" : formatCfa(totals.fraisMoyen)}</dd></div>
        <div><dt>Distance livrée</dt><dd>{totals.distanceKm.toLocaleString("fr-FR")} km</dd></div>
      </dl>
      <Panel title={`Revenus par ${unit}`} hint="Frais de livraison gagnés, comptés quand le client reçoit son colis.">
        <div className="dl-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={rows} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}><CartesianGrid stroke="var(--dl-grid)" vertical={false} /><XAxis dataKey="label" {...axis} interval="preserveStartEnd" /><YAxis allowDecimals={false} width={52} tickFormatter={(value: number) => value.toLocaleString("fr-FR")} {...axis} /><Tooltip cursor={{ fill: "var(--dl-hover)" }} labelFormatter={longTitle} formatter={(value) => [formatCfa(Number(value)), "Revenus"]} /><Bar dataKey="frais" fill="var(--dl-serie-1)" radius={[4, 4, 0, 0]} maxBarSize={24} /></BarChart></ResponsiveContainer></div>
      </Panel>
      <div className="dl-stats-pair">
        <Panel title={`Livraisons par ${unit}`} hint="Commandes prises en charge et commandes remises au client." legend={<span className="dl-legend"><i /> Prises en charge <i className="is-done" /> Livrées</span>}>
          <div className="dl-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={rows} barGap={2} margin={{ top: 12, right: 8, left: -22, bottom: 0 }}><CartesianGrid stroke="var(--dl-grid)" vertical={false} /><XAxis dataKey="label" {...axis} interval="preserveStartEnd" /><YAxis allowDecimals={false} {...axis} /><Tooltip cursor={{ fill: "var(--dl-hover)" }} labelFormatter={longTitle} formatter={(value, name) => [value, name === "livrees" ? "Livrées" : "Prises en charge"]} /><Bar dataKey="recues" fill="var(--dl-serie-2)" radius={[4, 4, 0, 0]} maxBarSize={18} /><Bar dataKey="livrees" fill="var(--dl-serie-1)" radius={[4, 4, 0, 0]} maxBarSize={18} /></BarChart></ResponsiveContainer></div>
        </Panel>
        <Panel title={`Taux de livraison par ${unit}`} hint={`Sur les commandes prises en charge ce ${unit}-là, combien sont arrivées.`}>
          <div className="dl-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={rows} margin={{ top: 12, right: 12, left: -10, bottom: 0 }}><CartesianGrid stroke="var(--dl-grid)" vertical={false} /><XAxis dataKey="label" {...axis} interval="preserveStartEnd" /><YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(value: number) => `${value} %`} {...axis} /><Tooltip labelFormatter={longTitle} formatter={(value, _name, item) => [`${value} % (${item.payload.abouties} sur ${item.payload.recues})`, "Livrées"]} /><Line dataKey="taux" stroke="var(--dl-serie-1)" strokeWidth={2} dot={{ r: 4, fill: "var(--dl-serie-1)", strokeWidth: 0 }} activeDot={{ r: 6 }} isAnimationActive={false} /></LineChart></ResponsiveContainer></div>
        </Panel>
      </div>
      <Panel title="Résultats par livreur" hint="Sur la même période.">
        {data.livreurs.length ? <div className="dl-table-wrap"><table className="dl-table"><thead><tr><th scope="col">Livreur</th><th scope="col">Confiées</th><th scope="col">En cours</th><th scope="col">Livrées</th><th scope="col">Taux</th><th scope="col">Durée moyenne</th><th scope="col">Revenus</th></tr></thead>
          <tbody>{data.livreurs.map((row) => <tr key={row.id}><th scope="row"><span className="dl-table-courier"><CourierPhoto name={row.nom} image={row.image} />{row.nom}</span></th><td>{row.recues}</td><td>{row.enCours}</td><td>{row.livrees}</td><td>{percent(row.taux)}</td><td>{duration(row.dureeMoyenneMinutes)}</td><td>{formatCfa(row.frais)}</td></tr>)}</tbody></table></div>
          : <p className="dl-empty">Aucune livraison confiée à un livreur sur cette période.</p>}
      </Panel>
      <Panel title={`Détail par ${unit}`} hint="Le plus récent en premier.">
        <div className="dl-table-wrap is-tall"><table className="dl-table"><thead><tr><th scope="col">{period === "annee" ? "Mois" : "Jour"}</th><th scope="col">Prises en charge</th><th scope="col">Livrées</th><th scope="col">Taux</th><th scope="col">Revenus</th></tr></thead>
          <tbody>{[...rows].reverse().map((row) => <tr key={row.periode}><th scope="row">{row.long}</th><td>{row.recues}</td><td>{row.livrees}</td><td>{percent(row.taux)}</td><td>{formatCfa(row.frais)}</td></tr>)}</tbody></table></div>
      </Panel>
    </> : null}
  </div>;
}
