"""Finder de stille fejl: træk, der koster 6 procentpoint eller mere, for både dig og modstanderen.

Den almindelige analyse går kun i dybden ved dine egne fejl på 10 point og derover. Dårlige bondebrud og afbytninger
koster ofte mindre, og de siger først noget, når man kan se, om modstanderne på samme niveau gør det lige så tit.
"""
import chess

NAER, GRAENSE, KNUDER = 5, 6, 500_000


def find(motor, traek, kurve, saet, vc, linje_san, knuder=KNUDER):
    """traek: liste af uci. Kurven er set fra den, vi analyserer for, så modstanderens tab er en stigning."""
    b, ud = chess.Board(), []
    for i, u in enumerate(traek):
        m = chess.Move.from_uci(u)
        if abs(kurve[i] - kurve[i + 1]) >= NAER and b.legal_moves.count() > 1:
            r = saet(motor, b, knuder, 1, spil=3)[0]
            if r['pv'][0] != m:
                p = saet(motor, b, knuder // 2, 1, [m], spil=3)[0]
                foer, efter = vc(r['score'].pov(b.turn)), vc(p['score'].pov(b.turn))
                if foer - efter >= GRAENSE:
                    n = b.copy(stack=False)
                    n.push(m)
                    ud.append({'ply': i, 'tab': round(foer - efter, 1), 'foer': round(foer), 'efter': round(efter), 'bedst': r['pv'][0].uci(),
                               'linje': linje_san(b, r['pv'], 8), 'straf': linje_san(n, p['pv'][1:], 6)})
        b.push(m)
    return ud


# ---------- Temaer: hvad handler den stille fejl om? Faste regler, ingen motor ----------
VAERDI = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9, chess.KING: 0}


def er_brud(b, m):
    """Et bondebrud: bonden går frem uden at slå og angriber en af modstanderens bønder."""
    p = b.piece_at(m.from_square)
    if not p or p.piece_type != chess.PAWN or b.is_capture(m) or m.promotion:
        return False
    n = b.copy(stack=False)
    n.push(m)
    return any((q := n.piece_at(f)) and q.piece_type == chess.PAWN and q.color != p.color for f in n.attacks(m.to_square))


def er_afbytning(b, m):
    """Lige bytte: bonde for bonde, let officer for let officer, tårn for tårn eller dronning for dronning."""
    p, q = b.piece_at(m.from_square), b.piece_at(m.to_square)
    return bool(p and q and VAERDI[p.piece_type] == VAERDI[q.piece_type] and b.attackers(q.color, m.to_square))


def _mat(b, farve):
    return sum(VAERDI[p.piece_type] * (1 if p.color == farve else -1) for p in b.piece_map().values())


def _slutmat(b, sans, farve, tolk):
    """Materialet sidst i varianten, målt hvor næste træk ikke er et slag."""
    b = b.copy(stack=False)
    v = _mat(b, farve)
    for s in sans:
        m = b.parse_san(tolk(s))
        if not b.is_capture(m):
            v = _mat(b, farve)
        b.push(m)
    if sans and not any(b.is_capture(m) for m in b.legal_moves if m.to_square == b.peek().to_square):
        v = _mat(b, farve)
    return v


