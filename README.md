# Jarvis

En personlig assistent på dansk, hvor mål, opgaver, gøremål og kalender hænger sammen. Mørkt, blåt og holografisk udseende. Appen kører helt i browseren uden server og uden byggetrin, og den virker offline, når den er lagt på hjemmeskærmen.

## Hvad den kan

- **Mål** er selvstændige med navn, beskrivelse, deadline og farve. Hvert mål viser fremdrift ud fra de opgaver og gøremål, der er koblet til det, og om du er foran eller bagud i forhold til deadline.
- **Engangsopgaver** forsvinder, når de er klaret. **Gøremål** kommer igen med et frit interval (hver 3. dag, hver 2. uge, hver måned). De kan regnes fra sidst, du gjorde dem, eller følge en fast rytme.
- **I dag** samler det, der skal gøres nu, med det, der venter fra før, øverst. Ved siden af står målene, de næste 7 dage og ting uden dato.
- **Kalender** med dag- og ugevisning og tidsrum. Tryk på et tomt tidsrum for at lægge noget ind, og træk en opgave for at flytte den (på telefonen holder du fingeren på den først).
- **Ønsker** er en enkel liste over ting, du gerne vil købe, med pris og link. Den ligger under Mål. Skriv "Jeg ønsker mig nye løbesko 900 kr" i plus-knappen, eller skriv direkte på listen. Et ønske kan kobles til et mål med `#` og blive til en købe-opgave.
- **Graf**, hvor mål er store glødende knuder og opgaver er prikker forbundet til dem. Den kan trækkes, zoomes og knibes.
- Appen lærer det reelle interval for gøremål og foreslår det, når du gør tingene oftere eller sjældnere end planlagt. Den viser også, hvornår på ugen du plejer at gøre dem.

## Skriv naturligt

| Du skriver | Det bliver |
| --- | --- |
| `Støvsug hver 2. uge #lejlighed` | Gøremål hver anden uge, koblet til målet "Holde lejligheden ren" |
| `Tandlæge fredag kl 10` | Engangsopgave fredag kl. 10:00 |
| `Løb 30 min hver mandag` | Gøremål hver mandag, 30 minutter |
| `Køb julegaver 20/12` | Engangsopgave den 20. december |

Flere linjer på én gang bliver til flere opgaver.

## Links og genveje

| Adresse | Handling |
| --- | --- |
| `?ny=Køb mælk i morgen` | Tilføjer en opgave |
| `?ny=Løb hver mandag&maal=Komme i form` | Tilføjer og kobler til et mål (oprettes, hvis det ikke findes) |
| `?onske=Nye løbesko 900 kr` | Lægger noget på ønskelisten |
| `?vis=kalender` | Åbner en visning (`idag`, `kalender`, `maal`, `onsker`, `graf`) |

## Filer

`index.html` er skallen, `style.css` udseendet, `js/core.js` datamodel og tolkning af tekst, `js/app.js` visningerne og `js/graph.js` grafen. `sw.js` får den til at virke uden net. Data ligger i `localStorage` under `jarvis-data`. Ligger der data fra den gamle app Stund, hentes de automatisk første gang.

## Læg den på nettet

Settings → Pages → Deploy from a branch → `main` og `/ (root)`. Adressen bliver `https://bertramsandhesselholdt.github.io/medvind/`.
