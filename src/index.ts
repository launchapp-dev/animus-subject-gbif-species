import { definePlugin, PluginKind, type Subject, type SubjectBackend, type SubjectListParams, type SubjectStatus } from "@launchapp-dev/animus-plugin-sdk";

const NAME = "animus-subject-gbif-species";
const VERSION = "0.1.0";
const SUBJECT_KIND = "gbif.species";
const DEFAULT_API_URL = "https://api.gbif.org/v1";
const DEFAULT_QUERY = "Panthera leo";

interface Config {
  apiUrl: string;
  query: string;
  localQuery?: string;
  limit: number;
  rank?: string;
  status?: string;
}

interface GbifSearchResponse {
  count?: number;
  limit?: number;
  offset?: number;
  results?: GbifSpecies[];
}

interface GbifSpecies {
  key?: number;
  nubKey?: number;
  nameKey?: number;
  taxonKey?: number;
  sourceTaxonKey?: number;
  kingdom?: string;
  kingdomKey?: number;
  phylum?: string;
  phylumKey?: number;
  class?: string;
  classKey?: number;
  order?: string;
  orderKey?: number;
  family?: string;
  familyKey?: number;
  genus?: string;
  genusKey?: number;
  species?: string;
  speciesKey?: number;
  parent?: string;
  parentKey?: number;
  scientificName?: string;
  canonicalName?: string;
  authorship?: string;
  nameType?: string;
  rank?: string;
  origin?: string;
  taxonomicStatus?: string;
  nomenclaturalStatus?: string[];
  synonym?: boolean;
  extinct?: boolean;
  marine?: boolean;
  freshwater?: boolean;
  terrestrial?: boolean;
  numDescendants?: number;
  publishedIn?: string;
  accordingTo?: string;
  datasetKey?: string;
  constituentKey?: string;
  lastCrawled?: string;
  lastInterpreted?: string;
  issues?: string[];
}

function optionalEnv(name: string): string | undefined {
  const raw = process.env[name]?.trim();
  return raw === "" ? undefined : raw;
}

function normalizeBaseUrl(raw: string | undefined, fallback: string): string {
  return (raw ?? fallback).replace(/\/+$/, "");
}

function readPositiveInt(raw: string | undefined, fallback: number, max: number): number {
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < 1) return fallback;
  return Math.min(value, max);
}

function readConfig(): Config {
  return {
    apiUrl: normalizeBaseUrl(optionalEnv("GBIF_API_URL"), DEFAULT_API_URL),
    query: optionalEnv("GBIF_QUERY") ?? DEFAULT_QUERY,
    localQuery: optionalEnv("GBIF_LOCAL_QUERY"),
    limit: readPositiveInt(optionalEnv("GBIF_LIMIT"), 10, 100),
    rank: optionalEnv("GBIF_RANK"),
    status: optionalEnv("GBIF_STATUS"),
  };
}

function encodePart(value: string): string {
  return encodeURIComponent(value);
}

function decodePart(value: string): string {
  return decodeURIComponent(value);
}

function normalizeLabelValue(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "unknown";
}

function speciesKey(record: GbifSpecies): string {
  return record.key === undefined ? "" : String(record.key);
}

function speciesSubjectId(key: string | number): string {
  return `${SUBJECT_KIND}:${encodePart(String(key))}`;
}

function parseSpeciesSubjectId(id: string): string {
  const raw = id.startsWith(`${SUBJECT_KIND}:`) ? id.slice(`${SUBJECT_KIND}:`.length) : id;
  const value = decodePart(raw).trim();
  if (!/^\d+$/.test(value)) throw new Error(`expected id '${SUBJECT_KIND}:<usage-key>', got '${id}'`);
  return value;
}

function titleFromSpecies(record: GbifSpecies): string {
  return record.canonicalName || record.scientificName || speciesKey(record);
}

function nativeStatus(record: GbifSpecies): string {
  return normalizeLabelValue(record.taxonomicStatus || "unknown");
}

function statusFromSpecies(record: GbifSpecies): SubjectStatus {
  return record.key && titleFromSpecies(record) ? "done" : "ready";
}

function priorityFromSpecies(record: GbifSpecies): number {
  const rank = normalizeLabelValue(record.rank || "");
  const status = nativeStatus(record);
  if (status === "accepted" && rank === "species") return 2;
  if (status === "accepted") return 3;
  return 4;
}

