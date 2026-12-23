"""Regner de analyserede partier sammen til rapporten i data/skak.json. Ingen Stockfish og intet net her."""
import math
import random, re
from collections import Counter, defaultdict
from statistics import median

import chess

import tema
from forklar import DK, UK, forklar
from motiver import VAL

SENESTE = 100
UGE = 7 * 86400
SAMLET = ('trussel', 'aabnede', 'chance', 'stille')          # hver fejl hører til præcis én af disse
NAVNE = {
    'trussel': ('Overser modstanderens trussel', 'Truslen lå allerede på brættet før dit træk, og du spillede noget andet.'),
    'aabnede': ('Dit eget træk åbner for en taktik', 'Stillingen var i orden, men trækket gav modstanderen et slag, der ikke var der før.'),
    'chance': ('Misser egne chancer', 'Du havde en taktik eller en gevinst og spillede et andet træk.'),
    'stille': ('Taber terræn i rolige stillinger', 'Ingen taber materiale med det samme, men stillingen bliver klart dårligere.'),
    'vundet': ('Taber vundne stillinger', 'Du har haft mindst 80 % vinderchance, men partiet blev ikke vundet.'),
    'slutspil': ('Fejl i slutspillet', 'Fejl efter at der højst er 6 officerer tilbage på brættet.'),
    'aabning': ('Fejl i åbningen', 'Fejl i de første 12 træk.'),
    'hurtig': ('Spiller for hurtigt, når det gælder', 'Fejl på under 8 sekunder i stillinger med kun ét godt træk og mere end 2 minutter på uret.'),
    'tidnoed': ('Fejl i tidnød', 'Fejl med under 1 minut på uret og partier tabt på tid i en spilbar stilling.'),
}


def familie(navn):
    m = re.match(r'(.*?\b(?:Defense|Opening|Game|Gambit|Attack|System|Lopez))\b', navn)
    return m.group(1) if m else ' '.join(navn.split()[:3])


def sikkerhed(n):
    return 'usikker' if n < 5 else 'foreløbig' if n < 10 else 'sikker'


def slutspilstype(fen):
    felt = fen.split()[0]
    hvid, sort = re.sub('[^QRBN]', '', felt), re.sub('[^qrbn]', '', felt).upper()
    begge = set(hvid + sort)
    if not begge:
        return 'bondeslutspil'
    if 'Q' in begge:
        return 'dronningeslutspil' if begge == {'Q'} else 'dronning og andre brikker'
    if begge == {'R'}:
        return 'tårnslutspil'
    if 'R' not in begge:
        return 'lette brikker'
    lette = max(len(re.sub('R', '', hvid)), len(re.sub('R', '', sort)))
    return 'tårn og én let officer' if lette == 1 else 'tårne og flere lette officerer'


def fase_af(fen, nr):
    if len(re.sub('[^qrbnQRBN]', '', fen.split()[0])) <= 6:
        return 'slutspil'
    return 'åbning' if nr <= 12 else 'midtspil'


def slutspilstraek(f):
    """Hvad var det for et træk, der gik galt?"""
    if 'x' in f['spillet']:
        return 'slag eller afbytning'
    return {'K': 'kongetræk', 'B': 'bondetræk', 'P': 'bondetræk', 'T': 'tårntræk', 'L': 'løbertræk', 'S': 'springertræk', 'D': 'dronningetræk'}[f['spillet'][0] if f['spillet'][0] in 'KTLSD' else 'B']


def hoerer_til(sid, p, f):
    if sid in SAMLET:
        return f['slags'] == sid
    if sid == 'slutspil':
        return f['fase'] == 'slutspil'
    if sid == 'aabning':
        return f['fase'] == 'åbning'
    if sid == 'hurtig':
        return f['tid'] is not None and f['tid'] < 8 and f['ur'] > 120 and any(k['ply'] == f['ply'] for k in p['krit'])
    if sid == 'tidnoed':
        return f['ur'] < 60
    if sid == 'vundet':
        return p['res'] < 1 and p['top']['v'] >= 80 and f['ply'] >= p['top']['ply']
    raise KeyError(sid)


def paa_tid(p):
    """Vinderchance, der forsvandt, fordi uret faldt."""
    return p['kurve'][-1] if p['hvordan'] == 'timeout' and p['res'] == 0 and p['kurve'][-1] >= 40 else 0


def kost(sid, p):
    s = sum(f['tab'] for f in p['fejl'] if hoerer_til(sid, p, f))
    return s + (paa_tid(p) if sid == 'tidnoed' else 0)


def spil_igennem(p):
    """Stillingen før hvert træk og alle træk i dansk notation."""
    b, fens, sans = chess.Board(), [], []
    for u in p['traek'].split():
        m = chess.Move.from_uci(u)
        fens.append(b.fen())
        s = b.san(m)
        sans.append(s if s.startswith('O-O') else s.translate(DK))
        b.push(m)
    return fens, sans


def skyld(p, f, fens):
    """Værdien af en brik, som modstanderen lige har slået, når det bedste træk er at slå igen."""
    if not f['ply']:
        return 0
    u, b = p['traek'].split(), chess.Board(fens[f['ply'] - 1])
    sidst = chess.Move.from_uci(u[f['ply'] - 1])
    offer = b.piece_at(sidst.to_square)
    return VAL[offer.piece_type] if offer and chess.parse_square(f['uci'][1][2:4]) == sidst.to_square else 0


