#!/usr/bin/env python3
"""Henter 10-minutters partier fra Chess.com, analyserer nye partier med Stockfish og skriver data/skak.json.

  python skak/analyse.py --bruger NAVN [--antal 100] [--ud data]

data/partier.json  ét kort pr. analyseret parti. Partiets id er nøglen, så intet tælles to gange.
data/skak.json     den færdige rapport, som appen læser.
data/spil.json     alle træk og fejl i de seneste 100 partier til partisiden i appen.

Går hentningen galt, stopper scriptet med fejlkode, og filerne bliver liggende urørt.
"""
import argparse, io, json, math, os, re, shutil, sys, time, urllib.error, urllib.request
from concurrent.futures import ProcessPoolExecutor, as_completed
from datetime import datetime, timezone

import chess, chess.engine, chess.pgn

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from motiver import materiale, materiale_efter, motiv
from forklar import DK
import rapport
import tema

API = 'https://api.chess.com'
VERSION = 1              # hæves, når analysen ændres så gamle partier skal regnes om
HURTIG = 100_000         # knudepunkter pr. stilling i den hurtige gennemgang
DYB = 1_000_000          # knudepunkter i kritiske stillinger
FEJL = 10                # tabt vinderchance i procentpoint, før et træk tæller som fejl


# ---------- Chess.com ----------
class HentFejl(Exception):
    pass


def hent(url, forsoeg=4):
    for i in range(forsoeg):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'jarvis-skakanalyse/1.0', 'Accept': 'application/json'})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504) or i == forsoeg - 1:
                raise HentFejl(f'{url} svarede {e.code}') from e
        except (OSError, ValueError) as e:
            if i == forsoeg - 1:
                raise HentFejl(f'{url}: {e}') from e
        time.sleep(3 * 2 ** i)


def parti_id(g):
    return str(g.get('uuid') or g['url'].rstrip('/').split('/')[-1])


def hent_partier(api, bruger, antal, kendte):
    """De seneste `antal` 10-minutters partier, ældste først. Efter første kørsel: alle nye siden det nyeste kendte."""
    arkiver = hent(f'{api}/pub/player/{bruger.lower()}/games/archives').get('archives')
    if not isinstance(arkiver, list):
        raise HentFejl('Chess.com sendte ingen liste over måneder')
    nyeste = max((p['slut'] for p in kendte.values()), default=0)
    fundet = {}
    for url in reversed(arkiver):
        maaned = tuple(int(x) for x in url.rstrip('/').split('/')[-2:])
        graense = datetime.fromtimestamp(nyeste, timezone.utc) if nyeste else None
        if graense and maaned < (graense.year, graense.month):
            break
        # Brug kun månedens sti, så scriptet altid spørger den samme vært
        svar = hent(f'{api}/pub/player/{bruger.lower()}/games/{maaned[0]}/{maaned[1]:02d}')
        if not isinstance(svar.get('games'), list):
            raise HentFejl(f'Chess.com sendte ingen partier for {maaned}')
        for g in svar['games']:
            if g.get('time_control') == '600' and g.get('rules') == 'chess' and g.get('pgn') and g.get('end_time'):
                fundet[parti_id(g)] = g
        if not nyeste and len(fundet) >= antal:
            break
    ud = sorted(fundet.values(), key=lambda g: -g['end_time'])
    if not nyeste:
        ud = ud[:antal]
    # Ældste først: afbrydes kørslen, mangler kun nyere partier, og dem finder næste kørsel selv
    return [g for g in reversed(ud) if parti_id(g) not in kendte and g['end_time'] >= nyeste - 86400 * 2]


def efterfyld(api, bruger, kendte):
    """Ældre analyser mangler listen over træk. Den hentes uden at analysere partierne igen."""
    mangler = {i for i, p in kendte.items() if 'traek' not in p}
    for aar, md in sorted({datetime.fromtimestamp(kendte[i]['slut'], timezone.utc).timetuple()[:2] for i in mangler}):
        for g in hent(f'{api}/pub/player/{bruger.lower()}/games/{aar}/{md:02d}').get('games', []):
            if parti_id(g) in mangler:
                kendte[parti_id(g)]['traek'] = ' '.join(m.uci() for m in chess.pgn.read_game(io.StringIO(g['pgn'])).mainline_moves())
    if any('traek' not in p for p in kendte.values()):
        raise HentFejl('Trækkene til nogle af de gamle partier kunne ikke findes')


