# animus-subject-gbif-species

GBIF species taxonomy subject backend plugin for Animus.

This plugin uses the public GBIF Species API to expose taxonomic name usages as Animus subjects.

## Usage

```sh
animus plugin install launchapp-dev/animus-subject-gbif-species
```

Optional environment:

- `GBIF_QUERY`: species search query, default `Panthera leo`
- `GBIF_API_URL`: API base URL, default `https://api.gbif.org/v1`
- `GBIF_LOCAL_QUERY`: local post-fetch text filter
- `GBIF_LIMIT`: max species from 1 to 100, default `10`
- `GBIF_RANK`: optional rank filter, such as `SPECIES` or `GENUS`
- `GBIF_STATUS`: optional taxonomic status filter, such as `ACCEPTED` or `SYNONYM`

## Development

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run manifest
```
