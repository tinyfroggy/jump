# Searches a cell layout (1 cell ~ one screen) for the 24 rooms so that every listed path is a
# shared wall between the two rooms, nothing overlaps, and directional hints hold.
# Output: JSON {room: [x, y, w, h]} used to author the room geometry. Deterministic per seed.
import random, json, sys
SIZES = {  # allowed (w, h) per room, in cells
 'A1':[(1,1),(2,1)],'A2':[(2,1),(3,1)],'A3':[(1,2)],'A4':[(1,1),(2,1)],'A5':[(2,1),(1,1)],'A6':[(2,1),(3,1),(4,1)],
 'A7':[(1,2)],'A8':[(2,1),(3,1)],
 'B1':[(1,2),(1,3),(1,4),(2,1),(2,2)],'B2':[(2,1),(1,1),(1,2)],'B3':[(1,1),(2,1),(1,2)],'B4':[(1,2),(1,3),(1,4)],'B5':[(1,2),(2,1),(2,2),(1,3),(3,1),(1,4)],
 'B6':[(2,1),(2,2)],'B7':[(1,2),(2,1)],'B8':[(2,1),(3,1),(1,2),(1,3),(4,1)],
 'C1':[(1,1),(2,1),(1,2)],'C2':[(1,1),(2,1),(1,2)],'C3':[(1,2)],'C4':[(2,1),(1,1),(1,2)],'C5':[(1,1),(2,1),(1,2),(2,2)],'C6':[(2,1),(1,1)],
 'C7':[(1,1),(1,2)],'C8':[(2,1),(2,2)],
}
EDGES = [('A1','A2'),('A2','A3'),('A3','A4'),('A4','A7'),('A3','A5'),('A5','A7'),('A2','A6'),('A6','A5'),('A6','A8'),
 ('A4','C1'),('A7','B1'),('A2','B5'),
 ('B1','B2'),('B2','B4'),('B4','B5'),('B2','B3'),('B3','B4'),('B4','B6'),('B4','B7'),('B7','B8'),('B5','B8'),('B8','B1'),('B8','C5'),('B3','C3'),
 ('C1','C2'),('C2','C3'),('C3','C4'),('C4','C5'),('C5','C7'),('C7','C8'),('C5','C6'),('C6','C7'),('C1','C4'),('C2','C7')]
# (a, b, rel): b must be directly above a (shared horizontal wall, b on top)
ABOVE = [('A2','B5'),('A4','C1'),('C1','C4'),('A6','A8')]  # A8 below A6 -> written as (A6 above?) fixed below
ABOVE = [('A2','B5'),('A8','A6')]
LIFT = ('A7','C7')  # C7 straight above A7 (x overlap), cells between are a shaft (must stay empty)
ROOMS = list(SIZES)
W, H = 16, 14

def adj(a, b):  # shared wall length in cells
    ax, ay, aw, ah = a; bx, by, bw, bh = b
    if ax + aw == bx or bx + bw == ax:
        return max(0, min(ay + ah, by + bh) - max(ay, by))
    if ay + ah == by or by + bh == ay:
        return max(0, min(ax + aw, bx + bw) - max(ax, bx))
    return 0

def above(lo, hi):  # hi sits on top of lo
    return hi[1] + hi[3] == lo[1] and min(lo[0] + lo[2], hi[0] + hi[2]) - max(lo[0], hi[0]) > 0

def overlap(a, b):
    return max(0, min(a[0]+a[2], b[0]+b[2]) - max(a[0], b[0])) * max(0, min(a[1]+a[3], b[1]+b[3]) - max(a[1], b[1]))

def cost(P):
    c = 0
    for i, a in enumerate(ROOMS):
        for b in ROOMS[i+1:]:
            c += 10 * overlap(P[a], P[b])
    for a, b in EDGES:
        if adj(P[a], P[b]) == 0: c += 6
    for lo, hi in ABOVE:
        if not above(P[lo], P[hi]): c += 3
    a7, c7 = P['A7'], P['C7']
    if not (c7[1] + c7[3] <= a7[1] and min(a7[0]+a7[2], c7[0]+c7[2]) - max(a7[0], c7[0]) > 0): c += 6
    else:
        col = max(a7[0], c7[0])
        for y in range(c7[1] + c7[3], a7[1]):
            for r in ROOMS:
                if overlap(P[r], (col, y, 1, 1)): c += 4
    # districts: A low, C and B above; keep compact
    for r in ROOMS:
        x, y, w, h = P[r]
        if x < 0 or y < 0 or x + w > W or y + h > H: c += 20
        if r[0] == 'A' and y + h < 7: c += 1
    if P['A1'][0] != 0: c += 1
    return c

def rand_room(r):
    w, h = random.choice(SIZES[r])
    return (random.randint(0, W - w), random.randint(0, H - h), w, h)

def solve(seed, iters=1500000):
    random.seed(seed)
    P = {r: rand_room(r) for r in ROOMS}
    cur = cost(P); best = (cur, dict(P)); T = 3.0
    for it in range(iters):
        r = random.choice(ROOMS); old = P[r]
        m = random.random()
        if m < 0.6:
            x, y, w, h = old; P[r] = (x + random.randint(-1, 1), y + random.randint(-1, 1), w, h)
        elif m < 0.8:
            x, y, _, _ = old; w, h = random.choice(SIZES[r]); P[r] = (x, y, w, h)
        else:
            P[r] = rand_room(r)
        new = cost(P)
        if new <= cur or random.random() < pow(2.718, (cur - new) / T):
            cur = new
            if cur < best[0]: best = (cur, dict(P))
            if cur == 0: break
        else:
            P[r] = old
        T = max(0.05, 3.0 * (1 - it / iters))
    return best

for seed in range(int(sys.argv[1]), int(sys.argv[1]) + 6):
    c, P = solve(seed)
    print('seed', seed, 'cost', c, file=sys.stderr)
    if c == 0:
        print(json.dumps({'seed': seed, 'rooms': P}))
        grid = [['..' for _ in range(W)] for _ in range(H)]
        for r, (x, y, w, h) in P.items():
            for yy in range(y, y + h):
                for xx in range(x, x + w): grid[yy][xx] = r
        print('\n'.join(' '.join(row) for row in grid), file=sys.stderr)
        break
