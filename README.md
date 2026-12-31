# Jarvis

En personlig assistent på dansk, hvor mål, opgaver, gøremål og kalender hænger sammen. Store farveflader, hvor hvert mål har sin farve, i lyst og mørkt tema og tre farvekombinationer. Appen kører i browseren uden byggetrin, og uden login bruger den ingen server, og den virker offline, når den er lagt på hjemmeskærmen.

## Hvad den kan

- **Mål** er selvstændige med navn, beskrivelse, deadline og farve. Hvert mål viser fremdrift ud fra de opgaver og gøremål, der er koblet til det. Et gøremål tæller med det, der faktisk er gjort de seneste 4 uger, ud af det, der var planlagt. Et nyt gøremål begynder på 0 %.
- **Pladen:** mål-fanen er en plade med tre felter på stribe på telefonen, lidt som en bingoplade. Et tryk på et mål viser dets undermål øverst og derefter opgaverne. Nogle felter er bare noget, man vil i år, fx "Tage i biografen alene", og de krydses af direkte på pladen. Det, man skriver på pladen, bliver sådan et felt, medmindre det ligner et større mål som "Tabe 5 kg". Alle andre steder er det nok at skrive "i år" eller "i 2027" med. Fra den 25. december betyder "i år" det nye år. Slags kan ændres under Redigér mål. På forsiden vises felterne samlet, og Jarvis minder ikke om et næste skridt for dem.
- **Livsstil:** mål, man bliver ved med og aldrig er færdig med, fx "Lære at kede mig", står for sig selv under pladen, har ingen procent og kan ikke krydses af. I stedet er der en prik for hver af de seneste 7 dage, hvor der blev gjort noget for dem. Jarvis kender dem på navnet, og med API-nøglen finder Claude resten, også når de skrives på pladen. Et tal eller en deadline betyder, at målet kan nås. Det kan ændres under Redigér mål → Slags.
- **Skakmål** følger din rapid-rating på Chess.com. Hedder målet fx "Blive 1600 i skak", hentes ratingen af sig selv, når appen er åben: 1400 er 0 %, og 1600 er 100 %. Målet viser, hvad der er sket i dag, på 7 og på 30 dage, og dage uden appen udfyldes fra dine partier. Tallene for 0 og 100 % kan rettes på målet. Brugernavnet står i `js/config.js`.
- **Engangsopgaver** forsvinder, når de er klaret. **Gøremål** kommer igen med et frit interval (hver 3. dag, hver 2. uge, hver måned). De kan regnes fra sidst, du gjorde dem, eller følge en fast rytme. **Vaner** som "5 ud af 7 dage" eller "3 gange om ugen" har frie dage: Fra 5 dage om ugen står vanen på I dag hver dag med sit eget kryds, og når ugens mål er nået, står den under “Kan også gøres i dag”. Færre gange fordeler Jarvis over ugen. Rækken viser ugens syv dage, en glemt dag kan krydses af inde på vanen, og de bliver aldrig bagud.
- **Jarvis afgør, hvad det er:** skriv bare "mælk", "tabe 5 kg inden sommer" eller "ring til tandlægen", så bliver det til et køb, et mål eller en opgave, uden at man vælger. Regler på enheden svarer med det samme. Med API-nøglen ser Claude Haiku på det bagefter, retter gættet, hvis det var forkert, og kobler det til et mål, det tydeligt hører til. Retter den gættet, vises det med fortryd. Er noget blevet til det forkerte, laves det om på tingen selv.
- **Betydning:** Jarvis vurderer også, om en opgave har lille, middel eller stor betydning. I grafen og kuglen er de vigtigste størst. Det kan ændres på opgaven, og vurderingen med Claude kan slås fra under Mere.
- **I dag** viser det næste, du skal, stort for sig selv og i toppen, hvor meget af dagen der er klaret. Den samler det, der skal gøres nu, med det, der venter fra før, øverst. Under det står det, der først skal være gjort de næste 7 dage, men kan gøres allerede nu. Målene kommer først efter det: under listen på telefonen og ved siden af den på computeren. Der står også aftaler de næste 7 dage og ting uden dato.
- **Skriv og kryds af:** når man tilføjer noget, er der kun ét felt og én knap, og man kan skrive den ene ting efter den anden, uden at tastaturet lukker. Dag, mål og betydning finder Jarvis selv, og det kan ændres på tingen bagefter. Et kryds giver en kort animation, lyd (kan slås fra under Mere) og vibration, og beskeden viser, hvor meget målet rykkede sig. "Klaret i denne uge" viser, hvad du har nået. Der er med vilje ingen point eller streaks.
- **Tal med Jarvis:** tryk på mikrofonen på I dag, og sig flere ting på én gang. Claude Haiku laver det om til mål, opgaver, gøremål og køb, og kan også rykke, klare, omdøbe, gentage, koble til mål og slette det, der ligger der, også mål og købelisten ("ryk de her opgaver længere frem, dem har jeg ikke nået"). Det sker med det samme og kan rettes eller fortrydes i samtalen, også ved at sige "fortryd". Kun sletning spørger først. Jarvis svarer på skærmen og med enhedens danske stemme, hvis den har en. Det kræver din egen API-nøgle under Mere. Uden nøgle bruges enklere regler på enheden. I Chrome og Edge lytter Jarvis selv igen efter svaret, og det er browserens egen tjeneste, der laver tale om til tekst. Safaris talegenkendelse virker ikke fra iPhones hjemmeskærm. Dér optager appen selv, hører, hvornår man er færdig, og får OpenAI (`gpt-transcribe`) til at lave lyden om til tekst, så samtalen også kører uden at trykke Send. Det kræver en OpenAI-nøgle under Mere og koster cirka 3 øre for et minuts tale. Uden den tales der med mikrofonen på tastaturet.
- **Rykker selv det, du ikke nåede:** en engangsopgave fra en tidligere dag flyttes nogle dage frem, og I dag viser hvad, hvorfra og hvortil, med fortryd. Aftaler og begivenheder bliver stående. Det er dem med klokkeslæt eller ord som "fødselsdag" og "møde", og det kan vælges på opgaven ("Må rykkes" / "Hører til dagen"). Med login sker det først, når de andre enheders ændringer er hentet.
- **Tidshorisont:** siger eller skriver man ikke en dag, foreslår Jarvis en ud fra, hvad det er (et ærinde snart, et opkald på en hverdag, en rapport om nogle dage), hvor meget der ligger i forvejen, og målets deadline. Den er mærket "mit forslag".
- **Lærer dig at kende:** sig "husk, at jeg helst træner om morgenen", eller skriv det bare i feltet på I dag ("jeg hader at løbe"). Jarvis ser selv, at det ikke er en opgave, og lægger det ind i kuglen og grafen. Tryk på "Dig" eller på knappen Om dig i grafen for at se, rette eller glemme det. Det bruges i samtalen og til at vurdere nye ting. Alt kan ses og slettes, og det synkroniseres. Den ser også selv, hvilke ugedage du får noget fra hånden, hvor meget du når på en dag, og hvor længe opgaver plejer at ligge, og bruger det, når den vælger dage.
- **Nye mål samler op:** skriver man "god mundhygiejne" som mål, bliver eltandbørsten og tandstikkerne, der allerede ligger på købelisten, lagt under det. Claude finder resten. Tager man selv noget af et mål, bliver det ikke lagt tilbage.
- **Grene i grafen:** mål, opgaver, køb og det, Jarvis ved om dig, sidder på grene som "Krop og helbred" og "Studie". Alle opgaver og køb er med: Det, der ikke passer andre steder, ligger på grenen "Andet", og småting som "Bytte julegaver" er bitte små prikker. Med API-nøglen finder Claude selv grenene og forbindelserne på tværs, fx mellem "jeg træner helst om morgenen" og målet om at komme i form, og skriver kort hvorfor. Uden nøgle placeres tingene efter faste ord. Tryk på en gren for at fremhæve den.
- **Foreslår selv:** højst to ting ad gangen på I dag, fx et mål uden et næste skridt, en opgave der er udskudt tre gange, et gøremål med en forkert rytme, en opgave der bliver ved med at komme igen, eller en dag med for meget. Intet sker, før du trykker, og "Ikke nu" giver ro i 14 dage. "Lav en plan" og "Del den op" kræver API-nøglen.
- **Tilbageblik:** fra søndag kl. 16 til og med tirsdag viser I dag, hvad der blev klaret og udskudt i ugen, hvordan vanerne gik, og hvor meget der ligger i den næste. Med API-nøglen skriver Claude Haiku en kort opsummering og foreslår højst tre ting til den nye uge. Intet lægges ind, før man trykker.
- **Flytter ting væk fra fyldte dage:** kun opgaver, hvor Jarvis selv har valgt dagen, og aldrig efter målets deadline. Det vises på I dag med fortryd.
- **Det må Jarvis gøre selv:** fem kontakter under Mere bestemmer, om den må rykke, flytte, huske, vurdere og foreslå.
- **Udseende:** skift mellem lyst og mørkt med ét tryk øverst. Under Mere kan man vælge farverne Lavendel, Hav eller Solopgang og lade temaet følge enheden. Valget gælder kun den enhed. Målenes gemte farver ændres ikke, kun hvordan de vises.
- **Undermål:** Jarvis lægger selv et mål under et større, fx "Få ren hud" under "Se så godt ud som muligt", og flytter tingene med ned på undermålet. Det store mål tæller undermålenes fremdrift med. Man kan også selv tilføje undermål på målets side. Det kan ændres under Redigér mål, og det, man selv har valgt, bliver stående.
- **Kuglen** øverst på I dag viser målene, opgaverne og købene som lys, der hænger sammen på de samme grene som i grafen. Den kan drejes med fingeren, og et tryk åbner grafen.
- **Stryg med fingeren:** til siden skifter fane, og i kalenderen dag, uge, måned eller år. På menuen og kalenderens overskrift skifter et stryg altid fane.
- **Beskeder:** med login kan Jarvis skrive til enheden, også når den er lukket: dagens ting om morgenen, lige før en aftale, og om aftenen hvis noget mangler. Slås til pr. enhed under Mere. På iPhone kræver det, at Jarvis ligger på hjemmeskærmen.
- **Cirkapriser:** ting på købelisten og ønsker uden pris får et skøn fra Claude Haiku, som altid vises med "ca." foran. Skriver man selv en pris, gælder den.
- **Mine apps:** øverst under Mere ligger links til ens egne apps, fx fra Claude eller GitHub. De forbindes under Forbindelser og følger med til alle enheder. Jarvis åbner dem, men kan ikke se, hvad der ligger i dem. Træningsappen og garderoben åbner inde fra Jarvis.
- **Ønskeskyen:** sæt linket til en delt ønskeliste ind under Mere, så kommer hvert ønske ind på købelisten som en almindelig ting med pris og link, og Jarvis vurderer det som alt andet. Kræver login. Reserverede ønsker sorteres fra på serveren. Bliver et ønske reserveret eller slettet senere, ryger det af listen, medmindre det er købt. Det, man selv sletter i Jarvis, kommer ikke igen.
- **Gmail:** når den er forbundet under Mere, finder Jarvis regninger, frister og aftaler i indbakken og foreslår dem på I dag under "Fra din mail". Intet lægges ind, før man trykker. Den kan kun læse, og reklamer og sociale mails springes over. Claude Haiku læser mailene, så det kræver din egen Anthropic-nøgle. Der kigges højst hver halve time, og kun når appen er åben.
- **Andre kalendere:** en opgave kan lægges i Google Kalender eller gemmes som kalenderfil (.ics), og alt det kommende kan gemmes på én gang under Mere. Det er en kopi, der ikke følger med ændringer.
- **Åbne ændringer på GitHub** til appen ligger foldet sammen nederst under Mere → Jarvis på GitHub, og kun dem, projektets ejer selv har lavet. De hentes først, når man folder ud.
- **Hent en kalenderfil ind** (.ics) under Mere, fx et skema eller en billet. Du ser indholdet først. Gentagne ting er med 90 dage frem, og den samme fil igen retter i stedet for at lægge dobbelt ind.
- **Find vej:** en linje som `Sted: Banegårdspladsen 1, Aarhus` i noten giver en knap med ruten i Google Maps.
- **Helligdage** er markeret i kalenderen, og Jarvis foreslår ikke at ringe til lægen på en af dem.
- **Kalender** med dag- og ugevisning og tidsrum. Tryk på et tomt tidsrum for at lægge noget ind, og træk en opgave for at flytte den (på telefonen holder du fingeren på den først).
- **Køb** er listen over ting, du skal købe, med pris og link. Skriv "Køb mælk" eller "Skal købe løbesko 900 kr" i plus-knappen, på listen eller i feltet på I dag. En ting kan kobles til et mål med `#` og blive til en opgave.
- **Find det:** ved hver ting på købelisten er der søgelinks til PriceRunner, Vinted, DBA og Google Shopping. Med "Find bedste køb" søger Claude Haiku på nettet og giver en kort forklaring plus konkrete tilbud (fx Bedste, Bedst for pengene, Billigste, Brugt). Det kræver din egen Anthropic API-nøgle under Mere. Med login ligger nøglen på serveren og virker på alle enheder, ellers gemmes den kun på enheden. Kun links, der faktisk kom fra søgningen, bliver vist.
- **Graf**, hvor mål er store glødende knuder og opgaver er prikker forbundet til dem. Den kan trækkes, zoomes og knibes.
- **Skak:** ét næste skridt ud fra dine 10-minutters partier på Chess.com, præcision i åbning, midtspil og slutspil mod dine modstandere, og de seneste partier. Et parti åbner med præcision, trækvurderinger og nøgletræk, du kan prøve igen. "Vejen mod 1700" viser stille fejl som dårlige bondebrud, med eksempler fra dine egne partier. Alle tal, førsterapport og 4-ugers plan ligger under "Alle tal og træningsplan".
- **Tag et billede** med kameraet i feltet på I dag, og send det til Claude Haiku, som selv finder ud af, hvad det er. **Mad** giver et gæt på proteinen, som lægges til dagens tal og kan rettes ("der var 200 g kylling"). **Hud og krop** gemmes i en serie, så man kan se forskel over tid. **Alt andet** får et svar på det, man spørger om, og gemmes sammen med svaret. Det kræver API-nøglen.
- **Billeder i kuglen:** serierne, maden og de andre billeder sidder også i kuglen og grafen på det mål, de hører til, eller på en gren som "Krop og helbred". Den seneste uges måltider sidder ude på maden. De vises kun på den enhed, hvor billederne ligger. Navnene på mål og grene sendes med billedet, så Claude kan vælge.
- **Fremskridt i billeder:** se før og nu ved siden af hinanden eller oven på hinanden, og få feedback på forskellen. Datoen læses fra billedet og kan rettes. Billeder og protein ligger i browserens database på enheden (IndexedDB), synkroniseres ikke og er ikke med i den almindelige backup. De sendes kun, når man trykker. Under Mere kan man lave en kopi og hente den ind på en anden enhed.
- Appen lærer det reelle interval for gøremål og foreslår det, når du gør tingene oftere eller sjældnere end planlagt. Den viser også, hvornår på ugen du plejer at gøre dem.

