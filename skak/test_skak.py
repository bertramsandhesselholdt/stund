"""Kør: python -m unittest discover -s skak   (kræver stockfish og requirements.txt)"""
import json, os, sys, tempfile, threading, unittest
from http.server import BaseHTTPRequestHandler, HTTPServer

import chess

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import analyse, rapport, tema
from motiver import motiv

# Sort sætter dronningen i slag, hvid (testbruger) overser det og bliver senere sat mat.
PGN = '''[Event "Live Chess"]
[White "Testbruger"]
[Black "Modspiller"]
[Result "0-1"]
[ECO "C50"]
[ECOUrl "https://www.chess.com/openings/Italian-Game-Giuoco-Piano-Game-4.c3-Nf6"]
[TimeControl "600"]

1. e4 {[%clk 0:09:58]} 1... e5 {[%clk 0:09:58]} 2. Nf3 {[%clk 0:09:55]} 2... Nc6 {[%clk 0:09:55]} 3. Bc4 {[%clk 0:09:50]} 3... Qg5 {[%clk 0:09:40]} 4. O-O {[%clk 0:09:48]} 4... Qg6 {[%clk 0:09:30]} 5. h3 {[%clk 0:09:40]} 5... d6 {[%clk 0:09:20]} 6. Nh4 {[%clk 0:09:30]} 6... Qg3 {[%clk 0:09:00]} 7. a3 {[%clk 0:09:28]} 7... Bxh3 {[%clk 0:08:50]} 8. a4 {[%clk 0:09:26]} 8... Qxg2# {[%clk 0:08:45]} 0-1
'''


def parti(i, slut, tc='600', farve='white'):
    mig, mod = {'username': 'Testbruger', 'rating': 1500, 'result': 'checkmated'}, {'username': 'Modspiller', 'rating': 1510, 'result': 'win'}
    return {'uuid': f'id-{i}', 'url': f'https://www.chess.com/game/live/{i}', 'time_control': tc, 'rules': 'chess', 'rated': True, 'end_time': slut, 'pgn': PGN, 'white': mig, 'black': mod}


class Falsk(BaseHTTPRequestHandler):
    partier, nede, kald = [], False, []

    def do_GET(self):
        self.kald.append(self.path)
        if self.nede:
            self.send_response(404)
            self.end_headers()
            return
        d = {'archives': ['https://api.chess.com/pub/player/testbruger/games/2026/12']} if self.path.endswith('archives') else {'games': self.partier}
        self.send_response(200)
        self.end_headers()
        self.wfile.write(json.dumps(d).encode())

    def log_message(self, *a):
        pass


class Hele(unittest.TestCase):
    def setUp(self):
        self.srv = HTTPServer(('127.0.0.1', 0), Falsk)
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.dir = tempfile.TemporaryDirectory()
        Falsk.nede = False

    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()
        self.dir.cleanup()

    def koer(self):
        return analyse.main(['--bruger', 'testbruger', '--ud', self.dir.name, '--api', f'http://127.0.0.1:{self.srv.server_port}', '--hurtig', '20000', '--dyb', '60000', '--antal', '2'])

    def fil(self, n):
        with open(os.path.join(self.dir.name, n), encoding='utf-8') as f:
            return f.read()

    def test_forloeb(self):
        t = 1798000000 // 86400 * 86400
        Falsk.partier = [parti(1, t), parti(2, t + 100), parti(3, t + 200), parti(4, t + 300, '180')]
        self.assertEqual(self.koer(), 0)
        kendte = json.loads(self.fil('partier.json'))
        self.assertEqual(set(kendte), {'id-2', 'id-3'})             # de 2 seneste 10-minutters, ikke blitz
        r = json.loads(self.fil('skak.json'))
        self.assertEqual((r['antal'], r['total']['t'], r['nyeSidst']), (2, 2, 2))
        self.assertNotIn('Modspiller', self.fil('partier.json') + self.fil('skak.json'))
        f = kendte['id-3']['fejl']
        self.assertTrue(any(x['nr'] == 4 and x['slags'] == 'chance' and x['bedst'] == 'Sxg5' and x['motiv'] == 'hængende brik' for x in f), f)
        self.assertEqual(kendte['id-3']['vende']['type'], 'træk')

        Falsk.partier = Falsk.partier[1:] + [parti(5, t + 4000)]    # kun det nye tæller med
        self.assertEqual(self.koer(), 0)
        self.assertEqual(set(json.loads(self.fil('partier.json'))) - {'id-1'}, {'id-2', 'id-3', 'id-5'})
        n = json.loads(self.fil('skak.json'))['antal']
        o = json.loads(self.fil('skak.json'))
        self.assertTrue(o['naeste']['titel'] and o['praecision'] and len(o['seneste']) == n)
        g = json.loads(self.fil('spil.json'))['partier'][0]
        self.assertEqual(len(g['kl']), len(g['traek'].split()))
        self.assertEqual(self.koer(), 0)                             # samme partier igen
        r = json.loads(self.fil('skak.json'))
        self.assertEqual((r['antal'], r['nyeSidst']), (n, 0))

        foer = self.fil('partier.json'), self.fil('skak.json')
        Falsk.nede = True
        self.assertEqual(self.koer(), 2)                             # Chess.com nede: alt gammelt er urørt
        self.assertEqual((self.fil('partier.json'), self.fil('skak.json')), foer)


