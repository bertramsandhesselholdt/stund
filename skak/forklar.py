"""Forklarer en fejl i ord ud fra stillingen og Stockfishs varianter. Faste regler, ingen AI."""
import chess

from motiver import VAL, materiale

UK, DK = str.maketrans('KDTLS', 'KQRBN'), str.maketrans('KQRBN', 'KDTLS')
NAVN = {chess.PAWN: 'bonde', chess.KNIGHT: 'springer', chess.BISHOP: 'løber', chess.ROOK: 'tårn', chess.QUEEN: 'dronning', chess.KING: 'konge'}
BEST = {chess.PAWN: 'bonden', chess.KNIGHT: 'springeren', chess.BISHOP: 'løberen', chess.ROOK: 'tårnet', chess.QUEEN: 'dronningen', chess.KING: 'kongen'}


def _din(t):
    return ('dit ' if t == chess.ROOK else 'din ') + NAVN[t]


def _en(t):
    return ('et ' if t == chess.ROOK else 'en ') + NAVN[t]


def _og(xs):
    return xs[0] if len(xs) == 1 else ', '.join(xs[:-1]) + ' og ' + xs[-1]


def _traek(b, sans):
    b, ud = b.copy(stack=False), []
    for s in sans:
        m = b.parse_san(s if s.startswith('O-O') else s.translate(UK))
        ud.append(m)
        b.push(m)
    return ud, b


def _rolig(b, traek, farve):
    """Materialet i den sidste stilling, hvor næste træk ikke er et slag."""
    b = b.copy(stack=False)
    bedst = None
    for m in traek:
        if not b.is_capture(m) and not b.is_check():
            bedst = materiale(b, farve)
        b.push(m)
    if not traek or not any(b.is_capture(m) for m in b.legal_moves if m.to_square == traek[-1].to_square):
        bedst = materiale(b, farve)
    return bedst


def vaerdi(n):
    n = abs(n)
    return {1: 'en bonde', 2: 'to bønder', 3: 'en let officer', 4: 'en let officer og en bonde', 5: 'et tårn', 6: 'to lette officerer', 7: 'et tårn og to bønder',
            8: 'næsten en dronning', 9: 'en dronning'}.get(n, 'mere end en dronning')


def _maal(b, felt):
    """Hvad angriber brikken på felt, som gør ondt?"""
    p, ud = b.piece_at(felt), []
    for f in b.attacks(felt):
        q = b.piece_at(f)
        if q and q.color != p.color and q.piece_type != chess.PAWN and (q.piece_type == chess.KING or VAL[q.piece_type] > VAL[p.piece_type] or not b.attackers(q.color, f)):
            ud.append((q.piece_type, f))
    return sorted(ud, key=lambda x: -VAL[x[0]])