# ---------- Vurderinger ----------
def vc(score):
    """Vinderchance 0-100 ud fra en score set fra den, vi måler for (samme kurve som Lichess)."""
    if score.is_mate():
        return 100.0 if score.mate() > 0 or score == chess.engine.MateGiven else 0.0
    cp = max(-1500, min(1500, score.score()))
    return 100 / (1 + math.exp(-0.00368208 * cp))


def fase(b, traek):
    tunge = sum(1 for p in b.piece_map().values() if p.piece_type not in (chess.PAWN, chess.KING))
    if tunge <= 6:
        return 'slutspil'
    return 'åbning' if traek <= 12 else 'midtspil'


def dansk(san):
    return san if san.startswith('O-O') else san.translate(DK)


def linje_san(b, linje, n=8):
    b, ud = b.copy(stack=False), []
    for m in linje[:n]:
        ud.append(dansk(b.san(m)))
        b.push(m)
    return ud


def aabningsnavn(h):
    m = re.search(r'/openings/([^?#]+)', h.get('ECOUrl', ''))
    if not m:
        return h.get('ECO', 'Ukendt')
    navn = re.split(r'[-.]*\d+\.', m.group(1))[0]     # fjern trækrækken til sidst
    return navn.replace('-', ' ').strip() or h.get('ECO', 'Ukendt')


def udfald(g, farve):
    mig, mod = (g['white'], g['black']) if farve else (g['black'], g['white'])
    if mig['result'] == 'win':
        return 1, mod['result']
    if mod['result'] == 'win':
        return 0, mig['result']
    return .5, mig['result']


def saet(motor, b, knuder, multipv=1, traek=None, spil=None):
    kw = {'root_moves': traek} if traek else {}
    r = motor.analyse(b, chess.engine.Limit(nodes=knuder), multipv=multipv, game=spil, **kw)
    return r if isinstance(r, list) else [r]