function labelsFromSpecies(record: GbifSpecies): string[] {
  const labels = new Set<string>(["gbif", "taxon", "species", nativeStatus(record)]);
  if (record.rank) labels.add(`rank:${normalizeLabelValue(record.rank)}`);
  if (record.kingdom) labels.add(`kingdom:${normalizeLabelValue(record.kingdom)}`);
  if (record.class) labels.add(`class:${normalizeLabelValue(record.class)}`);
  if (record.order) labels.add(`order:${normalizeLabelValue(record.order)}`);
  if (record.family) labels.add(`family:${normalizeLabelValue(record.family)}`);
  if (record.genus) labels.add(`genus:${normalizeLabelValue(record.genus)}`);
  if (record.synonym) labels.add("synonym");
  if (record.extinct) labels.add("extinct");
  if (record.marine) labels.add("marine");
  if (record.freshwater) labels.add("freshwater");
  if (record.terrestrial) labels.add("terrestrial");
  return [...labels];
}

function descriptionFromSpecies(record: GbifSpecies): string {
  const lineage = [record.kingdom, record.phylum, record.class, record.order, record.family, record.genus].filter(Boolean).join(" > ");
  return [record.rank, record.taxonomicStatus, lineage, record.authorship].filter(Boolean).join(" | ");
}

function subjectFromSpecies(_config: Config, record: GbifSpecies, fetchedAt = new Date().toISOString()): Subject {
  return {
    id: speciesSubjectId(speciesKey(record)),
    kind: SUBJECT_KIND,
    title: titleFromSpecies(record),
    description: descriptionFromSpecies(record),
    status: statusFromSpecies(record),
    created_at: fetchedAt,
    updated_at: record.lastInterpreted || record.lastCrawled || fetchedAt,
    labels: labelsFromSpecies(record),
    assignee: record.datasetKey || record.constituentKey,
    url: record.key === undefined ? undefined : `https://www.gbif.org/species/${record.key}`,
    native_status: nativeStatus(record),
    priority: priorityFromSpecies(record),
    custom: {
      key: record.key,
      nub_key: record.nubKey,
      taxon_key: record.taxonKey,
      name_key: record.nameKey,
      scientific_name: record.scientificName,
      canonical_name: record.canonicalName,
      authorship: record.authorship,
      rank: record.rank,
      taxonomic_status: record.taxonomicStatus,
      name_type: record.nameType,
      lineage: {
        kingdom: record.kingdom,
        phylum: record.phylum,
        class: record.class,
        order: record.order,
        family: record.family,
        genus: record.genus,
        species: record.species,
      },
      synonym: record.synonym,
      extinct: record.extinct,
      habitat: {
        marine: record.marine,
        freshwater: record.freshwater,
        terrestrial: record.terrestrial,
      },
      num_descendants: record.numDescendants,
      issues: record.issues,
      raw: record,
    },
  };
}

function speciesFromSearchResponse(response: GbifSearchResponse, limit: number): GbifSpecies[] {
  return (response.results ?? []).filter((record) => record.key !== undefined).slice(0, limit);
}

function matchesConfiguredFilters(config: Config, record: GbifSpecies): boolean {
  if (!config.localQuery) return true;
  const needle = config.localQuery.toLowerCase();
  const haystack = [
    speciesKey(record),
    titleFromSpecies(record),
    record.scientificName,
    record.authorship,
    record.rank,
    record.taxonomicStatus,
    record.kingdom,
    record.phylum,
    record.class,
    record.order,
    record.family,
    record.genus,
    record.species,
    record.issues?.join(" "),
  ].join(" ").toLowerCase();
  return haystack.includes(needle);
}

function matchesFilters(config: Config, record: GbifSpecies, params: SubjectListParams): boolean {
  if (!speciesKey(record) || !matchesConfiguredFilters(config, record)) return false;
  const subject = subjectFromSpecies(config, record);
  if (params.status && params.status.length > 0 && !params.status.includes(subject.status)) return false;
  if (params.assignee && params.assignee.length > 0 && (!subject.assignee || !params.assignee.includes(subject.assignee))) return false;
  const labels = new Set(subject.labels ?? []);
  if (params.labels_all && !params.labels_all.every((label) => labels.has(label))) return false;
  if (params.labels_any && params.labels_any.length > 0 && !params.labels_any.some((label) => labels.has(label))) return false;
  if (params.updated_since && new Date(subject.updated_at) < new Date(params.updated_since)) return false;
  return true;
}

class GbifSpeciesClient {
  constructor(private readonly config: Config) {}

