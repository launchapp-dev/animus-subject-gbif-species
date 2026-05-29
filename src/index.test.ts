import { describe, expect, it } from "vitest";
import {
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
} from "./index";

const config = {
  apiUrl: "https://api.gbif.org/v1",
  query: "Panthera leo",
  limit: 10,
};

const species = {
  key: 104061133,
  nubKey: 5219404,
  taxonKey: 5219404,
  nameKey: 2435099,
  kingdom: "Metazoa",
  phylum: "Chordata",
  class: "Mammalia",
  order: "Carnivora",
  family: "Felidae",
  genus: "Panthera",
  species: "Panthera leo",
  scientificName: "Panthera leo",
  canonicalName: "Panthera leo",
  authorship: "Linnaeus, 1758",
  rank: "SPECIES",
  taxonomicStatus: "ACCEPTED",
  synonym: false,
  extinct: false,
  marine: false,
  freshwater: false,
  terrestrial: true,
  numDescendants: 3,
  datasetKey: "d7dddbf4-2cf0-4f39-9b2a-bb099caae36c",
  lastInterpreted: "2026-05-29T20:00:00.000+00:00",
  issues: ["BACKBONE_MATCH_FUZZY"],
};

describe("GBIF species helpers", () => {
  it("builds ids", () => {
    expect(speciesKey(species)).toBe("104061133");
    expect(speciesSubjectId(104061133)).toBe("gbif.species:104061133");
    expect(parseSpeciesSubjectId("gbif.species:104061133")).toBe("104061133");
    expect(() => parseSpeciesSubjectId("gbif.species:not-valid")).toThrow(/expected id/);
  });

  it("maps species to subjects", () => {
    const subject = subjectFromSpecies(config, species, "2026-05-29T20:00:00Z");
    expect(subject.id).toBe("gbif.species:104061133");
    expect(subject.kind).toBe("gbif.species");
    expect(subject.title).toBe("Panthera leo");
    expect(subject.status).toBe("done");
    expect(subject.native_status).toBe("accepted");
    expect(subject.priority).toBe(2);
    expect(subject.url).toBe("https://www.gbif.org/species/104061133");
    expect(subject.custom?.lineage).toEqual(expect.objectContaining({ family: "Felidae" }));
  });

  it("extracts species fields", () => {
    expect(titleFromSpecies(species)).toBe("Panthera leo");
    expect(descriptionFromSpecies(species)).toBe("SPECIES | ACCEPTED | Metazoa > Chordata > Mammalia > Carnivora > Felidae > Panthera | Linnaeus, 1758");
    expect(nativeStatus(species)).toBe("accepted");
    expect(statusFromSpecies({})).toBe("ready");
    expect(priorityFromSpecies({ ...species, rank: "GENUS" })).toBe(3);
    expect(priorityFromSpecies({ ...species, taxonomicStatus: "SYNONYM" })).toBe(4);
  });

  it("labels and filters species", () => {
    expect(labelsFromSpecies(species)).toEqual(["gbif", "taxon", "species", "accepted", "rank:species", "kingdom:metazoa", "class:mammalia", "order:carnivora", "family:felidae", "genus:panthera", "terrestrial"]);
    expect(matchesConfiguredFilters({ ...config, localQuery: "felidae" }, species)).toBe(true);
    expect(matchesConfiguredFilters({ ...config, localQuery: "does-not-match" }, species)).toBe(false);
    expect(matchesFilters(config, species, { labels_all: ["gbif", "family:felidae"] })).toBe(true);
  });

  it("normalizes search responses", () => {
    expect(speciesFromSearchResponse({ results: [species, { ...species, key: undefined }] }, 5)).toEqual([species]);
    expect(speciesFromSearchResponse({ results: [species, { ...species, key: 1 }] }, 1)).toEqual([species]);
  });
});
