# Medvind

En planlægger på dansk med opgaver, vaner, mål, indkøb og kalender. Den giver råd ud fra dine opgaver og tal fra din telefon, og den tilpasser sig, når du svarer, om rådet var godt eller dårligt.

Appen er én HTML-fil uden byggetrin og uden server. Alle data bliver i din egen browser.

## Læg den på nettet

Gå til Settings → Pages i dette repository. Vælg "Deploy from a branch", derefter `main` og `/ (root)`, og tryk Save. Efter et par minutter ligger appen på `https://bertramsandhesselholdt.github.io/medvind/`.

## Få den på telefonen

På iPhone åbner du adressen i Safari og vælger Del → Føj til hjemmeskærm. På Android åbner du den i Chrome og vælger Føj til startskærm. Den virker også uden net.

## Tal fra telefonen

En webapp kan ikke selv læse skridt, søvn eller skærmtid. Tallene kommer ind ved at taste dem, indsætte tekst, dele tekst til appen (Android) eller åbne appen med tal i adressen:

```
steg=8200 søvn=7,5 skærm=190 møder=3 træning=30
https://bertramsandhesselholdt.github.io/medvind/#tlf&steg=8200&skærm=190
```

Vejledning til Genveje på iPhone ligger i appen under Telefon. På iPhone har hjemmeskærmens app og Safari hver sit lager, så brug udklipsholderen der og ikke adressen.

## Sådan lærer den

| Dit svar | Hvad der sker |
| --- | --- |
| Godt råd | Rådet får højere prioritet og må komme oftere |
| Kommer for tit | Pausen mellem to af samme slags fordobles |
| Grænsen passer ikke | Grænsen flyttes halvvejs mod dit faktiske tal |
| Ikke relevant | Rådet slås fra |

Retter du en foreslået frist, flytter de næste forslag i samme kategori sig også. Alt kan ses, ændres og nulstilles under Telefon.

## Filer

`index.html` er hele appen, `sw.js` får den til at virke uden net, og `manifest.webmanifest` gør, at den kan installeres.