## Skriv naturligt

| Du skriver | Det bliver |
| --- | --- |
| `Tabe 5 kg inden sommer` | Et mål med deadline 1. juni |
| `Tage i biografen alene i år` | Et felt på pladen, der bare krydses af |
| `Støvsug hver 2. uge #lejlighed` | Gøremål hver anden uge, koblet til målet "Holde lejligheden ren" |
| `Tandlæge fredag kl 10` | Engangsopgave fredag kl. 10:00 |
| `Smøre ansigt 5 ud af 7 dage` eller `5/7 dage om ugen` | Gøremål, der står der hver dag, med 5 dage som ugens mål |
| `Fodbold tirsdag og torsdag kl 18` | To engangsopgaver, en på hver dag |
| `Løb 30 min hver mandag` | Gøremål hver mandag, 30 minutter |
| `Køb julegaver 20/12` | Engangsopgave den 20. december |
| `Rapport inden udgangen af januar` | Engangsopgave den 31. januar |
| `Frisør om en uges tid klokken halv fire` | Engangsopgave om 7 dage kl. 15:30 |

Flere linjer på én gang bliver til flere opgaver. I datofelter kan man trykke på en dag, åbne kalenderen eller skrive frit, fx `fredag`, `28` eller `5/1`. Krydset sletter det hele.