def snit(xs):
    xs = list(xs)
    return sum(xs) / len(xs) if xs else 0


def interval(xs, n=None, gange=1500):
    """80 %-interval for et gennemsnit af n partier (gentagen lodtrækning, fast frø, så samme data giver samme svar)."""
    if not xs:
        return [0, 0]
    r = random.Random(7)
    n = n or len(xs)
    m = sorted(snit(r.choices(xs, k=n)) for _ in range(gange))
    return [round(m[int(gange * .1)], 1), round(m[int(gange * .9)], 1)]


FASER = {'åbning': 'åbningen', 'midtspil': 'midtspillet', 'slutspil': 'slutspillet'}
BRIK = {'': 'bonde', 'B': 'bonde', 'S': 'springer', 'L': 'løber', 'T': 'tårn', 'D': 'dronning', 'K': 'konge', 'P': 'bonde'}

FLERE = {'B': 'bønder', 'P': 'bønder', 'S': 'springere', 'L': 'løbere', 'T': 'tårne', 'D': 'dronning', 'K': 'konge'}


def hyppigst(xs):
    c = Counter(x for x in xs if x)
    return c.most_common(1)[0] if c else (None, 0)


def fokus(sid, par):
    """Ét konkret fokus, bygget af de fejl, der faktisk ligger bag svagheden."""
    fs = [f for _, f in par]
    n = len(fs)
    mo, mn = hyppigst(f['motiv'] for f in fs if f['motiv'] not in ('stille træk', 'flertrækskombination'))
    fa, fn = hyppigst(f['fase'] for f in fs)
    tider = [f['tid'] for f in fs if f['tid'] is not None]
    bagved = []
    if mo and mn >= 2 and mn >= n * .15:
        bagved.append(f'{mn} af {n} fejl handler om motivet "{mo}"')
    if fa and fn >= n * .4 and fn < n and sid not in ('slutspil', 'aabning'):
        bagved.append(f'{fn} af {n} sker i {FASER[fa]}')
    if tider:
        bagved.append(f'du brugte typisk {median(tider):.0f} sekunder på trækket')
    grund = ('. '.join(x[0].upper() + x[1:] for x in bagved) + '.') if bagved else ''
    if sid == 'trussel':
        sb, _ = hyppigst(f['strafbrik'] for f in fs)
        t = f'Før hvert træk: forestil dig, at modstanderen må trække igen med det samme. Find det træk, og svar på det først. Start med modstanderens {FLERE.get(sb, "brikker")}, som oftest står bag slaget hos dig.'
    elif sid == 'aabnede':
        b, _ = hyppigst(f['brik'] for f in fs)
        t = f'Når du har valgt et træk, så spørg: Hvad holdt brikken styr på, før den flyttede? Tjek det felt og den linje, der bliver åben, og alle modstanderens skakker og slag. Vær mest på vagt, når du flytter en {BRIK.get(b, "brik")}.' if b != 'T' else 'Når du har valgt et træk, så spørg: Hvad holdt tårnet styr på, før det flyttede? Tjek din bagerste række, den linje, det forlader, og alle modstanderens skakker og slag.'
    elif sid == 'chance':
        g = sum(f['gave'] for f in fs)
        t = f'Når modstanderen har trukket, så led efter skak, slag og trusler, før du fortsætter din egen plan. {g} af dine {n} missede chancer kom lige efter en fejl fra modstanderen.'
    elif sid == 'stille':
        t = 'Når der ikke er noget taktisk, så find din dårligst placerede brik og modstanderens næste plan. Sammenlign to kandidattræk, før du vælger. De dyre fejl her er typisk bondetræk og afbytninger, der ikke kan gøres om.'
    elif sid == 'vundet':
        t = 'Når du står klart bedre: skift mål fra at vinde mere til at fjerne modstanderens modspil. Byt officerer, ikke bønder, og brug mindst 10 sekunder på hvert træk, til truslerne er væk.'
    elif sid == 'slutspil':
        t = 'Når officererne er byttet af: aktivér kongen først, og regn bondekapløb helt ud, før du bytter den sidste brik af.'
    elif sid == 'aabning':
        t = 'Stop op ved træk 6-12, hvor du forlader de træk, du kender. Tjek udvikling, kongens sikkerhed og modstanderens mest direkte angreb, før du henter en bonde eller flytter samme brik igen.'
    elif sid == 'hurtig':
        t = 'Når der er kontakt mellem brikkerne eller en skak på brættet, så brug mindst 15 sekunder, også når trækket ser oplagt ud. Du har tiden: fejlene her kom med over 2 minutter på uret.'
    else:
        t = 'Sørg for at have mindst 3 minutter tilbage ved træk 25. Brug tiden på stillinger med flere rimelige træk, og spil tvungne tilbageslag med det samme.'
    return {'tekst': t, 'grund': grund}


# ---------- Som hos Chess.com: præcision og en mærkat på hvert træk ----------
GRAENSER = (2, 5, 10, 20)       # tabt vinderchance: fremragende, god, unøjagtig, fejl, stor fejl (samme grænser som Chess.com skriver)


def praecision(tab):
    """0-100 ud fra tabt vinderchance pr. træk (Lichess' offentlige formel). Chess.com holder sin egen formel hemmelig, så tallet er ikke det samme."""
    if not tab:
        return None
    xs = [max(1.0, min(100.0, 103.1668 * math.exp(-.04354 * t) - 3.1669)) for t in tab]
    return round((snit(xs) + len(xs) / sum(1 / x for x in xs)) / 2)


