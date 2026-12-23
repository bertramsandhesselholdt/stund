"""Finder det taktiske motiv i en variant. Rene regler oven på python-chess, ingen AI."""
import chess

VAL = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9, chess.KING: 100}


def materiale(b, farve):
    """Materiale set fra farve, i bønder."""
    return sum(VAL[p.piece_type] * (1 if p.color == farve else -1) for p in b.piece_map().values() if p.piece_type != chess.KING)


def materiale_efter(b, linje, farve, maks=10):
    """Materialet efter varianten, målt ved den sidste rolige stilling (næste træk er ikke et slag)."""
    b = b.copy(stack=False)
    rolig = None
    for i, m in enumerate(linje[:maks]):
        if not b.is_capture(m) and not b.is_check():
            rolig = materiale(b, farve)
        b.push(m)
    if len(linje) <= maks or rolig is None:
        return materiale(b, farve)
    return rolig


def _uforsvaret(b, felt):
    p = b.piece_at(felt)
    return not b.attackers(p.color, felt)


def _maal(b, fra):
    """Værdifulde mål, som brikken på fra angriber: konge, dyrere brikker og uforsvarede brikker."""
    p = b.piece_at(fra)
    ud = []
    for f in b.attacks(fra):
        q = b.piece_at(f)
        if q and q.color != p.color and q.piece_type != chess.PAWN:
            if q.piece_type == chess.KING or VAL[q.piece_type] > VAL[p.piece_type] or _uforsvaret(b, f):
                ud.append(f)
    return ud


def _glider(p):
    return p.piece_type in (chess.BISHOP, chess.ROOK, chess.QUEEN)


def _spyd(b, fra):
    """Slider angriber en brik, og bag den står en mindre værd eller lige så værdifuld brik."""
    p = b.piece_at(fra)
    if not _glider(p):
        return False
    for f in b.attacks(fra):
        q = b.piece_at(f)
        if not q or q.color == p.color or VAL[q.piece_type] < 5:
            continue
        if q.piece_type != chess.KING and VAL[q.piece_type] <= VAL[p.piece_type]:
            continue
        bag = b.copy(stack=False)
        bag.remove_piece_at(f)
        for g in bag.attacks(fra) & chess.SquareSet(chess.ray(fra, f)):
            r = b.piece_at(g)
            if g != f and not b.attacks(fra) & chess.BB_SQUARES[g] and r and r.color != p.color and r.piece_type != chess.PAWN:
                return True
    return False


def _fanget(b, felt):
    """Brikken på felt (ikke bonde/konge) er truet og har ingen sikre felter."""
    p = b.piece_at(felt)
    if not p or p.piece_type in (chess.PAWN, chess.KING) or b.turn != p.color:
        return False
    for m in b.legal_moves:
        if m.from_square != felt:
            continue
        slag = b.piece_at(m.to_square)
        if slag and VAL[slag.piece_type] >= VAL[p.piece_type]:
            return False
        b.push(m)
        ang = b.attackers(not p.color, m.to_square)
        sikker = not ang or (all(VAL[b.piece_at(a).piece_type] >= VAL[p.piece_type] for a in ang) and b.attackers(p.color, m.to_square))
        b.pop()
        if sikker:
            return False
    return True


def motiv(start, linje, mat=None):
    """Motivet for den side, der er i trækket i start. mat = antal træk til mat, hvis varianten er mat."""
    if not linje:
        return 'ukendt'
    b = start.copy(stack=False)
    os = b.turn
    if mat is not None:
        slut = b.copy(stack=False)
        for m in linje:
            slut.push(m)
        if slut.is_checkmate():
            k = slut.king(not os)
            række = chess.square_rank(k)
            sidste = slut.piece_at(linje[-1].to_square)
            if række in (0, 7) and sidste.piece_type in (chess.ROOK, chess.QUEEN) and chess.square_rank(linje[-1].to_square) == række:
                return 'mat på bagerste række'
        return 'mat' if mat <= 3 else 'kongeangreb'

    foer = materiale(b, os)
    slag_foerst = b.piece_at(linje[0].to_square) if b.is_capture(linje[0]) else None
    if slag_foerst:
        angriber = b.piece_at(linje[0].from_square)
        fri = _uforsvaret(b, linje[0].to_square)
        if slag_foerst.piece_type != chess.PAWN and (fri or VAL[slag_foerst.piece_type] > VAL[angriber.piece_type] + 1):
            # var forsvareren kun på papiret (bundet)?
            return 'hængende brik'

    forsvarere = None
    for i, m in enumerate(linje[:6]):
        if b.turn == os:
            brik = b.piece_at(m.from_square)
            if m.promotion:
                return 'bondeforvandling'
            offer = b.piece_at(m.to_square)
            if offer and any(b.is_pinned(not os, a) for a in b.attackers(not os, m.to_square)):
                return 'binding'
            if offer and forsvarere and m.to_square in forsvarere and offer.piece_type != chess.PAWN:
                return 'fjernet forsvarer'
            fanget_foer = offer and i >= 2 and offer.piece_type != chess.PAWN
            gliderangreb = {s: b.attacks(s) for s in b.pieces(chess.BISHOP, os) | b.pieces(chess.ROOK, os) | b.pieces(chess.QUEEN, os) if s != m.from_square}
            slaget_felt = m.to_square if offer else None
            forsvarede = b.attacks(m.to_square) if offer else None
            b.push(m)
            if i <= 2:
                maal = _maal(b, m.to_square)
                truet_billigt = any(VAL[b.piece_at(a).piece_type] < VAL[brik.piece_type] for a in b.attackers(not os, m.to_square))
                taget = {x.to_square for x in linje[i + 1:i + 6] if x} | {x.from_square for x in linje[i + 1:i + 2]}
                if len(maal) >= 2 and not truet_billigt and any(f in taget for f in maal):
                    return 'gaffel'
                for s, a in gliderangreb.items():
                    for f in b.attacks(s) - a:
                        q = b.piece_at(f)
                        if q and q.color != os and (q.piece_type == chess.KING or VAL[q.piece_type] > VAL[b.piece_at(s).piece_type] or (_uforsvaret(b, f) and q.piece_type != chess.PAWN)):
                            if q.piece_type == chess.KING or f in taget:
                                return 'afdækker'
                if _spyd(b, m.to_square):
                    return 'spyd'
                for f in b.attacks(m.to_square):
                    if b.is_pinned(not os, f) and _glider(b.piece_at(m.to_square)) and f in taget and b.piece_at(f) and b.piece_at(f).piece_type != chess.PAWN:
                        return 'binding'
                for f in b.attacks(m.to_square):
                    q = b.piece_at(f)
                    if q and q.color != os and VAL[q.piece_type] >= 3 and f in taget and not b.is_check() and _fanget(b, f):
                        return 'fanget brik'
            if slaget_felt is not None and i + 1 < len(linje) and linje[i + 1].to_square == slaget_felt:
                forsvarere = {f for f in forsvarede}
        else:
            b.push(m)
    efter = materiale_efter(start, linje, os)
    if slag_foerst and slag_foerst.piece_type == chess.PAWN and efter - foer <= 2:
        return 'løs bonde'
    if efter - foer >= 1:
        return 'flertrækskombination'
    return 'stille træk'
