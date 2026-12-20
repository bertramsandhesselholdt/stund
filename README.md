# Stund

En planlægger på dansk med opgaver, vaner, mål, indkøb og kalender. Den regner selv ud, hvornår ting bør gøres: julegaver før den 24., vinterdæk før vinteren og lægen på den dag, du skriver. Den bruger også det, du skriver under Om mig, og den tilpasser sig, når du svarer, om et råd var godt eller dårligt.

Appen er én HTML-fil uden byggetrin og uden server. Alle data bliver i din egen browser.

## Læg den på nettet

Gå til Settings → Pages i dette repository. Vælg "Deploy from a branch", derefter `main` og `/ (root)`, og tryk Save. Efter et par minutter ligger appen på `https://bertramsandhesselholdt.github.io/stund/`.

## Få den på telefonen

På iPhone åbner du adressen i Safari og vælger Del → Føj til hjemmeskærm. På Android åbner du den i Chrome og vælger Føj til startskærm. Den virker også uden net.

## Sådan lærer den

| Dit svar | Hvad der sker |
| --- | --- |
| Godt råd | Rådet får højere prioritet og må komme oftere |
| Kommer for tit | Pausen mellem to af samme slags fordobles |
| Grænsen passer ikke | Grænsen flyttes halvvejs mod dit faktiske tal |
| Ikke relevant | Rådet slås fra |

Retter du en foreslået frist, flytter de næste forslag i samme kategori sig også. Alt kan ses, ændres og nulstilles under Om mig.

## Filer

`index.html` er hele appen, `sw.js` får den til at virke uden net, og `manifest.webmanifest` gør, at den kan installeres.