class Motiver(unittest.TestCase):
    def tjek(self, fen, traek, forventet, mat=None):
        b = chess.Board(fen)
        l, c = [], b.copy()
        for s in traek.split():
            l.append(c.push_san(s))
        self.assertEqual(motiv(b, l, mat), forventet)

    def test_motiver(self):
        self.tjek('4k3/8/8/3r4/8/8/8/3RK3 w - - 0 1', 'Rxd5', 'hængende brik')
        self.tjek('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'Nc7+ Kd7 Nxa8', 'gaffel')
        self.tjek('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', 'Ra8#', 'mat på bagerste række', 1)
        self.tjek('q3k3/8/8/8/8/8/4K3/7B w - - 0 1', 'Bxa8', 'hængende brik')
        self.tjek('4q3/8/4k3/8/8/8/K7/R7 w - - 0 1', 'Re1+ Kd7 Rxe8', 'spyd')
        self.tjek('8/P3k3/8/8/8/8/8/4K3 w - - 0 1', 'a8=Q', 'bondeforvandling')


class Overblik(unittest.TestCase):
    def test_praecision(self):
        self.assertEqual(rapport.praecision([0, 0, 0]), 100)
        self.assertIsNone(rapport.praecision([]))
        self.assertGreater(rapport.praecision([1, 2, 3]), rapport.praecision([1, 2, 40]))

    def test_maerkater(self):
        # Hvid spiller e4, d4, Dh5. Kurven er set fra mig (hvid)
        p = {'hvid': True, 'traek': 'e2e4 e7e5 d2d4 a7a6 d1h5 b8c6', 'kurve': [50, 50, 53, 50, 72, 40, 41], 'fejl': [{'ply': 4, 'tab': 32}]}
        fens, _ = rapport.spil_igennem(p)
        m = rapport.maerk(p, fens)
        self.assertEqual(m['kl'], '011440')
        self.assertEqual(m['faseAntal']['alle'], [3, 3])
        self.assertEqual(rapport.maerk({**p, 'fejl': []}, fens)['kl'][4], '2')      # ikke bekræftet af den dybe analyse


class Temaer(unittest.TestCase):
    def tema(self, fen, spillet, bedst, linje=(), straf=(), slut=False):
        b = chess.Board(fen)
        return tema.tema(b, b.parse_san(spillet), {'bedst': b.parse_san(bedst).uci(), 'linje': [bedst, *linje], 'straf': list(straf)}, slut, lambda s: s)

    def test_brud(self):
        b = chess.Board('4k3/8/4p3/3p4/8/2P5/8/4K3 w - - 0 10')
        self.assertTrue(tema.er_brud(b, chess.Move.from_uci('c3c4')))
        b = chess.Board('4k3/8/4p3/8/8/2P5/8/4K3 w - - 0 10')
        self.assertFalse(tema.er_brud(b, chess.Move.from_uci('c3c4')))      # angriber ingen bonde

    def test_temaer(self):
        fen = 'rnbqr1k1/ppp1ppbp/3p1np1/6B1/3PP3/2N2N1P/PPP1BPP1/R2QK2R b KQ - 8 7'
        self.assertEqual(self.tema(fen, 'Nbd7', 'd5'), 'misset')
        self.assertEqual(self.tema(fen, 'd5', 'Nbd7'), 'brud')
        self.assertEqual(self.tema(fen, 'a6', 'Nbd7'), 'bondetraek')
        self.assertEqual(self.tema('8/5k2/8/4p3/8/4P1P1/8/R5K1 w - - 0 40', 'Ra2', 'Kf2', slut=True), 'konge')
        # Svaret slår en officer et andet sted: det er taktik og ikke et tema
        self.assertIsNone(self.tema('4k3/8/8/8/1b6/2N5/P6P/4K3 w - - 0 20', 'h3', 'Kd2', straf=['Bxc3+']))


class Navne(unittest.TestCase):
    def test_familie(self):
        self.assertEqual(rapport.familie('Sicilian Defense Bowdler Attack'), 'Sicilian Defense')
        self.assertEqual(analyse.aabningsnavn({'ECOUrl': 'https://www.chess.com/openings/Italian-Game-Two-Knights-Defense-4.d3-Bc5'}), 'Italian Game Two Knights Defense')
        self.assertEqual(analyse.dansk('Nxe5'), 'Sxe5')
        self.assertEqual(analyse.dansk('O-O+'), 'O-O+')


if __name__ == '__main__':
    unittest.main()