def tema(b, m, e, slutspil, tolk):
    """Temaet for ét dyrt træk, eller None når det er ren taktik eller ikke passer i et tema."""
    mig, bedst = b.turn, chess.Move.from_uci(e['bedst'])
    if b.is_check() or any('#' in s for s in e['linje'] + e['straf']) or (b.move_stack and bedst.to_square == b.peek().to_square and b.is_capture(bedst)):
        return None
    start = _mat(b, mig)
    n = b.copy(stack=False)
    n.push(m)
    vundet, tabt = _slutmat(b, e['linje'], mig, tolk) - start, start - _slutmat(n, e['straf'], mig, tolk)
    # Taktik står andre steder i rapporten: et materialegevinst på vej, en skak, eller et svar, der bare slår noget et andet sted
    if e['straf']:
        s = n.parse_san(tolk(e['straf'][0]))
        offer = n.piece_at(s.to_square)
        if s.to_square != m.to_square and (n.gives_check(s) or (offer and offer.piece_type != chess.PAWN)):
            return None
    if b.gives_check(bedst) or (b.piece_at(bedst.to_square) and VAERDI[b.piece_at(bedst.to_square).piece_type] > 1 and not er_afbytning(b, bedst)):
        return None
    if vundet >= (2 if er_brud(b, bedst) else 1) or tabt >= 3:            # en officer vundet eller tabt: det er taktik, og den står andre steder i rapporten
        return None
    p, q = b.piece_at(m.from_square).piece_type, b.piece_at(bedst.from_square).piece_type
    tidligt = b.fullmove_number < 5
    if er_brud(b, m) and not tidligt:
        return 'brud'
    if er_brud(b, bedst) and not tidligt:
        return 'misset'
    if er_afbytning(b, m):
        if b.is_capture(bedst) and not er_afbytning(b, bedst):
            return None
        return 'spaending' if p == chess.PAWN else 'afbytning'
    if slutspil and q == chess.KING and p != chess.KING and tabt < 1:
        return 'konge'
    if p == chess.PAWN and not b.is_capture(m) and not tidligt:
        return 'bondetraek'
    bag = chess.square_rank(bedst.from_square) == (0 if mig else 7)
    if not slutspil and tabt < 1 and p != chess.PAWN and not b.is_capture(m) and not b.is_capture(bedst) and m.from_square != bedst.from_square and bag and q in (chess.KNIGHT, chess.BISHOP, chess.ROOK, chess.QUEEN):
        return 'passiv'
    return None


# ---------- Forklaring i ord ----------
NAVN = {chess.PAWN: 'bonde', chess.KNIGHT: 'springer', chess.BISHOP: 'løber', chess.ROOK: 'tårn', chess.QUEEN: 'dronning', chess.KING: 'konge'}
BEST = {chess.KNIGHT: 'Springeren', chess.BISHOP: 'Løberen', chess.ROOK: 'Tårnet', chess.QUEEN: 'Dronningen'}


def _hjemme(b, mig):
    """Lette officerer, der stadig står på deres startfelt."""
    r = 0 if mig else 7
    return sum(1 for f, t in ((1, chess.KNIGHT), (6, chess.KNIGHT), (2, chess.BISHOP), (5, chess.BISHOP)) if b.piece_at(chess.square(f, r)) == chess.Piece(t, mig))


def _konge_i_midten(b, farve):
    k = b.king(farve)
    return chess.square_file(k) in (3, 4) and chess.square_rank(k) == (0 if farve else 7)


def _foran_kongen(b, felt, mig):
    k = b.king(mig)
    return not _konge_i_midten(b, mig) and chess.square_rank(k) in ((0, 1) if mig else (6, 7)) and abs(chess.square_file(felt) - chess.square_file(k)) <= 1 and abs(chess.square_rank(felt) - chess.square_rank(k)) <= 2


def _isoleret(b, felt, mig):
    return not any(abs(chess.square_file(f) - chess.square_file(felt)) == 1 for f in b.pieces(chess.PAWN, mig))


def _maal(b, m):
    n = b.copy(stack=False)
    n.push(m)
    return [chess.square_name(f) for f in n.attacks(m.to_square) if n.piece_at(f) and n.piece_at(f).piece_type == chess.PAWN and n.piece_at(f).color != b.turn]