## Links og genveje

| Adresse | Handling |
| --- | --- |
| `?ny=Køb mælk i morgen` | Tilføjer en opgave |
| `?ny=Løb hver mandag&maal=Komme i form` | Tilføjer og kobler til et mål (oprettes, hvis det ikke findes) |
| `?kob=Mælk, brød` | Lægger ting på købelisten (også `?indkoeb=`) |
| `?tale=Mit mål er at komme i form og jeg skal løbe hver mandag` | Siger teksten til Jarvis, som lægger den ind og viser, hvad der skete |
| `#tilslut?app=Navn\|https://…&onsker=https://…` | Lægger links til apps og en ønskeliste ind. `app` kan stå flere gange |
| `?vis=kalender` | Åbner en visning (`idag`, `kalender`, `maal`, `kob`, `graf`, `billeder`, `skak`) |

## Filer

`index.html` er skallen, `style.css` udseendet, `js/tema.js` temaer og målenes farver (indlæses før `style.css`), `js/orb.js` kuglen på forsiden, `js/core.js` datamodel og tolkning af tekst, `js/app.js` visningerne, `js/feel.js` hurtig indtastning og feedback, når noget krydses af, og `js/graph.js` grafen, `js/tale.js` samtalen med Jarvis, `js/lyt.js` mikrofonen og tale til tekst på iPhone, `js/tid.js` reglerne for, hvornår ting passer, og hvad der rykkes, `js/viden.js` det, Jarvis ved og foreslår, `js/vurder.js` vurderingen af det, man tilføjer, `js/uge.js` tilbageblikket på ugen, `js/skyen.js` AI-nøglen på serveren og den automatiske backup, `js/grene.js` hvordan tingene hænger sammen i grafen, `js/ics.js` kalenderfiler ud, `js/icsind.js` kalenderfiler ind, `js/ude.js` GitHub, helligdage til samtalen og “Find vej”, `js/rating.js` mål, der følger skakratingen, `js/push.js` beskeder, `js/gmail.js` forslag fra mails, `js/apps.js` ens egne apps og ønskelisten fra Ønskeskyen, `js/swipe.js` stryg med fingeren, `js/billeder.js` billeder og fremskridt, `js/mad.js` kameraet på forsiden og protein, `js/shop.js` kald til Claude og søgning efter ting på købelisten `js/plade.js` mål-fanen som plade og `js/skak.js` skakkortet og skakrapporten. `js/brikker.js` er skakbrikker af Colin M.L. Burnett (BSD-licens). Skriften i `font/` er Figtree (SIL Open Font License, se `font/OFL.txt`). Logoet i toppen er `logo.svg`. App-ikonet er `icon.svg`, og `icon-180.png`, `icon-192.png` og `icon-512.png` er tegnet ud fra det uden runde hjørner, fordi telefonen selv runder dem. `sw.js` får den til at virke uden net. Data ligger i `localStorage` under `jarvis-data` og kan synkroniseres med Supabase via `js/sync.js`. Ligger der data fra den gamle app Stund, hentes de automatisk første gang.

