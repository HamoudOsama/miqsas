"""يولّد أيقونة مقصاص: القاف من خط ليالي، ونقطتاها حلقتا المقص.

build/icon.svg (شبكة 64) وbuild/icon-small.svg (شبكة 16) وicon.png وicon.ico ونسخة الواجهة.
يحتاج: pip install fonttools pillow
"""
from pathlib import Path
from fontTools.pens.recordingPen import RecordingPen
from fontTools.ttLib import TTFont
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / 'src/renderer/src/assets'
U = 26  # بكسل خط ليالي
EVERGREEN, TEAL, GRID = (0, 38, 38), (14, 71, 73), (22, 88, 88)
CAYENNE, LINEN = (229, 88, 18), (239, 231, 218)


def qaf():
    """خلايا جسم القاف دون نقطتيها"""
    f = TTFont(ASSETS / 'fonts/layali-pixel.ttf')
    pen = RecordingPen()
    f.getGlyphSet()[f.getBestCmap()[ord('ق')]].draw(pen)
    contours, cur = [], []
    for op, args in pen.value:
        if op in ('moveTo', 'lineTo'):
            cur.append(args[0])
        else:
            contours.append(cur)
            cur = []
    contours.remove(max(contours, key=lambda c: min(y for _, y in c)))  # النقطتان
    x0 = min(x for c in contours for x, _ in c)
    y1 = max(y for c in contours for _, y in c)

    def inside(c, x, y):
        r = False
        for (a, b), (p, q) in zip(c, c[1:] + c[:1]):
            if (b > y) != (q > y) and x < (p - a) * (y - b) / (q - b) + a:
                r = not r
        return r

    return {(x, y) for y in range(40) for x in range(60)
            if sum(inside(c, x0 + (x + .5) * U, y1 - (y + .5) * U) for c in contours) % 2}


SCISSORS = '''
...####.........####...
..######.......######..
.###..###.....###..###.
.##....##.....##....##.
.##....##.....##....##.
.###..###.....###..###.
..#######.....#######..
...#######...#######...
......####...####......
.......####.####.......
........#######........
.........#####.........
.........##w##.........
.........#####.........
........###.###........
.......###...###.......
......###.....###......
.....###.......###.....
.....##.........##.....'''.split()

SMALL = '''
.tttttttttttttt.
ttttttt.ooo.ooo.
ttttttt.o.o.o.o.
ttttttt.ooo.ooo.
tttttttttoo.oott
ttttttttttoootttt
tttttttttttottttt
ttttttttttwwwwtt
tttttttttwwwwwwt
tttttttttwwttwwt
twttttttttwwwwwt
twwtttttttttwwwt
twwwttttttwwwwtt
ttwwwwwwwwwwwttt
ttttwwwwwwwttttt
.tttttttttttttt.'''.split()


def large():
    n = 64
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    p = im.load()
    for y in range(n):
        for x in range(n):
            a, b = min(x, n - 1 - x), min(y, n - 1 - y)
            if not ((a < 2 and b < 8) or (b < 2 and a < 8) or (a < 4 and b < 4)):
                p[x, y] = (TEAL if x % 8 and y % 8 else GRID) + (255,)
    cells = {(x + 5, y + 25) for x, y in qaf()}
    for dx, dy, color in ((2, 3, EVERGREEN), (0, 0, LINEN)):
        for x, y in cells:
            if x + dx < n and y + dy < n and p[x + dx, y + dy][3]:
                p[x + dx, y + dy] = color + (255,)
    art = [(x + 36, y + 5, c) for y, r in enumerate(SCISSORS) for x, c in enumerate(r) if c != '.']
    for x, y, _ in art:
        for a in (x - 1, x, x + 1):
            for b in (y - 1, y, y + 1):
                if p[a, b][:3] == LINEN:
                    p[a, b] = EVERGREEN + (255,)
    for x, y, c in art:
        p[x, y] = (LINEN if c == 'w' else CAYENNE) + (255,)
    return im


def small():
    im = Image.new('RGBA', (16, 16), (0, 0, 0, 0))
    colors = {'t': TEAL, 'o': CAYENNE, 'w': LINEN}
    for y, row in enumerate(SMALL):
        for x, c in enumerate(row[:16]):
            corner = x in (0, 15) and y in (0, 15)
            if not corner:
                im.putpixel((x, y), colors.get(c, TEAL) + (255,))
    return im


def svg(im):
    n, p, out = im.width, im.load(), []
    for y in range(n):
        x = 0
        while x < n:
            k = x
            while k < n and p[k, y] == p[x, y]:
                k += 1
            if p[x, y][3]:
                out.append('<path fill="#%02x%02x%02x" d="M%d %dh%dv1h-%dz"/>' % (*p[x, y][:3], x, y, k - x, k - x))
            x = k
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {n} {n}" shape-rendering="crispEdges">'
            + ''.join(out) + '</svg>\n')


big, tiny = large(), small()
(ROOT / 'build/icon.svg').write_text(svg(big))
(ASSETS / 'icon.svg').write_text(svg(tiny))  # تظهر بمقاس 32
(ROOT / 'build/icon-small.svg').write_text(svg(tiny))
big.resize((512, 512), Image.NEAREST).save(ROOT / 'build/icon.png')


def at(s):
    src = tiny if s < 64 else big
    if s % src.width == 0:
        return src.resize((s, s), Image.NEAREST)
    # مقاسات لا تقبل القسمة: تكبير حاد ثم تنعيم
    return src.resize((src.width * 15, src.width * 15), Image.NEAREST).resize((s, s), Image.BOX)


sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256]
frames = [at(s) for s in sizes]
frames[-1].save(ROOT / 'build/icon.ico', sizes=[(s, s) for s in sizes], append_images=frames[:-1])