def _fordi(b, m, slutspil):
    """Hvad det bedste træk gør, når det kan siges sikkert ud fra stillingen."""
    mig, p = b.turn, b.piece_at(m.from_square).piece_type
    n = b.copy(stack=False)
    n.push(m)
    if b.is_castling(m):
        return 'som får kongen i sikkerhed og tårnet med i spillet'
    if er_brud(b, m):
        return f'et bondebrud, der angriber bonden på {" og ".join(_maal(b, m))}'
    vigtigt = [f for f in n.attacks(m.to_square) if (q := n.piece_at(f)) and q.color != mig and q.piece_type not in (chess.KING, chess.PAWN) and (VAERDI[q.piece_type] > VAERDI[p] or not n.attackers(not mig, f))]
    if vigtigt and p != chess.KING:
        q = n.piece_at(vigtigt[0]).piece_type
        return f'der angriber {"tårnet" if q == chess.ROOK else BEST[q].lower()} på {chess.square_name(vigtigt[0])}'
    if p in (chess.ROOK, chess.QUEEN) and chess.square_file(m.from_square) != chess.square_file(m.to_square) and not any(chess.square_file(f) == chess.square_file(m.to_square) for f in b.pieces(chess.PAWN, mig)):
        return f'der tager {chess.square_name(m.to_square)[0]}-linjen, hvor du ingen bønder har'
    if p in (chess.KNIGHT, chess.BISHOP) and chess.square_rank(m.from_square) == (0 if mig else 7) and not slutspil:
        return 'der får en brik med i spillet'
    if p == chess.KING and slutspil:
        return 'der aktiverer kongen'
    return None


def forklar_tema(t, b, m, e, san_m, san_bedst, slutspil):
    mig, ud = b.turn, []
    bedst = chess.Move.from_uci(e['bedst'])
    n = b.copy(stack=False)
    n.push(m)
    til, felt = m.to_square, chess.square_name(m.to_square)
    svar = f' Modstanderen svarer {e["straf"][0]}.' if e['straf'] else ''
    if t == 'brud':
        ud.append(f'{san_m} angriber bonden på {" og ".join(_maal(b, m))}, men bruddet kommer på det forkerte tidspunkt.{svar}')
        stoette, angreb = len(n.attackers(mig, til)), len(n.attackers(not mig, til))
        if angreb > stoette:
            ud.append(f'Feltet {felt} er angrebet {angreb} {"gang" if angreb == 1 else "gange"} og støttet {stoette or "ingen"} {"gang" if stoette == 1 else "gange"}, så bruddet var ikke forberedt.')
        if not slutspil and _konge_i_midten(b, mig) and chess.square_file(til) in (2, 3, 4, 5):
            ud.append('Din konge står stadig i midten, når linjerne åbner sig.')
        elif not slutspil and _foran_kongen(b, m.from_square, mig):
            ud.append('Bonden stod foran din egen konge, så bruddet åbner også vejen til den.')
        if not slutspil and _hjemme(b, mig) >= 2:
            ud.append(f'Du havde {_hjemme(b, mig)} lette officerer hjemme. Få dem ud først.')
    elif t == 'misset':
        ud.append(f'Her var bruddet {san_bedst} stærkest. Det angriber bonden på {" og ".join(_maal(b, bedst))} og åbner stillingen.')
        if not slutspil and _konge_i_midten(b, not mig):
            ud.append('Modstanderens konge stod stadig i midten. Så er det tid til at åbne linjer.')
        bag = [f for f in b.pieces(chess.ROOK, mig) | b.pieces(chess.QUEEN, mig) if chess.square_file(f) == chess.square_file(bedst.from_square)]
        if bag:
            p = b.piece_at(bag[0]).piece_type
            ud.append(f'{BEST[p]} på {chess.square_name(bag[0])} stod allerede bag bonden, klar til at bruge linjen.')
    elif t == 'bondetraek':
        ud.append(f'{san_m} kan ikke tages tilbage, og her hjalp det ikke stillingen.{svar}')
        if not slutspil and _foran_kongen(b, m.from_square, mig):
            ud.append('Trækket løsner bønderne foran din egen konge.')
        if _isoleret(n, til, mig):
            ud.append(f'Bonden på {felt} har ingen bonde ved siden af sig, så dine brikker må selv dække den.')
        if not slutspil and _hjemme(b, mig) >= 2:
            ud.append(f'Du havde {_hjemme(b, mig)} lette officerer hjemme, og de skulle ud først.')
    elif t == 'spaending':
        ud.append(f'{san_m} løser spændingen mellem bønderne for tidligt.{svar}')
        if any(chess.square_file(f) == chess.square_file(m.from_square) for f in n.pieces(chess.ROOK, not mig)):
            ud.append(f'Du åbner {chess.square_name(m.from_square)[0]}-linjen, hvor modstanderen har et tårn.')
    elif t == 'afbytning':
        ud.append(f'{san_m} bytter lige over, men byttet hjælper modstanderen mest.{svar}')
        a = len(b.attacks(m.from_square))
        c = len(b.attacks(til))
        if a > c + 2:
            ud.append(f'Din brik dækkede {a} felter, modstanderens kun {c}. Du byttede en god brik for en dårlig.')
    elif t == 'passiv':
        p = b.piece_at(bedst.from_square).piece_type
        ud.append(f'{BEST[p]} på {chess.square_name(bedst.from_square)} stod stadig på bagerste række. {san_bedst} fik {"det" if p == chess.ROOK else "den"} med i spillet.{svar}')
        if p == chess.ROOK and not any(chess.square_file(f) == chess.square_file(bedst.to_square) for f in b.pieces(chess.PAWN, mig)):
            ud.append(f'{chess.square_name(bedst.to_square)[0]}-linjen havde ingen af dine bønder, så dér hører tårnet til.')
    elif t == 'konge':
        ud.append(f'I slutspillet er kongen en stærk brik. {san_bedst} var bedre end {san_m}.{svar}')
        midt = lambda f: max(abs(chess.square_file(f) - 3.5), abs(chess.square_rank(f) - 3.5))
        if midt(bedst.to_square) < midt(bedst.from_square):
            ud.append('Trækket fører kongen mod midten.')
    fordi = _fordi(b, bedst, slutspil)
    ud.append(f'Bedst var {san_bedst}{", " + fordi if fordi else ""}.' if t in ('brud', 'bondetraek', 'spaending', 'afbytning') else f'Du spillede {san_m}.')
    return ud