## Træningsappen

`traening/` er en app for sig selv til styrke, løb og anden træning, på `https://bertramsandhesselholdt.github.io/stund/traening/`. Den kan lægges på hjemmeskærmen med sit eget ikon. Den bruger Jarvis' login og database gennem `js/config.js` og `js/sync.js`, så åbner man den fra Jarvis, er man allerede logget ind. Rækkerne ligger i `jarvis_items` med `kind` = `training` (`s:` er en træning, `c:` er øvelser og ugeplan). Første gang vises en login-side, og knappen øverst til højre viser kontoen eller logger ind. Uden login gemmes alt på enheden og sendes op, når man logger ind. Ikonet er en vægtstak fra en træningsmaskine med stiften i; `icon-*.png` er tegnet ud fra `icon.svg`. Links som `#run-5200-1710` (meter og sekunder) udfylder et løb. Appens tekst er på engelsk.

Garderoben har sit eget repo og sin egen database, men åbner også med Jarvis' login.

## Synkronisering

Uden opsætning ligger alt kun i browseren. Med Supabase og login er det samme på alle enheder.

1. Opret et gratis projekt på supabase.com, gerne i EU.
2. SQL Editor: kør `supabase/schema.sql`. Den kan køres igen uden at slette noget.
3. Authentication: opret dig selv under Users → Add user med e-mail og kode, og slå nye tilmeldinger fra.
4. Sæt projektets URL og *publishable key* ind i `js/config.js`. De må gerne være offentlige. En *secret key* må aldrig ligge her.
5. Log ind på hver enhed under Mere → Synkronisering (tandhjulet på telefonen).