  async requestJson<T>(path: string, configure?: (url: URL) => void): Promise<T> {
    const url = new URL(`${this.config.apiUrl}${path}`);
    configure?.(url);
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": `${NAME}/${VERSION} (https://github.com/launchapp-dev/${NAME}; mailto:opensource@launchapp.dev)`,
      },
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`GBIF API ${response.status} ${response.statusText}: ${text.slice(0, 500)}`);
    return JSON.parse(text) as T;
  }

  async search(): Promise<GbifSpecies[]> {
    const response = await this.requestJson<GbifSearchResponse>("/species/search", (url) => {
      url.searchParams.set("q", this.config.query);
      url.searchParams.set("limit", String(this.config.limit));
      if (this.config.rank) url.searchParams.set("rank", this.config.rank);
      if (this.config.status) url.searchParams.set("status", this.config.status);
    });
    return speciesFromSearchResponse(response, this.config.limit);
  }

  async get(key: string | number): Promise<GbifSpecies> {
    return this.requestJson<GbifSpecies>(`/species/${encodePart(String(key))}`);
  }
}

function buildBackend(): SubjectBackend {
  let cached: { client: GbifSpeciesClient; config: Config } | null = null;
  const runtime = (): { client: GbifSpeciesClient; config: Config } => {
    if (!cached) {
      const config = readConfig();
      cached = { client: new GbifSpeciesClient(config), config };
    }
    return cached;
  };
  return {
    async list(params) {
      const { client, config } = runtime();
      const records = await client.search();
      return {
        subjects: records.filter((record) => matchesFilters(config, record, params)).map((record) => subjectFromSpecies(config, record)),
        next_cursor: null,
        fetched_at: new Date().toISOString(),
      };
    },
    async get(params) {
      const { client, config } = runtime();
      return subjectFromSpecies(config, await client.get(parseSpeciesSubjectId(params.id)));
    },
    schema() {
      return {
        kinds: [SUBJECT_KIND],
        status_values: ["ready", "in-progress", "blocked", "done", "cancelled"],
        supports_watch: false,
        supports_create: false,
        supports_pagination: false,
        native_status_values: ["accepted", "synonym", "doubtful", "heterotypic-synonym", "homotypic-synonym"],
        status_dispatch_hints: [{ native_status: "accepted", status: "done" }],
        custom_fields: ["key", "nub_key", "taxon_key", "name_key", "scientific_name", "canonical_name", "authorship", "rank", "taxonomic_status", "name_type", "lineage", "synonym", "extinct", "habitat", "num_descendants", "issues", "raw"],
      };
    },
    async health() {
      try {
        const { client } = runtime();
        await client.search();
        return { status: "healthy", uptime_ms: null, memory_usage_bytes: null, last_error: null };
      } catch (err) {
        return { status: "unhealthy", uptime_ms: null, memory_usage_bytes: null, last_error: String(err) };
      }
    },
  };
}

export {
  GbifSpeciesClient,
  descriptionFromSpecies,
  labelsFromSpecies,
  matchesConfiguredFilters,
  matchesFilters,
  nativeStatus,
  parseSpeciesSubjectId,
  priorityFromSpecies,
  speciesFromSearchResponse,
  speciesKey,
  speciesSubjectId,
  statusFromSpecies,
  subjectFromSpecies,
  titleFromSpecies,
};

const plugin = definePlugin({
  kind: PluginKind.SubjectBackend,
  name: NAME,
  version: VERSION,
  description: "GBIF species taxonomy subject backend plugin for Animus",
  subject_kinds: [SUBJECT_KIND],
  env_required: [
    { name: "GBIF_QUERY", description: `Optional GBIF species search query. Defaults to ${DEFAULT_QUERY}.`, required: false },
    { name: "GBIF_API_URL", description: `Optional GBIF API base URL. Defaults to ${DEFAULT_API_URL}.`, required: false },
    { name: "GBIF_LOCAL_QUERY", description: "Optional local text query applied to species after fetch.", required: false },
    { name: "GBIF_LIMIT", description: "Optional maximum species count from 1 to 100. Defaults to 10.", required: false },
    { name: "GBIF_RANK", description: "Optional GBIF taxonomic rank filter, such as SPECIES or GENUS.", required: false },
    { name: "GBIF_STATUS", description: "Optional GBIF taxonomic status filter, such as ACCEPTED or SYNONYM.", required: false },
  ],
  impl: buildBackend(),
});

function isDirectRun(): boolean {
  const entry = process.argv[1] ?? "";
  return entry.endsWith("index.cjs") || entry.endsWith("index.js") || entry.endsWith(NAME);
}

if (isDirectRun()) {
  plugin.run().catch((err) => {
    process.stderr.write(`[${NAME}] fatal: ${String(err)}\n`);
    process.exit(1);
  });
}