def maerk(p, fens):
    """Præcision for dig og modstanderen i alt og pr. fase, og et ciffer 0-4 pr. træk."""
    k, tab, kl = p['kurve'], defaultdict(lambda: ([], [])), []
    fejl = {f['ply']: f['tab'] for f in p['fejl']}
    for i, fen in enumerate(fens):
        min_tur = (i % 2 == 0) == p['hvid']
        t = max(0, k[i] - k[i + 1] if min_tur else k[i + 1] - k[i])
        for navn in ('alle', fase_af(fen, i // 2 + 1)):
            tab[navn][0 if min_tur else 1].append(t)
        if min_tur:             # mine fejl er målt med dyb analyse, og den afgør mærkatet
            t = fejl.get(i, min(t, 9))
        kl.append(str(sum(t >= g for g in GRAENSER)))
    return {'praec': {n: [praecision(a), praecision(b)] for n, (a, b) in tab.items()}, 'kl': ''.join(kl), 'faseAntal': {n: [len(a), len(b)] for n, (a, b) in tab.items()}}


# Hvert skridt samler de fejl, der har samme kur
SKRIDT = {
    'sikkerhed': (('aabnede', 'trussel'), 'Se modstanderens svar, før du trækker',
                  ['Vælg dit træk, men spil det ikke endnu.', 'Forestil dig stillingen bagefter: Hvilke skakker, slag og trusler har modstanderen?', 'Koster et af dem dig noget? Så find et andet træk.']),
    'chance': (('chance',), 'Grib chancen, når modstanderen fejler',
               ['Spørg efter hvert modstandertræk: Hvad lod det stå uden dækning?', 'Tjek dine skakker og slag først, derefter stille træk, der truer to ting.', 'Fortsæt først din egen plan, når der ikke er noget at hente.']),
    'stille': (('stille',), 'Lav en plan i de rolige stillinger',
               ['Find din dårligst placerede brik.', 'Find ud af, hvad modstanderen gerne vil.', 'Sammenlign to træk, før du vælger. Pas særligt på bondetræk og afbytninger.']),
}


def naeste_skridt(sen, ref):
    """Det ene, der betyder mest lige nu, og hvordan man ser, om det bliver bedre."""
    ialt = sum(f['tab'] for p in sen for f in p['fejl'])
    rang = []
    for sid, (slags, titel, vane) in SKRIDT.items():
        par = [(p, f) for p in sen for f in p['fejl'] if f['slags'] in slags]
        if par:
            rang.append({'id': sid, 'titel': titel, 'vane': vane, 'andel': round(100 * sum(f['tab'] for _, f in par) / ialt), 'gange': len(par), 'partier': len({p['id'] for p, _ in par}), 'par': par})
    if not rang:
        return None
    rang.sort(key=lambda r: -r['andel'])
    r = rang[0]
    par = r.pop('par')
    r['direkte'] = sum(bool(f['straf']) and any(c in f['straf'][0] for c in 'x+#') for _, f in par)
    r['sikkerhed'] = sikkerhed(r['partier'])

    def bedste(kand, n):
        ud, set_, mo = [], set(), Counter()
        for loft in (1, 2, n):
            for p, f in kand:
                if len(ud) < n and p['id'] not in set_ and mo[f['motiv']] < loft:
                    set_.add(p['id'])
                    mo[f['motiv']] += 1
                    ud.append(ref(p, f))
        return ud
    # Lige eller bedre stillinger fra de nyeste partier først: der gør fejlen ondt, og man kan huske dem
    kand = sorted((x for x in par if x[1]['foer'] >= 40 and x[1]['tab'] >= 20 and x[1]['nr'] >= 5), key=lambda x: -x[0]['slut'])
    r['eksempler'] = bedste(kand, 3)
    r['traening'] = bedste([x for x in kand if x[1]['gab'] >= 10 and f"{x[0]['id']}:{x[1]['ply']}" not in r['eksempler']], 5)

    store = [sum(f['tab'] >= 20 for f in p['fejl']) for p in sen]
    uden, med = [p['res'] for p, n in zip(sen, store) if not n], [p['res'] for p, n in zip(sen, store) if n]
    r['maal'] = {'seneste': [{'id': p['id'], 'store': n} for p, n in zip(sen[:10], store)][::-1], 'snit': round(snit(store[:10]), 1), 'normal': round(snit(store), 1),
                 'uden': {'n': len(uden), 'score': round(100 * snit(uden))}, 'med': {'n': len(med), 'score': round(100 * snit(med))}}
    r['derefter'] = [{k: x[k] for k in ('id', 'titel', 'andel')} for x in rang[1:]]
    return r


def _tolk(s):
    return s if s.startswith('O-O') else s.translate(UK)


def forskel(a, b, maal, gange=600):
    """Er a højere eller lavere end b? 90 %-interval for forskellen, regnet på hele partier."""
    r = random.Random(7)
    ds = sorted(maal(r.choices(a, k=len(a))) - maal(r.choices(b, k=len(b))) for _ in range(gange))
    lo, hi = ds[int(gange * .05)], ds[int(gange * .95)]
    return 'værre' if lo > 0 else 'bedre' if hi < 0 else 'niveau'


def vejen(sen, ref, niveau):
    """Vejen mod 1700: stille fejl samlet i temaer, holdt op mod modstanderne og mod spillere på 1700."""
    par = [(p, p['tema']) for p in sen if 'tema' in p]
    if len(par) < 10:
        return None
    sider, traek = tema.optael(par, fase_af, _tolk)
    mig, mod = [s[True] for s in sider], [s[False] for s in sider]
    hoej = (niveau or {}).get('sider') or []
    ud = []
    for tid, slags, navn, hvad, raad in tema.TEMAER:
        mine = [x for x in traek if x[0] in slags]
        if not mine:
            continue
        n = len({x[1]['id'] for x in mine})
        eks, set_, typer = [], set(), Counter()
        # Forskellige partier, og ved bondebrud både de dårlige og dem, der ikke blev spillet. Kun stillinger, hvor der var noget at tabe
        # og helst dem, forklaringen kan sige mest om
        bedst = sorted(mine, key=lambda x: -min(x[4]['tab'], 25) - (8 if x[4]['foer'] >= 40 else 0) - 8 * len(tema_stilling(*x)['forklaring']))
        for loft in (2, 3):
            for t, p, b, m, e, slut in bedst:
                if len(eks) < 3 and p['id'] not in set_ and typer[t] < (loft if len(slags) > 1 else 3):
                    set_.add(p['id'])
                    typer[t] += 1
                    eks.append(tema_stilling(t, p, b, m, e, slut))
        traen = []
        for t, p, b, m, e, slut in sorted(mine, key=lambda x: -x[1]['slut']):
            f = next((f for f in p['fejl'] if f['ply'] == e['ply'] and f['uci'][1] == e['bedst']), None)
            if f and len(traen) < 5 and f['foer'] >= 30:
                traen.append(ref(p, f))
        t = {'id': tid, 'navn': navn, 'hvad': hvad, 'raad': raad, 'n': len(mine), 'partier': n, 'sikkerhed': sikkerhed(n), 'tab': round(snit(x[4]['tab'] for x in mine)),
             'mig': tema.rate(mig, slags), 'mod': tema.rate(mod, slags), 'modRetning': (forskel(mig, mod, lambda g: tema.rate(g, slags)) if n >= 10 else 'usikker'),
             'hoej': tema.rate(hoej, slags) if hoej else None, 'hoejRetning': (forskel(mig, hoej, lambda g: tema.rate(g, slags)) if n >= 10 else 'usikker') if hoej else None, 'eksempler': eks, 'traening': traen}
        if tid == 'brud':
            t['spillet'] = [sum(s['brud'] for s in g) for g in (mig, mod, hoej)]
            t['daarlige'] = [sum(s['daarlige'] for s in g) for g in (mig, mod, hoej)]
        ud.append(t)
    # Det, hvor du ligger dårligst, kommer først. Ellers gælder rækkefølgen i TEMAER
    ud.sort(key=lambda t: -((t['modRetning'] == 'værre') + (t['hoejRetning'] == 'værre')))
    afstand = []
    for aid, navn, f, enhed in (('aabninger', 'Store fejl i åbningen', lambda g: tema.store(g, 'åbning'), ''), ('midtspil', 'Store fejl i midtspillet', lambda g: tema.store(g, 'midtspil'), ''),
                                 ('slutspil', 'Store fejl i slutspillet', lambda g: tema.store(g, 'slutspil'), ''), ('hjem', 'Vundne stillinger ført hjem', tema.hjem, '%')):
        op = {'værre': 'bedre', 'bedre': 'værre'} if enhed else {}      # her er et højt tal godt
        v = [forskel(mig, g, f) if g else None for g in (mod, hoej)]
        afstand.append({'id': aid, 'navn': navn, 'enhed': enhed, 'mig': f(mig), 'mod': f(mod), 'hoej': f(hoej) if hoej else None, 'modRetning': op.get(v[0], v[0]), 'hoejRetning': op.get(v[1], v[1])})
    return {'afstand': afstand, 'temaer': ud, 'partier': len(par), 'hoej': {k: niveau[k] for k in ('partier', 'fra', 'til')} if hoej else None}


def tema_stilling(t, p, b, m, e, slut):
    bedst = chess.Move.from_uci(e['bedst'])
    da = lambda x: (lambda s: s if s.startswith('O-O') else s.translate(DK))(b.san(x))
    i = e['ply']
    return {'id': f"{p['id']}:{i}", 'url': p['url'], 'dato': p['slut'], 'hvid': p['hvid'], 'modElo': p['modElo'], 'res': p['res'], 'ply': i, 'nr': i // 2 + 1, 'fen': b.fen(),
            'spillet': da(m), 'bedst': da(bedst), 'uci': [m.uci(), bedst.uci()], 'linje': e['linje'], 'straf': e['straf'], 'tema': t, 'foer': e['foer'], 'efter': e['efter'], 'tab': e['tab'],
            'tid': p['tider'][i // 2] if i // 2 < len(p['tider']) else None, 'forklaring': tema.forklar_tema(t, b, m, e, da(m), da(bedst), slut)}


def byg(partier, bruger, nu, nye_sidst, niveau=None):
    alle = sorted(({**p, 'id': i, 'fejl': [dict(f) for f in p.get('fejl', [])]} for i, p in partier.items()), key=lambda p: -p['slut'])
    brugbare = [p for p in alle if not p.get('kort')]
    sen = brugbare[:SENESTE]
    uge = [p for p in brugbare if p['slut'] > nu - UGE]
    foer = [p for p in brugbare if p['slut'] <= nu - UGE][:SENESTE]
    ud = {'version': 1, 'bruger': bruger, 'opdateret': nu, 'nyeSidst': nye_sidst, 'antalAnalyseret': len(alle)}
    if not sen:
        return {**ud, 'antal': 0}
    stil = {}
    for p in sen:
        p['fens'], p['san'] = spil_igennem(p)
        p.update(maerk(p, p['fens']))
        for f in p['fejl']:
            f['forklaring'] = forklar({**f, 'skyld': skyld(p, f, p['fens'])})

    def ref(p, f):
        k = f"{p['id']}:{f['ply']}"
        stil[k] = {'url': p['url'], 'dato': p['slut'], 'hvid': p['hvid'], 'modElo': p['modElo'], 'res': p['res'],
                   **{x: f[x] for x in ('ply', 'nr', 'fen', 'spillet', 'bedst', 'uci', 'godt', 'linje', 'straf', 'slags', 'motiv', 'foer', 'efter', 'tab', 'fase', 'tid', 'ur', 'forklaring')}, 'aabning': p['aabning'],
                   'foerste': p['san'][:f['ply']] if f['ply'] <= 26 else None}
        return k

    def tal(ps):
        return {'n': len(ps), 'v': sum(p['res'] == 1 for p in ps), 'r': sum(p['res'] == .5 for p in ps), 't': sum(p['res'] == 0 for p in ps),
                'score': round(100 * snit(p['res'] for p in ps)), 'tab': round(snit(sum(f['tab'] for f in p['fejl']) + paa_tid(p) for p in ps), 1),
                'store': round(snit(sum(f['tab'] >= 20 for f in p['fejl']) for p in ps), 2)}

    # ---- Svagheder, dyreste først ----
    svag = []
    for sid, (navn, hvad) in NAVNE.items():
        par = [(p, f) for p in sen for f in p['fejl'] if hoerer_til(sid, p, f)]
        kst = [kost(sid, p) for p in sen]
        n = sum(k > 0 for k in kst)
        if not n:
            continue
        valgt, set_ = [], set()
        for p, f in sorted(par, key=lambda x: -x[1]['tab']):
            if p['id'] not in set_:
                set_.add(p['id'])
                valgt.append(ref(p, f))
            if len(valgt) == 5:
                break
        svag.append({'id': sid, 'navn': navn, 'hvad': hvad, 'kost': round(snit(kst), 1), 'interval': interval(kst), 'partier': n, 'gange': len(par),
                     'sikkerhed': sikkerhed(n), 'grund': sid in SAMLET, 'motiver': Counter(f['motiv'] for _, f in par).most_common(4),
                     'faser': dict(Counter(f['fase'] for _, f in par)), 'fokus': fokus(sid, par), 'eksempler': valgt})
    svag.sort(key=lambda s: -s['kost'])

    # ---- Ugen mod partierne før ----
    u = {'fra': nu - UGE, 'til': nu, **tal(uge), 'svaghed': None}
    if uge:
        rang = []
        for s in svag:
            if not s['grund']:      # fase og tid går på tværs og ville tælle de samme fejl med igen
                continue
            ku, kb = [kost(s['id'], p) for p in uge], [kost(s['id'], p) for p in foer]
            basis = snit(kb) if kb else s['kost']
            # få partier i ugen: træk tallet mod det normale, så ét uheldigt parti ikke bestemmer det hele
            rang.append((round((sum(ku) + 5 * basis) / (len(ku) + 5), 2), s['id'], ku, kb))
        rang.sort(key=lambda x: -x[0])
    if uge and rang:
        _, sid, ku, kb = next((x for x in rang if sum(x[2]) > 0), rang[0])
        par = [(p, f) for p in uge for f in p['fejl'] if hoerer_til(sid, p, f)]
        norm = interval(kb, len(uge)) if len(kb) >= 10 else None
        uk = round(snit(ku), 1)
        if sum(ku) > 0:
            u['svaghed'] = {'id': sid, 'navn': NAVNE[sid][0], 'kost': uk, 'partier': sum(k > 0 for k in ku), 'gange': len(par), 'foer': round(snit(kb), 1) if kb else None, 'nFoer': len(kb),
                        'normal': norm, 'retning': None if not norm else 'bedre' if uk < norm[0] else 'værre' if uk > norm[1] else 'som normalt',
                        'sikkerhed': sikkerhed(sum(k > 0 for k in ku)), 'fokus': fokus(sid, par) if par else next(s['fokus'] for s in svag if s['id'] == sid)}
    u['foer'] = tal(foer) if foer else None
    if uge and len(foer) >= 10:
        lo, hi = interval([sum(f['tab'] for f in p['fejl']) + paa_tid(p) for p in foer], len(uge))
        u['normal'], u['retning'] = [lo, hi], 'bedre' if u['tab'] < lo else 'værre' if u['tab'] > hi else 'som normalt'

    # ---- Vendepunkter i tabte partier ----
    vende = []
    for p in sen:
        if p['res'] == 0 and p.get('vende'):
            w = p['vende']
            f = next((f for f in p['fejl'] if f['ply'] == w['ply']), None)
            vende.append({**w, 'nr': w['ply'] // 2 + 1, 'url': p['url'], 'dato': p['slut'], 'aabning': p['aabning'], 'hvid': p['hvid'], 'hvordan': p['hvordan'],
                          'top': p['top']['v'], 'stilling': ref(p, f) if f else None})

    # ---- Åbninger: stillingen efter træk 12 ----
    grp = defaultdict(list)
    for p in sen:
        if p['v12'] is not None:
            grp[(p['hvid'], familie(p['aabning']))].append(p)
    aabn = sorted(({'hvid': k[0], 'navn': k[1], 'n': len(ps), 'v12': round(snit(p['v12'] for p in ps)), 'interval': [round(x) for x in interval([p['v12'] for p in ps])],
                    'score': round(100 * snit(p['res'] for p in ps)), 'tab': round(snit(sum(f['tab'] for f in p['fejl'] if f['fase'] == 'åbning') for p in ps), 1),
                    'sikkerhed': sikkerhed(len(ps))} for k, ps in grp.items()), key=lambda a: (-a['n'], a['navn']))

    farver = [{'hvid': c, 'n': len(ps), 'v12': round(snit(p['v12'] for p in ps if p['v12'] is not None)), 'score': round(100 * snit(p['res'] for p in ps))}
              for c in (True, False) for ps in [[p for p in sen if p['hvid'] == c]] if ps]

    # ---- Slutspil ----
    # Hvilket slutspil stod på brættet, da fejlen skete?
    ft = defaultdict(lambda: [0, 0.0, set()])
    for p in sen:
        for f in p['fejl']:
            if f['fase'] == 'slutspil':
                t = ft[slutspilstype(f['fen'])]
                t[0] += 1
                t[1] += f['tab']
                t[2].add(p['id'])
    fejltyper = sorted(({'type': k, 'gange': t[0], 'partier': len(t[2]), 'kost': round(t[1] / len(sen), 1), 'sikkerhed': sikkerhed(len(t[2]))} for k, t in ft.items()), key=lambda t: -t['kost'])

    def slut(navn, ps):
        return {'type': navn, 'n': len(ps), 'forventet': round(snit(p['slutspil']['v'] for p in ps)), 'score': round(100 * snit(p['res'] for p in ps)),
                'tab': round(snit(sum(f['tab'] for f in p['fejl'] if f['fase'] == 'slutspil') for p in ps), 1), 'sikkerhed': sikkerhed(len(ps))}
    med = [p for p in sen if p.get('slutspil')]

    # ---- De enkelte åbninger med konkrete eksempler ----
    def udvalg(par, n, pr_parti=1, pr_motiv=99):
        """De dyreste fejl, men højst pr_parti fra samme parti og pr_motiv med samme motiv."""
        ud_, cp, cm = [], Counter(), Counter()
        for p, f in sorted(par, key=lambda x: -x[1]['tab']):
            if len(ud_) < n and cp[p['id']] < pr_parti and cm[f['motiv']] < pr_motiv:
                cp[p['id']] += 1
                cm[f['motiv']] += 1
                ud_.append(ref(p, f))
        return ud_

    for a in aabn:
        ps = [p for p in sen if p['v12'] is not None and p['hvid'] == a['hvid'] and familie(p['aabning']) == a['navn']]
        par = [(p, f) for p in ps for f in p['fejl'] if f['fase'] == 'åbning']
        a.update(fejl=len(par), eksempler=udvalg(par, 5, 2), partier=[p['id'] for p in ps],
                 varianter=Counter(p['aabning'][len(a['navn']):].strip() or 'Hovedvariant' for p in ps).most_common(4))
        # Typisk første fejl: i hvilket træk går det galt?
        foerste = [min(f['nr'] for f in p['fejl']) for p in ps if p['fejl']]
        a['foersteFejl'] = round(median(foerste)) if foerste else None

    # ---- Stillinger, der er kommet mindst 3 gange i åbningen, og hvad der blev spillet ----
    moent = defaultdict(list)
    for p in sen:
        u = p['traek'].split()
        for i in range(2, min(24, len(u))):
            if (i % 2 == 0) == p['hvid']:
                moent[' '.join(p['fens'][i].split()[:4])].append((p, i, u[i], p['san'][i], max(0, p['kurve'][i] - p['kurve'][i + 1])))
    igen = []
    for k, xs in moent.items():
        pr = defaultdict(list)
        for x in xs:
            pr[x[3]].append(x)
        valg = sorted(({'traek': t, 'n': len(v), 'tab': round(snit(x[4] for x in v), 1), 'score': round(100 * snit(x[0]['res'] for x in v)), 'uci': v[0][2]} for t, v in pr.items()), key=lambda v: -v['n'])
        samlet = sum(v['n'] * v['tab'] for v in valg)
        if len(xs) >= 3 and samlet / len(xs) >= 4:
            p, i = xs[0][0], xs[0][1]
            igen.append({'fen': p['fens'][i], 'hvid': p['hvid'], 'ply': i, 'foerste': p['san'][:i], 'n': len(xs), 'tab': round(samlet / len(xs), 1), 'valg': valg[:4], 'samlet': samlet, 'sikkerhed': sikkerhed(len(xs))})
    igen.sort(key=lambda x: -x.pop('samlet'))

    # ---- Faserne side om side. Fejl pr. 100 træk gør dem sammenlignelige ----
    from_fase = Counter()
    for p in sen:
        for i, fen in enumerate(p['fens']):
            if (i % 2 == 0) == p['hvid']:
                from_fase[fase_af(fen, i // 2 + 1)] += 1
    vendefase = Counter(fase_af(p['fens'][min(p['vende']['ply'], len(p['fens']) - 1)], p['vende']['ply'] // 2 + 1) for p in sen if p['res'] == 0 and p.get('vende'))
    faser = []
    for navn in ('åbning', 'midtspil', 'slutspil'):
        par = [(p, f) for p in sen for f in p['fejl'] if f['fase'] == navn]
        n = from_fase[navn]
        faser.append({'navn': navn, 'traek': n, 'fejl': len(par), 'store': sum(f['tab'] >= 20 for _, f in par), 'kost': round(sum(f['tab'] for _, f in par) / len(sen), 1),
                      'pr100': round(100 * sum(f['tab'] for _, f in par) / n) if n else 0, 'fejlPr100': round(100 * len(par) / n, 1) if n else 0, 'vende': vendefase[navn]})

    # ---- Midtspil: hvordan tabes der, og de dyreste eksempler på hver måde ----
    midt = [(p, f) for p in sen for f in p['fejl'] if f['fase'] == 'midtspil']
    midtspil = {'grupper': [], 'motiver': [], 'brikker': [{'brik': BRIK.get(k, k), 'n': n} for k, n in Counter(f['brik'] for _, f in midt).most_common()]}
    for sid in SAMLET:
        par = [x for x in midt if x[1]['slags'] == sid]
        if par:
            midtspil['grupper'].append({'id': sid, 'navn': NAVNE[sid][0], 'hvad': NAVNE[sid][1], 'n': len(par), 'partier': len({p['id'] for p, _ in par}), 'kost': round(sum(f['tab'] for _, f in par) / len(sen), 1),
                                        'sikkerhed': sikkerhed(len({p['id'] for p, _ in par})), 'fokus': fokus(sid, par), 'eksempler': udvalg(par, 6, 1, 3)})
    midtspil['grupper'].sort(key=lambda g: -g['kost'])

    # ---- Slutspil: præcise fejl for hver type ----
    slutfejl = []
    ends = [(p, f) for p in sen for f in p['fejl'] if f['fase'] == 'slutspil']
    for t in {slutspilstype(f['fen']) for _, f in ends}:
        par = [x for x in ends if slutspilstype(x[1]['fen']) == t]
        n = len({p['id'] for p, _ in par})
        slutfejl.append({'type': t, 'n': len(par), 'partier': n, 'kost': round(sum(f['tab'] for _, f in par) / len(sen), 1), 'sikkerhed': sikkerhed(n),
                         'gevinst': sum(f['foer'] >= 70 and f['efter'] < 60 for _, f in par), 'remis': sum(40 <= f['foer'] < 70 and f['efter'] < 30 for _, f in par),
                         'traek': [{'slags': k, 'n': c} for k, c in Counter(slutspilstraek(f) for _, f in par).most_common()], 'eksempler': udvalg(par, 6, 2)})
    slutfejl.sort(key=lambda t: -t['kost'])

    # ---- Tid i kritiske stillinger ----
    krit = [(p, k) for p in sen for k in p['krit'] if k['tid'] is not None]

    def spand(navn, ks):
        ks = list(ks)
        return {'navn': navn, 'n': len(ks), 'partier': len({p['id'] for p, _ in ks}), 'fundet': round(100 * snit(k['tab'] < 5 for _, k in ks)) if ks else None,
                'tab': round(snit(k['tab'] for _, k in ks), 1), 'sikkerhed': sikkerhed(len({p['id'] for p, _ in ks}))}
    graenser = [(0, 5, 'under 5 sek.'), (5, 15, '5-15 sek.'), (15, 40, '15-40 sek.'), (40, 1e9, 'over 40 sek.')]
    urs = [(300, 1e9, 'over 5 min.'), (120, 300, '2-5 min.'), (60, 120, '1-2 min.'), (0, 60, 'under 1 min.')]
    andre = [t for p in sen for t in p['tider'] if t is not None]
    tid = {'kritiske': len(krit), 'fundet': round(100 * snit(k['tab'] < 5 for _, k in krit)) if krit else None,
           'medianKritisk': round(median([k['tid'] for _, k in krit])) if krit else None, 'medianAlle': round(median(andre)) if andre else None,
           'taenk': [spand(n, [(p, k) for p, k in krit if a <= k['tid'] < b]) for a, b, n in graenser],
           'ur': [spand(n, [(p, k) for p, k in krit if a <= k['ur'] < b]) for a, b, n in urs],
           'tabtPaaTid': sum(p['hvordan'] == 'timeout' and p['res'] == 0 for p in sen), 'tabtPaaTidSpilbar': sum(paa_tid(p) > 0 for p in sen),
           'slutUr': round(median([p['slutUr'] for p in sen]))}

    # ---- Vundne stillinger, der ikke blev vundet ----
    v80 = [p for p in sen if p['top']['v'] >= 80]
    smidt = [p for p in v80 if p['res'] < 1]
    vundet = {'n': len(v80), 'smidt': len(smidt), 'tabt': sum(p['res'] == 0 for p in smidt), 'paaTid': sum(p['hvordan'] == 'timeout' for p in smidt),
              'liste': [{'url': p['url'], 'dato': p['slut'], 'top': p['top']['v'], 'nr': p['top']['ply'] // 2 + 1, 'res': p['res'], 'hvordan': p['hvordan'],
                         'stilling': next((ref(p, f) for f in sorted(p['fejl'], key=lambda f: -f['tab']) if f['ply'] >= p['top']['ply']), None)} for p in smidt]}

    # ---- Motiver på tværs ----
    mt = defaultdict(lambda: [0, 0, 0.0, set()])
    for p in sen:
        for f in p['fejl']:
            if f['motiv'] == 'stille træk':
                continue
            m = mt[f['motiv']]
            m[1 if f['slags'] == 'chance' else 0] += 1
            m[2] += f['tab']
            m[3].add(p['id'])
    motiver = sorted(({'navn': k, 'imod': m[0], 'misset': m[1], 'kost': round(m[2] / len(sen), 1), 'partier': len(m[3]), 'sikkerhed': sikkerhed(len(m[3]))} for k, m in mt.items()), key=lambda m: -m['kost'])

    # ---- Fem træningsstillinger: klart bedste træk, de dyreste svagheder først, blandede motiver ----
    plads = {s['id']: i for i, s in enumerate(s for s in svag if s['grund'])}
    kand = [(p, f) for p in sen for f in p['fejl'] if f['slags'] != 'stille' and f['motiv'] != 'stille træk' and f['gab'] >= 12 and f['foer'] >= 25 and f['nr'] >= 6 and f['tab'] >= 15]
    ugeid = {p['id'] for p in uge}
    kand.sort(key=lambda x: -(min(x[1]['tab'], 50) + (12 if x[0]['id'] in ugeid else 0) - 6 * plads.get(x[1]['slags'], 3) + (12 if x[1]['foer'] >= 60 else 5 if x[1]['foer'] >= 45 else 0)))
    traen, brugt, mc, sc = [], set(), Counter(), Counter()
    for loft, sl in ((1, 2), (2, 2), (5, 5)):
        for p, f in kand:
            if len(traen) < 5 and p['id'] not in brugt and mc[f['motiv']] < loft and sc[f['slags']] < sl:
                brugt.add(p['id'])
                mc[f['motiv']] += 1
                sc[f['slags']] += 1
                traen.append(ref(p, f))

    # ---- Overblikket: præcision mod dine modstandere, de seneste partier og næste skridt ----
    praec = []
    for navn in ('alle', 'åbning', 'midtspil', 'slutspil'):
        ps = [p for p in sen if min(p['faseAntal'].get(navn, (0, 0))) >= 3]     # under tre træk siger ikke noget
        if not ps:
            continue
        forskel = [p['praec'][navn][0] - p['praec'][navn][1] for p in ps]
        lo, hi = interval(forskel)
        praec.append({'navn': navn, 'n': len(ps), 'mig': round(snit(p['praec'][navn][0] for p in ps)), 'mod': round(snit(p['praec'][navn][1] for p in ps)), 'interval': [lo, hi],
                      'retning': 'usikker' if len(ps) < 10 else 'over' if lo > 0 else 'under' if hi < 0 else 'niveau', 'sikkerhed': sikkerhed(len(ps))})
    seneste = [{**{k: p[k] for k in ('id', 'slut', 'hvid', 'res', 'hvordan', 'modElo', 'aabning')}, 'praec': p['praec']['alle'], 'store': sum(f['tab'] >= 20 for f in p['fejl'])} for p in sen[:5]]
    naeste = naeste_skridt(sen, ref)
    vej = vejen(sen, ref, niveau)

    return {**ud, 'praecision': praec, 'seneste': seneste, 'naeste': naeste, 'vej': vej, 'antal': len(sen), 'fra': sen[-1]['slut'], 'til': sen[0]['slut'], 'elo': sen[0]['elo'], 'eloFoer': sen[-1]['elo'], 'total': tal(sen), 'uge': u,
            'svagheder': svag, 'vende': vende, 'aabninger': aabn, 'farver': farver,
            'slutspil': {'n': len(med), 'samlet': slut('alle', med) if med else None, 'fejltyper': fejltyper}, 'tid': tid, 'vundet': vundet, 'motiver': motiver,
            'udvikling': [[p['slut'], round(sum(f['tab'] for f in p['fejl']) + paa_tid(p), 1), p['res'], p['url']] for p in reversed(sen)], 'traening': traen, 'faser': faser, 'igen': igen[:8], 'midtspil': midtspil, 'slutfejl': slutfejl, 'stillinger': stil}


def spil(partier):
    """Alle detaljer om de seneste partier til partisiden i appen (data/spil.json)."""
    ud = []
    for i, p in sorted(partier.items(), key=lambda x: -x[1]['slut']):
        if p.get('kort'):
            continue
        fens, san = spil_igennem(p)
        fejl = [{**{k: f[k] for k in ('ply', 'nr', 'spillet', 'bedst', 'uci', 'godt', 'linje', 'straf', 'slags', 'motiv', 'foer', 'efter', 'tab', 'fase', 'tid', 'ur')},
                 'forklaring': forklar({**f, 'skyld': skyld(p, f, fens)})} for f in p['fejl']]
        m = maerk(p, fens)
        ud.append({'id': i, 'praec': m['praec'], 'kl': m['kl'], **{k: p[k] for k in ('url', 'slut', 'hvid', 'res', 'hvordan', 'elo', 'modElo', 'aabning', 'traek', 'kurve', 'tider', 'vende')}, 'san': ' '.join(san), 'fejl': fejl})
        if len(ud) == SENESTE:
            break
    return {'version': 1, 'partier': ud}