Ændringer flettes felt for felt. Er samme felt ændret to steder, vinder den enhed, der synkroniserer sidst. Slettede ting markeres som slettet i databasen. AI-nøglen er ikke med her, se nedenfor. Gratis projekter sættes på pause ved for lidt aktivitet i en uge og skal så startes igen på supabase.com. Test: `node --test`.

## Én AI-nøgle til alle enheder

`supabase/functions/jarvis-ai` gemmer Anthropic-nøglen krypteret i tabellen `jarvis_ai`, som appen ikke kan læse, og sender appens spørgsmål videre til Claude. Den tager kun imod Haiku-modeller og kun fra den, der er logget ind. OpenAI-nøglen til mikrofonen ligger stadig på hver enhed.

1. Kør `supabase/ai.sql` i SQL Editor, og læg funktionen op med `verify_jwt` slået fra. Den tjekker selv, hvem der kalder.
2. Åbn Jarvis på en enhed, hvor nøglen allerede virker. Den flytter selv op på serveren og bliver fjernet fra enheden. Ellers sættes den ind én gang under Mere.

Er funktionen ikke lagt op, bruger appen nøglen på enheden som før.

## Automatisk backup

Kør `supabase/backup.sql` i SQL Editor. Hver nat gemmes en kopi af alle ting i tabellen `jarvis_backup`, og den ligger i 30 dage. Den hentes tilbage under Mere → Backup. Appen kan læse kopierne, men ikke ændre eller slette dem. Kopierne ligger i samme projekt som resten, så de hjælper ikke, hvis hele projektet slettes. Billeder er ikke med.