# ---------- Samling til rapporten ----------
# Rådene bygger på kilderne i KILDER. Teksterne er vores egne.
TEMAER = [
    ('brud', ('brud', 'misset'), 'Bondebrud på det rigtige tidspunkt', 'Et bondebrud er en bonde, der går frem og angriber modstanderens bønder. Det er sådan, du åbner linjer til dine tårne og løbere. For tidligt åbner du for modstanderen, og for sent bliver du klemt inde.',
     ['Er dine brikker klar til at bruge linjerne, der åbner sig? Stil helst et tårn bag bonden først.', 'Tæl angribere og forsvarere på feltet, og regn slagene ud, før du skubber.', 'Vent, hvis din konge står i midten. Skynd dig, hvis det er modstanderens.']),
    ('bonde', ('bondetraek',), 'Bondetræk, du ikke kan tage tilbage', 'En bonde går aldrig baglæns. Hvert bondetræk efterlader felter, du ikke længere kan dække med en bonde, og det mærkes mest foran din egen konge.',
     ['Spørg: Hvilke felter slipper bonden, og kan modstanderen stille en springer der?', 'Skub ikke bønderne foran din konge, medmindre du angriber eller skal.', 'Er du i tvivl, så flyt en brik i stedet. Den kan komme tilbage.']),
    ('byt', ('spaending', 'afbytning'), 'Afbytninger, der hjælper modstanderen', 'Når du bytter eller slår en bonde, bestemmer du, hvad der bliver tilbage på brættet. Kig på brikkerne, der bliver, og ikke på dem, der forsvinder.',
     ['Bytter du din dårligste brik eller din bedste?', 'Behold spændingen mellem bønderne, så længe et slag kun hjælper modstanderen.', 'Foran med materiale: byt brikker, ikke bønder.']),
    ('passiv', ('passiv',), 'Brikker, der bliver hjemme', 'Du flytter en brik, der allerede gør nytte, mens et tårn eller en let officer stadig står på bagerste række.',
     ['Find din dårligste brik, og spørg, hvor den helst vil stå.', 'Sæt tårnene på åbne linjer eller bag den bonde, du vil bryde med.', 'Begynd først angrebet, når alle er med.']),
    ('konge', ('konge',), 'Kongen med i slutspillet', 'Når dronningerne og de fleste officerer er væk, er kongen en angriber. Den skal mod midten eller stoppe modstanderens fribønder.',
     ['Gå mod midten, så snart matfaren er væk.', 'Har modstanderen en fribonde, så er det kongens opgave at stoppe den.', 'Spørg før hvert bondetræk, om kongen kan forbedres først.']),
]