def analyser(g, bruger, hurtig=HURTIG, dyb=DYB):
    spil = chess.pgn.read_game(io.StringIO(g['pgn']))
    if spil is None:
        raise ValueError('PGN kan ikke læses')
    farve = g['white']['username'].lower() == bruger.lower()
    if not farve and g['black']['username'].lower() != bruger.lower():
        raise ValueError('Brugeren er ikke med i partiet')
    mig, mod = (g['white'], g['black']) if farve else (g['black'], g['white'])
    res, hvordan = udfald(g, farve)
    knuder = list(spil.mainline())
    ud = {'v': VERSION, 'url': g['url'], 'slut': g['end_time'], 'hvid': farve, 'res': res, 'hvordan': hvordan, 'rated': bool(g.get('rated')),
          'elo': mig['rating'], 'modElo': mod['rating'], 'aabning': aabningsnavn(spil.headers), 'eco': spil.headers.get('ECO', ''), 'traek': ' '.join(k.move.uci() for k in knuder)}
    if len(knuder) < 10:                 # afbrudt med det samme: husk id'et, men brug ikke partiet i tallene
        return {**ud, 'kort': True}

    sti = shutil.which('stockfish') or '/usr/games/stockfish'
    with chess.engine.SimpleEngine.popen_uci(sti, timeout=30) as motor:
        motor.configure({'Threads': 1, 'Hash': 128})
        # 1. Hurtig gennemgang af alle stillinger. To varianter i mine, så vi ser, hvor der kun var ét godt træk.
        brt = [spil.board()] + [k.board() for k in knuder]
        kurve, info = [], []
        for b in brt:
            if b.is_game_over():
                t = b.outcome().winner
                kurve.append(50.0 if t is None else 100.0 if t == farve else 0.0)
                info.append(None)
                continue
            r = saet(motor, b, hurtig * (1.6 if b.turn == farve else 1), 2 if b.turn == farve else 1, spil=1)
            kurve.append(vc(r[0]['score'].pov(farve)))
            info.append(r)

        ur, tider = 600.0, []
        fejl, krit = [], []
        for i, k in enumerate(knuder):
            b = brt[i]
            if b.turn != farve:
                continue
            c = k.clock()
            brugt = max(0.0, ur - c) if c is not None else None
            foer_ur, ur = ur, c if c is not None else ur
            tider.append(None if brugt is None else round(brugt, 1))
            r, nr, tab = info[i], b.fullmove_number, max(0.0, kurve[i] - kurve[i + 1])
            sidst = b.peek() if b.move_stack else None
            forrige = brt[i - 1] if i else None
            slog = bool(sidst and forrige.is_capture(sidst))
            gab = kurve[i] - vc(r[1]['score'].pov(farve)) if len(r) > 1 else 0
            tilbageslag = slog and r[0]['pv'][0].to_square == sidst.to_square
            kritisk = gab >= 10 and not tilbageslag and 8 <= kurve[i] and b.legal_moves.count() > 2
            if not kritisk and tab < 7:
                continue

            # 2. Dyb analyse. Det spillede træk måles med samme dybde, så forskellen er reel.
            d = saet(motor, b, dyb, 3, spil=2)
            wb = vc(d[0]['score'].pov(farve))
            p = next((x for x in d if x['pv'][0] == k.move), None) or saet(motor, b, dyb // 2, 1, [k.move], spil=2)[0]
            wp = vc(p['score'].pov(farve))
            tab = max(0.0, wb - wp)
            gab = wb - vc(d[1]['score'].pov(farve)) if len(d) > 1 else 0
            f = fase(b, nr)
            faelles = {'ply': i, 'nr': nr, 'tab': round(tab, 1), 'foer': round(wb, 1), 'fase': f, 'tid': None if brugt is None else round(brugt, 1), 'ur': round(foer_ur)}
            if gab >= 10 and kritisk:
                krit.append({x: faelles[x] for x in ('ply', 'tab', 'tid', 'ur', 'fase')})
            if tab < FEJL:
                continue
            fejl.append({**faelles, **beskriv(motor, b, k.move, d, p, farve, kurve, i, slog, sidst, forrige, dyb), 'gab': round(gab, 1), 'efter': round(wp, 1)})
            # kurven skal vise den dybe vurdering
            kurve[i], kurve[i + 1] = wb, wp

        k100 = [round(x) for x in kurve]
        ud['tema'] = tema.find(motor, ud['traek'].split(), k100, saet, vc, linje_san, dyb // 2)
        ud['slutspil'] = next(({'ply': i, 'type': rapport.slutspilstype(b.fen()), 'v': round(kurve[i])} for i, b in enumerate(brt) if fase(b, 99) == 'slutspil'), None)

    top = max(range(len(kurve)), key=lambda i: kurve[i])
    ud.update({'plies': len(knuder), 'kurve': [round(x) for x in kurve], 'tider': tider, 'slutUr': round(ur), 'fejl': fejl, 'krit': krit,
               'v12': round(kurve[24], 1) if len(kurve) > 24 else None, 'top': {'ply': top, 'v': round(kurve[top])}})
    ud['vende'] = vendepunkt(ud) if res == 0 else None
    return ud


def temaer_for(i, p, knuder):
    """De stille fejl i et parti, der blev analyseret, før temaerne fandtes."""
    with chess.engine.SimpleEngine.popen_uci(shutil.which('stockfish') or '/usr/games/stockfish', timeout=30) as motor:
        motor.configure({'Threads': 1, 'Hash': 128})
        return i, tema.find(motor, p['traek'].split(), p['kurve'], saet, vc, linje_san, knuder)


def beskriv(motor, b, spillet, d, p, farve, kurve, i, slog, sidst, forrige, dyb):
    """Hvilken slags fejl er det, og hvilket motiv ligger bag?"""
    bedst, straf = d[0]['pv'], p['pv'][1:]
    efter = b.copy(stack=False)
    efter.push(spillet)
    start = materiale(b, farve)
    if slog and bedst[0].to_square == sidst.to_square:
        start = materiale(forrige, farve)          # midt i en afbytning: mål fra før modstanderens slag
    m_bedst, m_straf = materiale_efter(b, bedst, farve), materiale_efter(b, p['pv'], farve)
    mat_mig, mat_mod = d[0]['score'].pov(farve).mate(), p['score'].pov(farve).mate()
    wb, wp = vc(d[0]['score'].pov(farve)), vc(p['score'].pov(farve))
    foraerende = i > 0 and wb - kurve[i - 1] >= 10    # modstanderen har lige lavet en fejl
    taber = (mat_mod is not None and mat_mod < 0) or (m_straf <= start - 1 and m_straf <= m_bedst - 1)
    vinder = (mat_mig is not None and mat_mig > 0) or m_bedst >= start + 1
    trussel = False
    if (foraerende and wp >= kurve[i - 1] - 5 and vinder) or (vinder and not taber):
        slags = 'chance'
        mo = motiv(b, bedst, mat_mig if mat_mig and mat_mig > 0 else None)
    elif taber:
        # Lå truslen der allerede? Lad modstanderen trække to gange i træk og se, om det samme slag virker.
        if not b.is_check():
            nul = b.copy(stack=False)
            nul.turn, nul.ep_square = not b.turn, None
            if nul.is_valid() and not nul.is_game_over():
                n = saet(motor, nul, dyb // 4)[0]
                wn = vc(n['score'].pov(farve))
                # samme slag: et af modstanderens to første træk går igen (rækkefølgen kan være byttet om)
                slag = {m.to_square for m in straf[:3:2] if efter.piece_at(m.to_square) or m == straf[0]}
                if n.get('pv') and wb - wn >= 12 and any(m.to_square in slag for m in n['pv'][:3:2]):
                    trussel = True
        slags = 'trussel' if trussel else 'aabnede'
        mo = motiv(efter, straf, -mat_mod if mat_mod is not None and mat_mod < 0 else None)
    else:
        slags, mo = 'stille', 'stille træk'
    godt = [x['pv'][0].uci() for x in d if wb - vc(x['score'].pov(farve)) < 3]
    return {'fen': b.fen(), 'spillet': dansk(b.san(spillet)), 'bedst': dansk(b.san(bedst[0])), 'uci': [spillet.uci(), bedst[0].uci()], 'godt': godt,
            'linje': linje_san(b, bedst), 'straf': linje_san(efter, straf, 6), 'slags': slags, 'motiv': mo,
            'brik': dansk(b.piece_at(spillet.from_square).symbol().upper()), 'strafbrik': dansk(efter.piece_at(straf[0].from_square).symbol().upper()) if straf else '',
            'gave': bool(foraerende)}


def vendepunkt(p):
    """Trækket, hvor partiet gik tabt: sidste gang min vinderchance faldt fra mindst 40 til under 40."""
    v = p['kurve']
    if p['hvordan'] == 'timeout' and v[-1] >= 40:
        return {'type': 'tid', 'ply': len(v) - 1, 'foer': v[-1], 'efter': 0}
    mine = [i for i in range(len(v) - 1) if (i % 2 == 0) == p['hvid']]
    kryds = [i for i in mine if v[i] >= 40 > v[i + 1]]
    i = kryds[-1] if kryds else max(mine, key=lambda i: v[i] - v[i + 1])
    f = next((f for f in p['fejl'] if f['ply'] == i), None)
    if not f:   # gled langsomt ud: peg på den dyreste fejl op til krydset
        foer = [f for f in p['fejl'] if f['ply'] <= i + 8]
        if not foer:
            return {'type': 'gradvis', 'ply': i, 'foer': v[i], 'efter': v[i + 1]}
        f = max(foer, key=lambda f: f['tab'])
        return {'type': 'gradvis', 'ply': f['ply'], 'foer': round(f['foer']), 'efter': round(f['efter'])}
    return {'type': 'træk', 'ply': i, 'foer': round(f['foer']), 'efter': round(f['efter'])}


# ---------- Filer ----------
def laes(sti, ellers):
    try:
        with open(sti, encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        return ellers


def gem(sti, data):
    tmp = sti + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    os.replace(tmp, sti)


def main(argv=None):
    a = argparse.ArgumentParser()
    a.add_argument('--bruger', required=True)
    a.add_argument('--antal', type=int, default=100, help='antal partier i første kørsel')
    a.add_argument('--ud', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data'))
    a.add_argument('--api', default=API)
    a.add_argument('--kerner', type=int, default=os.cpu_count() or 2)
    a.add_argument('--hurtig', type=int, default=HURTIG)
    a.add_argument('--dyb', type=int, default=DYB)
    a.add_argument('--kun-rapport', action='store_true', help='regn rapporten om uden at hente eller analysere')
    o = a.parse_args(argv)
    if not re.fullmatch(r'[A-Za-z0-9_-]{2,30}', o.bruger):
        a.error('ugyldigt brugernavn')
    os.makedirs(o.ud, exist_ok=True)
    f_partier, f_rapport = os.path.join(o.ud, 'partier.json'), os.path.join(o.ud, 'skak.json')
    kendte = laes(f_partier, {})
    gammel = laes(f_rapport, {})
    if not o.kun_rapport:
        try:
            nye = hent_partier(o.api, o.bruger, o.antal, kendte)
            efterfyld(o.api, o.bruger, kendte)
        except HentFejl as e:
            print(f'::error::Chess.com kunne ikke hentes. De gamle resultater er beholdt. {e}', file=sys.stderr)
            return 2
        print(f'{len(nye)} nye partier', flush=True)
        t0, fejlede, sidst_gemt = time.time(), 0, time.time()
        with ProcessPoolExecutor(o.kerner) as pulje:
            jobs = {pulje.submit(analyser, g, o.bruger, o.hurtig, o.dyb): g for g in nye}
            for n, j in enumerate(as_completed(jobs), 1):
                g = jobs[j]
                try:
                    kendte[parti_id(g)] = j.result()
                except Exception as e:           # ét dårligt parti må ikke vælte resten. Det prøves igen næste gang.
                    fejlede += 1
                    print(f'::warning::Sprang et parti over: {g["url"]} ({type(e).__name__}: {e})', file=sys.stderr)
                if n % 10 == 0 or n == len(nye):
                    print(f'{n}/{len(nye)} efter {time.time() - t0:.0f} s', flush=True)
                if time.time() - sidst_gemt > 60:
                    gem(f_partier, kendte)       # en afbrudt kørsel kan fortsætte, hvor den slap
                    sidst_gemt = time.time()
        if nye and fejlede == len(nye):
            print('::error::Ingen partier kunne analyseres. De gamle resultater er beholdt.', file=sys.stderr)
            return 3
        uden = [(i, p) for i, p in kendte.items() if 'tema' not in p and not p.get('kort')]
        if uden:
            with ProcessPoolExecutor(o.kerner) as pulje:
                for j in as_completed([pulje.submit(temaer_for, i, p, o.dyb // 2) for i, p in uden]):
                    i, t = j.result()
                    kendte[i]['tema'] = t
        gem(f_partier, kendte)
        antal_nye = len(nye) - fejlede
    else:
        antal_nye = gammel.get('nyeSidst', 0)
    nu = gammel.get('opdateret') if o.kun_rapport and gammel.get('opdateret') else int(time.time())
    ny, spil = rapport.byg(kendte, o.bruger, nu, antal_nye, laes(os.path.join(o.ud, 'niveau1700.json'), None)), rapport.spil(kendte)
    gem(os.path.join(o.ud, 'spil.json'), spil)
    gem(f_rapport, ny)
    print('Rapporten er skrevet')
    return 0


if __name__ == '__main__':
    sys.exit(main())