## Beskeder, når appen er lukket

`supabase/functions/jarvis-push` regner ud, hvad der skal sendes (`plan.mjs`), og sender det krypteret til Apples, Googles eller Mozillas beskedtjeneste. Databasen kalder den hvert 5. minut, når mindst én enhed har sagt ja. Nøglerne laves på serveren første gang og kan ikke læses fra appen.

1. Læg funktionen op med `verify_jwt` slået fra. Den tjekker selv, hvem der kalder.
2. Kør `supabase/push.sql` i SQL Editor. Ret adressen i bunden, hvis det er et andet projekt.

## Gmail

`supabase/functions/jarvis-gmail` holder forbindelsen til Google. Adgangen er `gmail.readonly` og ligger krypteret i tabellen `jarvis_gmail`, som appen ikke kan læse. Mails sendes gennem funktionen til appen og gemmes ikke. Et forslag, man lægger ind, får afsender og emne med i noten.

1. Kør `supabase/gmail.sql` i SQL Editor, og læg funktionen op med `verify_jwt` slået fra. Den tjekker selv, hvem der kalder.
2. Åbn [Googles opsætning til personlig brug](https://console.cloud.google.com/auth/overview/personal) med den Gmail-konto, der skal læses. Vælg **Web application**, og sæt denne adresse ind under *Authorized redirect URIs*: `https://ncrswbyjdwcchdycsaev.supabase.co/functions/v1/jarvis-gmail`. Personlig brug kan kun bruges af den konto, der opretter den, og kræver ingen godkendelse fra Google.
3. Slå [Gmail API](https://console.cloud.google.com/apis/library/gmail.googleapis.com) til i samme projekt.
4. Gem *Client ID* og *Client secret* i Supabase under Edge Functions → Secrets som `GOOGLE_CLIENT_ID` og `GOOGLE_CLIENT_SECRET`. De må aldrig ligge i repoet.
5. Tryk på **Forbind Gmail** under Mere i Jarvis. Det gøres én gang og gælder alle enheder.

Skiftes *Client secret* ud, skal Gmail forbindes igen.

## Ønskeskyen

`supabase/functions/jarvis-onsker` henter en delt ønskeliste, fordi Ønskeskyen ikke lader andre hjemmesider spørge direkte. Læg den op med `verify_jwt` slået fra. Den tjekker selv, hvem der kalder, og gemmer intet. Den bruger det samme opslag som Ønskeskyens egen side. Det er ikke en officiel adgang, så det kan holde op med at virke, hvis de ændrer den.

## Skakanalysen

`skak/analyse.py` henter 10-minutters partier (`time_control` 600) fra Chess.coms offentlige API og analyserer dem med Stockfish. Ingen nøgler og ingen betalt API.

- Første kørsel tager de seneste 100 partier, derefter kun nye. Hvert parti gemmes under sit id i `data/partier.json`, så intet tælles to gange. Appen læser `data/skak.json` og henter `data/spil.json` (alle træk), når et parti åbnes.
- Alle stillinger får en hurtig vurdering. Stillinger med kun ét godt træk og stillinger med et fald i vinderchance regnes dybt igennem. Et træk tæller som fejl, når det koster mindst 10 procentpoint vinderchance.
- Trækkene mærkes efter tabt vinderchance med Chess.coms offentlige grænser (2, 5, 10 og 20 procentpoint). Præcision regnes med Lichess' formel, så tallet er ikke det samme som på Chess.com.
- `skak/tema.py` finder de stille fejl (6 procentpoint eller mere, uden at en officer går tabt) og lægger dem i fem temaer: bondebrud, bondetræk, afbytninger, brikker der bliver hjemme og kongen i slutspillet. Modstanderne måles på samme måde. `data/niveau1700.json` er optællinger fra 80 tilfældige 10-minutters partier mellem spillere omkring 1700, hentet én gang 24.12.2026, uden navne. Ændres reglerne i `tema.py`, passer den fil ikke længere.
- `skak/forklar.py` skriver forklaringen til hver fejl ud fra varianterne, og `skak/motiver.py` finder det taktiske motiv. Begge bruger faste regler. Det er en god pejling, ikke en facitliste.
- Under 5 partier bag en konklusion er "Usikker", 5-9 er "Foreløbig".
- Svarer Chess.com ikke, stopper kørslen med en fejl, og de gamle resultater bliver liggende.

GitHub Actions kører den hver søndag kl. 19:23 (20:23 om sommeren). Kør den selv: Actions → Skakanalyse → Run workflow. `data/foersterapport.json` er den skrevne førsterapport og træningsplanen, og den ændres ikke af kørslen.

Lokalt: `pip install -r skak/requirements.txt`, installér Stockfish, og kør `python skak/analyse.py --bruger NAVN`. Test: `python -m unittest discover -s skak`.

## Læg den på nettet

Settings → Pages → Deploy from a branch → `main` og `/ (root)`. Adressen bliver `https://bertramsandhesselholdt.github.io/stund/`.