def forklar(f):
    """Liste af korte afsnit: hvad der skete, hvorfor, og hvorfor det bedste træk er bedre."""
    b = chess.Board(f['fen'])
    mig = b.turn
    spillet, bedst = chess.Move.from_uci(f['uci'][0]), chess.Move.from_uci(f['uci'][1])
    brik = b.piece_at(spillet.from_square).piece_type
    efter = b.copy(stack=False)
    efter.push(spillet)
    straf, slut = _traek(efter, f['straf'])
    linje, linjeslut = _traek(b, f['linje'])
    ud = []

    # ---- Hvad skete der? ----
    chance = f['slags'] == 'chance'
    if straf and not chance:
        s, san = straf[0], f['straf'][0]
        offer = efter.piece_at(s.to_square)
        nu = efter.copy(stack=False)
        nu.push(s)
        if nu.is_checkmate():
            ud.append(f'{san} er mat.')
        else:
            taget = b.piece_at(spillet.to_square)
            t = (f'Du slår {BEST[taget.piece_type]}, men modstanderen' if taget else 'Modstanderen') + f' svarer {san}'
            if offer:
                fri = not efter.attackers(mig, s.to_square)
                t += f' og slår {_din(offer.piece_type)} på {chess.square_name(s.to_square)}' + (', som ingen dækkede' if fri else '')
                if len(straf) > 1 and straf[1].to_square == s.to_square:
                    t += ', og du slår igen'
            maal = _maal(nu, s.to_square)
            if nu.is_check():
                rest = [_din(p) for p, _ in maal if p != chess.KING]
                t += (', med skak' if offer else ' med skak') + (f', mens {_og(rest)} også er truet' if rest else '')
            elif maal and not offer:
                t += f' og truer {_og([_din(p) + " på " + chess.square_name(q) for p, q in maal[:2]])}'
            ud.append(t + '.')
        if slut.is_checkmate() and len(straf) > 1:
            ud.append(f'Det ender med mat efter {(len(straf) + 1) // 2} træk.')
        elif not nu.is_checkmate():
            start = _start(b, f, bedst, mig)
            r = _rolig(efter, straf, mig)
            if r is not None and r - start <= -1:
                ud.append(f'Regnskabet efter varianten: du mister {vaerdi(r - start)}.')
            elif f['slags'] == 'stille':
                ud.append('Der tabes ikke materiale i varianten, men stillingen bliver klart dårligere.')
    # ---- Hvorfor? ----
    if f['slags'] == 'trussel':
        ud.append('Truslen stod på brættet allerede før dit træk.')
    elif f['slags'] == 'aabnede' and straf:
        ud += _aarsag(b, efter, spillet, straf, brik, mig)
    elif chance and f['gave']:
        ud.append(f'Modstanderens sidste træk var en fejl, og {f["bedst"]} udnyttede den.')

    if chance and straf:
        ud.append(f'Du spillede {f["spillet"]}. Modstanderen svarer {f["straf"][0]}, og chancen er væk.')

    # ---- Hvorfor er det bedste træk bedre? ----
    offer = b.piece_at(bedst.to_square)
    b2 = b.copy(stack=False)
    b2.push(bedst)
    bb = b.piece_at(bedst.from_square).piece_type
    grunde = []
    if b2.is_checkmate():
        grunde.append('er mat')
    else:
        if b.is_castling(bedst):
            grunde.append('bringer kongen i sikkerhed')
        if offer:
            grunde.append(f'slår {BEST[offer.piece_type]} på {chess.square_name(bedst.to_square)}')
        if bedst.promotion:
            grunde.append(f'forvandler bonden til {_en(bedst.promotion)}')
        if b2.is_check():
            grunde.append('giver skak')
        if not offer and not b.is_check() and bb not in (chess.PAWN, chess.KING):
            ang = b.attackers(not mig, bedst.from_square)
            if ang and (not b.attackers(mig, bedst.from_square) or any(VAL[b.piece_at(a).piece_type] < VAL[bb] for a in ang)):
                grunde.append(f'flytter {BEST[bb]} væk fra et felt, hvor den kunne slås' if bb != chess.ROOK else 'flytter tårnet væk fra et felt, hvor det kunne slås')
        if not chance and straf and efter.piece_at(straf[0].to_square) and efter.piece_at(straf[0].to_square).color == mig and straf[0].to_square != spillet.to_square:
            m = straf[0].to_square
            if b2.piece_at(m) and b2.attackers(mig, m) and bedst.to_square in b2.attackers(mig, m) and m != bedst.to_square:
                grunde.append(f'dækker {chess.square_name(m)}')
        maal = [x for x in _maal(b2, bedst.to_square) if x[0] != chess.KING]
        if maal and not (b2.attackers(not mig, bedst.to_square) and not b2.attackers(mig, bedst.to_square)):
            grunde.append('truer ' + _og([BEST[p] + ' på ' + chess.square_name(q) for p, q in maal[:2]]))
    videre = linje_tekst(f['linje'][:5], b)
    t = f'{f["bedst"]} ' + _og(grunde) + '.' if grunde else f'Bedst var {f["bedst"]}' + (f', fx {videre}.' if len(f['linje']) > 1 else '.')
    if linjeslut.is_checkmate() and not b2.is_checkmate():
        t += ' Varianten ender med mat.'
    else:
        start = _start(b, f, bedst, mig)
        r = _rolig(b, linje, mig)
        if r is not None and r - start >= 1:
            t += f' Det vinder {vaerdi(r - start)} i varianten.'
    ud.append(t)
    return ud


def linje_tekst(sans, b):
    ud, nr, hvid = [], b.fullmove_number, b.turn
    for i, s in enumerate(sans):
        ud.append((f'{nr}. ' if hvid else f'{nr}... ' if i == 0 else '') + s)
        nr, hvid = nr + (not hvid), not hvid
    return ' '.join(ud)


def _start(b, f, bedst, mig):
    """Materialet før fejlen. Midt i en afbytning (det bedste træk er et tilbageslag) måles der fra før modstanderens slag."""
    return materiale(b, mig) + f.get('skyld', 0)


def _aarsag(b, efter, spillet, straf, brik, mig):
    fra, til = spillet.from_square, spillet.to_square
    if straf[0].to_square == til:
        n = len(efter.attackers(mig, til))
        return [f'{BEST[brik].capitalize()} flyttede til et felt, hvor {"det" if brik == chess.ROOK else "den"} kan slås' + ('.' if n else ' uden at være dækket.')]
    # felter, som brikken holdt før, og som modstanderen nu slår på
    b2, tabt = efter.copy(stack=False), []
    for i, m in enumerate(straf[:5]):
        if i % 2 == 0 and b2.is_capture(m) and m.to_square in b.attacks(fra) and m.to_square not in efter.attacks(til):
            p = b.piece_at(m.to_square)
            if p and p.color == mig:
                tabt.append((p.piece_type, m.to_square))
        b2.push(m)
    if tabt:
        p, q = tabt[0]
        return [f'{BEST[brik].capitalize()} dækkede {BEST[p]} på {chess.square_name(q)}, før {"det" if brik == chess.ROOK else "den"} flyttede.']
    s = straf[0]
    if fra in chess.SquareSet(chess.between(s.from_square, s.to_square)):
        return [f'Trækket åbnede linjen gennem {chess.square_name(fra)}, og den bruger modstanderen med det samme.']
    if brik != chess.KING and s.to_square in b.attacks(fra) and s.to_square not in efter.attacks(til) and not efter.piece_at(s.to_square):
        return [f'Før trækket holdt {BEST[brik]} øje med {chess.square_name(s.to_square)}. Det felt blev frit.']
    if brik == chess.KING:
        return ['Kongen gik til et felt, hvor den kan angribes.']
    return ['Før dit træk var det svar ikke farligt.']
