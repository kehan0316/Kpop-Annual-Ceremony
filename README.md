# Kpop-Annual-Ceremony

A personal K-pop awards ceremony in the browser. Fill in your picks for a year, then present them on a full-screen stage, counting down from last place to first.

## Awards

| List | Size | Grand prize (first place) |
| --- | --- | --- |
| Top songs | up to 10 | Best Song |
| Top artists | up to 10 | Best Artist |
| Albums of the year | unlimited | Best Album |

Blank slots are skipped and the remaining entries close ranks. A list with no entries is left out of the show, along with its grand prize.

## Where the data lives

There is no server. Lists and pictures are stored in the IndexedDB of the browser you use, so they are not visible to other people, on other devices, or on another address (`localhost` and the published site are separate). Use **Export backup** and **Import backup** on the home page to move or safeguard them.

## Development

```bash
npm install
npm run dev      # start a local server
npm test         # run unit tests
npm run build    # type-check and build into dist/
```

The UI only talks to the `CeremonyStore` interface in `src/lib/store.ts`, so a cloud backend with accounts can be added later without rewriting the pages.

## Show controls

| Key | Action |
| --- | --- |
| Space, Enter, → or click | Next |
| ← | Previous |
| F | Toggle full screen |
| Esc | Leave the show |
