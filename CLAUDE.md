# Jarvis

README.md beskriver, hvad appen kan, og hvilken fil der gør hvad. Her står kun det, der er let at overse.

## Tjek
- `node --test` kører testene i `test/`. Kræver ingen installation.
- `python -m unittest discover -s skak` tester skakanalysen. Kræver `pip install -r skak/requirements.txt` og Stockfish i `/usr/games/stockfish`, ellers fejler `test_forloeb`.
- Der er intet byggetrin: `python3 -m http.server` i roden er nok til at åbne appen.
- Ændringer i udseendet: se dem i telefonbredde (390 px) og på computer. Appen bruges mest på iPhone.

## Let at overse
- `main` er den version, der er live på GitHub Pages få minutter efter en fletning. Der er ingen testudgave imellem.
- En ny fil i `js/` skal ind tre steder: `index.html`, `FILES` i `sw.js` og fillisten i README.md. Hæv også tallet i `CACHE` i `sw.js`, når appens filer ændres.
- Nye felter på mål, opgaver og køb skal med i `normGoal`, `normTask` eller `normWish` i `js/core.js`, ellers forsvinder de ved næste indlæsning.
- `traening/` er en selvstændig app, der låner `js/config.js` og `js/sync.js`. Ændres `api`, `token`, `session`, `keepSession` eller `syncReady`, så åbn den også. Dens tekst er på engelsk.
- `data/partier.json`, `data/skak.json` og `data/spil.json` skrives af den ugentlige kørsel. Ret dem ikke i hånden.
- Repoet er offentligt. Værdierne i `js/config.js` må ses af alle, men hemmelige nøgler (`sk-…`, `sb_secret_…`) må aldrig ligge her.
- Safaris talegenkendelse virker ikke fra iPhones hjemmeskærm.

## Stil
- Al tekst i appen og i pull requests er på dansk.
- Skriv i pull requesten, hvad der ikke er prøvet på en rigtig iPhone eller med en rigtig nøgle.