MIN_PLIES = 26      # samme grænse som partierne på 1700, så hurtigt opgivne partier ikke skævvrider sammenligningen


def optael(par, fase_af, tolk):
    """par: (parti, liste fra find). Giver for hvert parti {True: egne tal, False: modstanderens} og alle dyre træk med tema.

    Kun træk i åbne stillinger (15-85 % vinderchance) tælles i sammenligningen. I en afgjort stilling kan man næsten ikke tabe noget."""
    pr_parti, traek = [], []
    for p, liste in par:
        b, e, k = chess.Board(), {x['ply']: x for x in liste}, p['kurve']
        s = {c: {'traek': {}, 'store': {}, 'brud': 0, 'daarlige': 0, 'tema': {}, 'res': p['res'] if c else 1 - p['res'], 'top': max(k) if c else 100 - min(k)} for c in (True, False)}
        for i, u in enumerate(p['traek'].split()):
            m, mig = chess.Move.from_uci(u), (i % 2 == 0) == p['hvid']
            x, f = s[mig], fase_af(b.fen(), b.fullmove_number)
            aaben = 15 <= (k[i] if mig else 100 - k[i]) <= 85
            t = tema(b, m, e[i], f == 'slutspil', tolk) if i in e else None
            if aaben:
                x['traek'][f] = x['traek'].get(f, 0) + 1
                if b.fullmove_number >= 5 and er_brud(b, m):
                    x['brud'] += 1
                    x['daarlige'] += t == 'brud'
                if i in e and e[i]['tab'] >= 20:
                    x['store'][f] = x['store'].get(f, 0) + 1
                if t:
                    x['tema'][t] = x['tema'].get(t, 0) + 1
            if t and mig:
                traek.append((t, p, b.copy(stack=False), m, e[i], f == 'slutspil'))
            b.push(m)
        if len(p['traek'].split()) >= MIN_PLIES:
            pr_parti.append(s)
    return pr_parti, traek


def rate(sider, slags):
    """Dyre træk af den slags pr. 100 træk i åbne stillinger."""
    n = sum(sum(s['traek'].values()) for s in sider)
    return round(100 * sum(s['tema'].get(t, 0) for s in sider for t in slags) / n, 1) if n else 0


def store(sider, fase):
    """Store fejl (mindst 20 point) pr. 100 træk i fasen."""
    n = sum(s['traek'].get(fase, 0) for s in sider)
    return round(100 * sum(s['store'].get(fase, 0) for s in sider) / n, 1) if n else 0


def hjem(sider):
    """Hvor mange procent af partierne med mindst 80 % vinderchance undervejs, der blev vundet."""
    v = [s['res'] == 1 for s in sider if s['top'] >= 80]
    return round(100 * sum(v) / len(v)) if v else 0
