// gpt 6.2 astra · 自包含的中国象棋引擎，Xiangqi Arena Bot API v1。
// Internal ranks run from Red's home rank (0) towards Black's (9).
const K = 1, A = 2, E = 3, H = 4, R = 5, C = 6, P = 7, WALL = 16;
const CHARS = '.KAEHRCP.kaehrcp';
const START = 'rheakaehr.........' + '.c.....c.' + 'p.p.p.p.p' +
    '..................' + 'P.P.P.P.P' + '.C.....C.' + '.........' + 'RHEAKAEHR';
const MAX_PLY = 96, STRIDE = 160, MATE = 30000, WIN = 29500, INF = 31000;
const STOP = {};
const ORTHO = [-16, 16, -1, 1];
const DIAG = [-17, -15, 15, 17];
const HORSE = [-33, -31, -18, -14, 14, 18, 31, 33];
const LEG = [-16, -16, -1, 1, -1, 1, 16, 16];
const SLOT_START = [0, 0, 1, 3, 5, 7, 9, 11];
const VALUE = [0, 15000, 205, 210, 435, 975, 462, 100];
const PHASE = [0, 0, 0, 0, 2, 4, 2, 0]; // full board = 32
const MG = [0, 0, 202, 211, 426, 970, 461, 96];
const EG = [0, 0, 215, 207, 457, 995, 411, 113];
const ZERO_TARGETS = new Uint8Array(0);

function square(file, rank) { return (rank + 3) * 16 + file + 3; }
function fileOf(sq) { return (sq & 15) - 3; }
function rankOf(sq) { return (sq >> 4) - 3; }
function fromAPI(i) { return square(i % 9, 9 - ((i / 9) | 0)); }
function encode(move) { return (fromAPI(move.from) << 8) | fromAPI(move.to); }
function sideOf(pc) { return pc >> 3; }
function lowBitIndex(bits) { return 31 - Math.clz32(bits & -bits); }
function palace(file, rank) { return file >= 3 && file <= 5 && rank >= 0 && rank <= 2; }

// Hand-written opening lines in UCCI coordinates. Each position is matched on
// all 90 squares. Mirrored lines and transposed move orders share the same book.
const OPENINGS = [
    'h2e2 h9g7 h0g2 i9h9 i0h0 b9c7 b0c2 c6c5 g3g4 c9e7',
    'h2e2 h9g7 h0g2 b9c7 i0h0 i9h9 b0c2 c6c5 g3g4',
    'h2e2 b9c7 h0g2 h9g7 i0h0 i9h9 b0c2 c6c5',
    'h2e2 h9g7 h0g2 g6g5 i0h0 b9c7 b0c2 i9h9 c3c4',
    'h2e2 h9g7 h0g2 b7e7 i0h0 b9c7 b0c2 i9h9',
    'h2e2 h9g7 g3g4 b9c7 h0g2 i9h9 i0h0',
    'h2e2 h9g7 b0c2 b9c7 h0g2 i9h9 i0h0',
    'h2e2 h9g7 b2b6 i9h9 h0g2 b9c7',
    'h2e2 h9g7 c3c4 i9h9 h0g2 b9c7 i0h0',
    'h2e2 h9g7 e3e4 b9c7 h0g2 i9h9',
    'h2e2 h7e7 h0g2 h9g7 i0h0 i9h9 b0c2',
    'h2e2 b7e7 h0g2 b9c7 i0h0 h9g7 b0c2',
    'h2e2 b9c7 h0g2 a9b9 i0h0 h9g7 b0c2',
    'h2e2 h9i7 h0g2 b9c7 i0h0 c6c5 b0c2',
    'h2e2 c9e7 h0g2 h9g7 i0h0 b9c7 b0c2',
    'h2e2 g6g5 h0g2 h9g7 i0h0 b9c7 b0c2',
    'c3c4 b7c7 h2e2 h9g7 h0g2 i9h9 i0h0',
    'c3c4 c6c5 h0g2 h9g7 b0c2 b9c7',
    'c3c4 h9g7 h0g2 c6c5 b0c2 b9c7',
    'c3c4 c9e7 h0g2 h9g7 b0c2',
    'h0g2 c6c5 c3c4 h9g7 b0c2 b9c7',
    'h0g2 h9g7 c3c4 c6c5 b0c2',
    'c0e2 c6c5 h0g2 h9g7 c3c4 b9c7',
    'h2f2 c6c5 h0g2 h9g7 c3c4',
    'b2d2 g6g5 b0c2 b9c7 g3g4',
    'b2b6 h9g7 h0g2 i9h9 c3c4'
];
function bookPoint(str, offset, mirror) {
    const file = str.charCodeAt(offset) - 97;
    return (9 - (str.charCodeAt(offset + 1) - 48)) * 9 + (mirror ? 8 - file : file);
}
function opening(position) {
    const n = position.history.length;
    if (n >= 10 || (position.turn === 'black') !== !!(n & 1)) return null;
    const target = position.board.map(pc => pc || '.').join('');
    for (const line of OPENINGS) {
        if (line.length < 5 * n + 4) continue;
        for (let mirror = 0; mirror <= 1; mirror++) {
            const board = START.split('');
            for (let i = 0; i < n; i++) {
                const src = bookPoint(line, i * 5, mirror);
                const dst = bookPoint(line, i * 5 + 2, mirror);
                board[dst] = board[src];
                board[src] = '.';
            }
            if (board.join('') !== target) continue;
            const src = bookPoint(line, n * 5, mirror);
            const dst = bookPoint(line, n * 5 + 2, mirror);
            const match = position.legalMoves.find(m => m.from === src && m.to === dst);
            if (match) return match;
        }
    }
    return null;
}

// These tables are built only for positions that actually need a search.
let geometry;
function tables() {
    if (geometry) return geometry;
    const valid = new Uint8Array(256), rankBit = new Uint16Array(256);
    const fileBit = new Uint16Array(256), home = new Uint8Array(256);
    const line = new Int8Array(65536).fill(-1), between = new Uint16Array(65536);
    const sensitive = new Uint8Array(65536), leg = new Int8Array(513);
    const first = new Uint16Array(10240), second = new Uint16Array(10240);
    const space = new Uint16Array(10240), count = new Uint8Array(1024);
    const pieceMg = new Int16Array(4096), pieceEg = new Int16Array(4096);
    const z1 = new Int32Array(4096), z2 = new Int32Array(4096);
    const targets = Array.from({ length: 16 }, () => Array(256).fill(ZERO_TARGETS));
    const horseWays = Array(256);
    let seed = 0x71c54ad3;
    function random32() {
        seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
        return seed | 0;
    }
    for (let i = 0; i < 4096; i++) { z1[i] = random32(); z2[i] = random32(); }
    const side1 = random32(), side2 = random32();
    for (let i = 0; i < HORSE.length; i++) leg[256 + HORSE[i]] = LEG[i];
    for (let rank = 0; rank < 10; rank++) {
        for (let file = 0; file < 9; file++) {
            const sq = square(file, rank);
            valid[sq] = 1;
            rankBit[sq] = 1 << file;
            fileBit[sq] = 1 << rank;
            home[sq] = rank < 5 ? 0 : 1;
        }
    }
    for (let i = 0; i < 1024; i++) {
        count[i] = count[i >> 1] + (i & 1);
        for (let pos = 0; pos < 10; pos++) {
            const idx = pos * 1024 + i;
            const pivot = 1 << pos;
            const left = i & (pivot - 1), right = i & -(pivot << 1);
            const nearL = left ? 1 << (31 - Math.clz32(left)) : 0, nearR = right & -right;
            const farL = left ^ nearL, farR = right ^ nearR;
            first[idx] = nearL | nearR;
            second[idx] = (farL ? 1 << (31 - Math.clz32(farL)) : 0) | (farR & -farR);
            const low = nearL ? (nearL << 1) - 1 : 0;
            space[idx] = (((nearR || 1024) - 1) ^ low) & ~pivot;
        }
    }
    for (let s = 0; s < 256; s++) {
        if (!valid[s]) continue;
        const x = fileOf(s), y = rankOf(s);
        for (let t = 0; t < 256; t++) {
            if (!valid[t] || s === t) continue;
            const dx = fileOf(t) - x, dy = rankOf(t) - y;
            const key = (s << 8) | t;
            if (!dx || !dy) {
                line[key] = dx ? y : 10 + x;
                const bits = dx ? rankBit : fileBit;
                const lo = Math.min(bits[s], bits[t]), hi = Math.max(bits[s], bits[t]);
                between[key] = (hi - 1) & -(lo << 1);
                sensitive[key] = 1;
            } else if (Math.abs(dx) === 1 && Math.abs(dy) === 1) {
                sensitive[key] = 1; // A horse checking the king can be hobbled here.
            }
        }
        const ways = [];
        for (let i = 0; i < HORSE.length; i++) {
            if (valid[s + HORSE[i]]) ways.push(s + LEG[i], s + HORSE[i]);
        }
        horseWays[s] = Uint8Array.from(ways);
        for (let side = 0; side < 2; side++) {
            const forward = side ? -16 : 16, ry = side ? 9 - y : y;
            const sign = side ? -1 : 1;
            for (let type = K; type <= P; type++) {
                const pc = type | (side << 3), ix = (pc << 8) | s;
                let steps = [];
                if (type === K || type === A) {
                    const dirs = type === K ? ORTHO : DIAG;
                    steps = dirs.map(d => s + d).filter(t => valid[t] &&
                        palace(fileOf(t), side ? 9 - rankOf(t) : rankOf(t)));
                } else if (type === E) {
                    steps = DIAG.map(d => s + 2 * d).filter(t => valid[t] && home[t] === side);
                } else if (type === P) {
                    steps = (ry < 5 ? [s + forward] : [s + forward, s - 1, s + 1]).filter(t => valid[t]);
                }
                if (steps.length) targets[pc][s] = Uint8Array.from(steps);
                const center = 4 - Math.abs(x - 4);
                let mg = MG[type], eg = EG[type];
                switch (type) {
                    case K:
                        mg += (x === 4 ? 12 : -5) - ry * 13;
                        eg += (x === 4 ? 9 : 0) - ry * 4;
                        break;
                    case A:
                        mg += x === 4 && ry === 1 ? 12 : 0;
                        eg += x === 4 ? 7 : 0;
                        break;
                    case E:
                        mg += x === 4 && ry === 2 ? 14 : ry === 4 ? -9 : 1;
                        eg += x === 4 ? 9 : 0;
                        break;
                    case H:
                        mg += center * 7 + [ -44,-12,4,13,21,26,29,22,9,-8 ][ry];
                        eg += center * 9 + [ -23,-12,1,12,19,23,25,22,13,-6 ][ry];
                        break;
                    case R:
                        mg += center * 3 + [ -14,2,8,12,13,17,18,24,27,12 ][ry];
                        eg += center * 4 + (ry >= 5 && ry <= 8 ? 13 : 0);
                        break;
                    case C:
                        mg += center * 3 + [ -12,0,6,5,2,7,11,11,8,-2 ][ry];
                        eg += center * 2 - Math.abs(ry - 4) * 2;
                        break;
                    case P:
                        mg += [0,0,0,0,10,66,85,101,103,41][ry] + center * (ry >= 5 ? 6 : 2);
                        eg += [0,0,0,0,14,75,105,133,144,56][ry] + center * (ry >= 5 ? 10 : 3);
                        break;
                }
                pieceMg[ix] = sign * mg;
                pieceEg[ix] = sign * eg;
            }
        }
    }
    geometry = { valid, rankBit, fileBit, home, line, between, sensitive, leg, first, second,
        space, count, pieceMg, pieceEg, z1, z2, side1, side2, targets, horseWays };
    return geometry;
}

class Board {
    constructor(pieces, side) {
        const g = this.g = tables();
        this.cells = new Uint8Array(256).fill(WALL);
        this.at = new Uint8Array(256);
        this.loc = new Uint8Array(33);
        this.occ = new Uint16Array(19);
        this.counts = new Uint8Array(16);
        this.mg = this.eg = this.phase = this.total = 0;
        this.turn = side;
        this.hash = side ? g.side1 : 0;
        this.lock = side ? g.side2 : 0;
        for (let i = 0; i < 90; i++) {
            const s = fromAPI(i), pc = pieces[i] ? CHARS.indexOf(pieces[i]) : 0;
            this.cells[s] = pc;
            if (!pc) continue;
            this.total++;
            const t = pc & 7, c = sideOf(pc);
            const id = 1 + c * 16 + SLOT_START[t] + this.counts[pc]++;
            this.loc[id] = s;
            this.at[s] = id;
            this.toggleSquare(s);
            const ix = (pc << 8) | s;
            this.hash ^= g.z1[ix]; this.lock ^= g.z2[ix];
            this.mg += g.pieceMg[ix]; this.eg += g.pieceEg[ix];
            this.phase += PHASE[t];
        }
        this.captured = new Uint8Array(MAX_PLY + 36);
        this.capId = new Uint8Array(MAX_PLY + 36);
        this.oldMg = new Int32Array(MAX_PLY + 36);
        this.oldEg = new Int32Array(MAX_PLY + 36);
        this.oldHash = new Int32Array(MAX_PLY + 36);
        this.oldLock = new Int32Array(MAX_PLY + 36);
    }
    toggleSquare(s) {
        this.occ[rankOf(s)] ^= this.g.rankBit[s];
        this.occ[10 + fileOf(s)] ^= this.g.fileBit[s];
    }
    make(m, ply) {
        const f = m >> 8, t = m & 255, b = this.cells, g = this.g;
        const pc = b[f], victim = b[t], id = this.at[f];
        const a = (pc << 8) | f, z = (pc << 8) | t;
        this.oldMg[ply] = this.mg; this.oldEg[ply] = this.eg;
        this.oldHash[ply] = this.hash; this.oldLock[ply] = this.lock;
        this.captured[ply] = victim;
        this.capId[ply] = this.at[t];
        this.mg += g.pieceMg[z] - g.pieceMg[a]; this.eg += g.pieceEg[z] - g.pieceEg[a];
        this.hash ^= g.z1[a] ^ g.z1[z] ^ g.side1;
        this.lock ^= g.z2[a] ^ g.z2[z] ^ g.side2;
        this.toggleSquare(f);
        if (victim) {
            const v = (victim << 8) | t;
            this.loc[this.at[t]] = 0;
            this.counts[victim]--; this.total--;
            this.phase -= PHASE[victim & 7];
            this.mg -= g.pieceMg[v]; this.eg -= g.pieceEg[v];
            this.hash ^= g.z1[v]; this.lock ^= g.z2[v];
        } else this.toggleSquare(t);
        b[f] = 0; b[t] = pc;
        this.at[f] = 0; this.at[t] = id; this.loc[id] = t;
        this.turn ^= 1;
    }
    undo(m, ply) {
        const f = m >> 8, t = m & 255, id = this.at[t], victim = this.captured[ply];
        const cap = this.capId[ply];
        this.mg = this.oldMg[ply]; this.eg = this.oldEg[ply];
        this.hash = this.oldHash[ply]; this.lock = this.oldLock[ply];
        this.cells[f] = this.cells[t]; this.cells[t] = victim;
        this.at[f] = id; this.loc[id] = f; this.at[t] = cap;
        this.toggleSquare(f);
        if (cap) {
            this.loc[cap] = t;
            this.counts[victim]++; this.total++;
            this.phase += PHASE[victim & 7];
        } else this.toggleSquare(t);
        this.turn ^= 1;
    }
    isCheck(side) {
        const base = 1 + (side << 4), king = this.loc[base], b = this.cells;
        const enemy = side ^ 1, ec = enemy << 3, eb = 1 + (enemy << 4);
        const pawn = ec | P;
        if (b[king + (side ? -16 : 16)] === pawn || b[king - 1] === pawn || b[king + 1] === pawn)
            return true; // Enemy pawns in our palace rank have already crossed.
        const g = this.g, occ = this.occ, high = king << 8;
        const otherKing = this.loc[eb];
        if (fileOf(otherKing) === fileOf(king) && !(occ[10 + fileOf(king)] & g.between[high | otherKing]))
            return true;
        for (let i = eb + 7; i < eb + 11; i++) {
            const s = this.loc[i];
            if (!s) continue;
            const key = high | s, axis = g.line[key];
            if (axis < 0) continue;
            const screens = occ[axis] & g.between[key];
            if (i < eb + 9 ? screens === 0 : screens !== 0 && (screens & (screens - 1)) === 0)
                return true;
        }
        for (let i = eb + 5; i < eb + 7; i++) {
            const src = this.loc[i];
            if (!src) continue;
            const stop = g.leg[256 + king - src];
            if (stop && b[src + stop] === 0) return true;
        }
        return false;
    }
    legalAfter(side, m, wasCheck, wasCapture) {
        const f = m >> 8, t = m & 255, k = this.loc[1 + side * 16];
        if (!wasCheck && k !== t) {
            const head = k << 8;
            if (!this.g.sensitive[head | f] && (wasCapture || this.g.line[head | t] < 0)) return true;
        }
        return !this.isCheck(side);
    }
    // Generate pseudo-legal destinations, excluding either general as a capture.
    generatePiece(s, moves, n, onlyCaptures) {
        const b = this.cells, pc = b[s], type = pc & 7, enemy = (pc ^ 8) & 8;
        const g = this.g, high = s << 8;
        if (type === R || type === C) {
            const x = fileOf(s), y = rankOf(s);
            const h = x * 1024 + this.occ[y], v = y * 1024 + this.occ[10 + x];
            const hits = type === R ? g.first : g.second;
            let bits = hits[h];
            while (bits) {
                const t = square(lowBitIndex(bits), y), target = b[t];
                if ((target & 8) === enemy && (target & 7) !== K) moves[n++] = high | t;
                bits &= bits - 1;
            }
            bits = hits[v];
            while (bits) {
                const t = square(x, lowBitIndex(bits)), target = b[t];
                if ((target & 8) === enemy && (target & 7) !== K) moves[n++] = high | t;
                bits &= bits - 1;
            }
            if (!onlyCaptures) {
                bits = g.space[h] & 511;
                while (bits) {
                    moves[n++] = high | square(lowBitIndex(bits), y);
                    bits &= bits - 1;
                }
                bits = g.space[v];
                while (bits) {
                    moves[n++] = high | square(x, lowBitIndex(bits));
                    bits &= bits - 1;
                }
            }
        } else if (type === H) {
            const ways = g.horseWays[s];
            for (let j = 0; j < ways.length; j += 2) {
                const t = ways[j + 1], target = b[t];
                if (b[ways[j]] || (target ? (target & 8) !== enemy || (target & 7) === K : onlyCaptures)) continue;
                moves[n++] = high | t;
            }
        } else {
            const ways = g.targets[pc][s];
            for (let j = 0; j < ways.length; j++) {
                const t = ways[j], target = b[t];
                if (target ? (target & 8) !== enemy || (target & 7) === K : onlyCaptures) continue;
                if (type === E && b[(s + t) >> 1]) continue;
                moves[n++] = high | t;
            }
        }
        return n;
    }
    generate(moves, start, onlyCaptures) {
        const base = 1 + this.turn * 16;
        let n = start;
        for (let i = base; i < base + 16; i++) {
            const s = this.loc[i];
            if (s) n = this.generatePiece(s, moves, n, onlyCaptures);
        }
        return n;
    }
    // Geometric attack with current blockers, including cannon screens.
    attacks(s, t) {
        const pc = this.cells[s], type = pc & 7, g = this.g;
        if (type === R || type === C) {
            const key = (s << 8) | t, axis = g.line[key];
            if (axis < 0) return false;
            const blockers = this.occ[axis] & g.between[key];
            return type === R ? !blockers : blockers !== 0 && !(blockers & (blockers - 1));
        }
        if (type === H) {
            const stop = g.leg[256 + t - s];
            return !!stop && !this.cells[s + stop];
        }
        const ways = g.targets[pc][s];
        if (type === E && this.cells[(s + t) >> 1]) return false;
        return ways.includes(t);
    }
}

const ATTACK_ORDER = [12,13,14,15,16,2,3,4,5,6,7,10,11,8,9,1];
const WITNESS_ORDER = [8,9,6,7,10,11,12,13,14,15,16,1,2,3,4,5];
const ROOK_ACTIVITY = [-85,-70,-51,-31,-17,-7,0,5,10,14,18,21,24,27,30,32,34,36];
const HORSE_ACTIVITY = [-64,-48,-26,-13,-2,7,15,21,26];
const PRESSURE = [0,0,1,2,4,7,11,16,22,29,37,47,58,70,83,97,112,128,145,163,182];

function hasMove(board, check, ply, buffer) {
    const side = board.turn, offset = side * 16, king = board.loc[offset + 1];
    const g = board.g, b = board.cells, head = king << 8;
    if (!check) {
        // A free pawn push away from our king's lines cannot expose a check.
        const forward = side ? -16 : 16;
        for (let i = offset + 12; i <= offset + 16; i++) {
            const f = board.loc[i];
            if (!f || g.sensitive[head | f]) continue;
            const t = f + forward, target = b[t];
            if (!target ? g.line[head | t] < 0 : target !== WALL && sideOf(target) !== side && (target & 7) !== K)
                return true;
        }
    }
    for (let i = 0; i < 16; i++) {
        const f = board.loc[offset + WITNESS_ORDER[i]];
        if (!f) continue;
        const n = board.generatePiece(f, buffer, 0, false);
        for (let j = 0; j < n; j++) {
            const m = buffer[j], t = m & 255, cap = b[t];
            if (!check && f !== king && !g.sensitive[head | f] && (cap || g.line[head | t] < 0)) return true;
            board.make(m, ply);
            const ok = board.legalAfter(side, m, check, cap);
            board.undo(m, ply);
            if (ok) return true;
        }
    }
    return false;
}

function activity(board, side) {
    const g = board.g, b = board.cells, loc = board.loc, o = 1 + side * 16;
    const other = 1 + (1 - side) * 16, king = loc[other], kx = fileOf(king), ky = rankOf(king);
    const pc = side << 3, cnt = board.counts;
    let score = 0, force = 0, participants = 0;
    for (let i = o + 5; i < o + 11; i++) {
        const s = loc[i];
        if (!s) continue;
        const x = fileOf(s), y = rankOf(s), dx = Math.abs(x - kx), dy = Math.abs(y - ky);
        if (i < o + 7) {
            const ways = g.horseWays[s];
            let mobility = 0;
            for (let j = 0; j < ways.length; j += 2) {
                const v = b[ways[j + 1]];
                if (!b[ways[j]] && (!v || (v & 8) !== pc)) mobility++;
            }
            score += HORSE_ACTIVITY[mobility];
            if (dx <= 3 && dy <= 3) {
                force += 1 + (dx + dy <= 4 ? 2 : 0);
                participants++;
            }
        } else {
            const rook = i < o + 9;
            const h = x * 1024 + board.occ[y], v = y * 1024 + board.occ[10 + x];
            const reach = g.count[g.space[h] & 511] + g.count[g.space[v]];
            if (rook) {
                score += ROOK_ACTIVITY[reach];
                if (dy <= 2 && dx <= 4) { force += 3; participants++; }
            } else {
                score += reach < 4 ? 2 * reach - 10 : Math.min(10, reach - 4);
                if (dx <= 2 && dy <= 3) { force += 1; participants++; }
            }
            if (dx === 0 || dy === 0) {
                const key = (s << 8) | king;
                const screens = g.count[board.occ[g.line[key]] & g.between[key]];
                if (rook && screens <= 1) { force += 3; score += 9; }
                if (!rook && screens <= 2) {
                    force += screens === 0 ? 5 : 2;
                    score += screens === 0 ? 28 : screens === 2 ? 11 : 3;
                }
            }
        }
    }
    for (let i = o + 11; i < o + 16; i++) {
        const s = loc[i];
        if (!s || g.home[s] === side) continue;
        const dx = Math.abs(fileOf(s) - kx), dy = Math.abs(rankOf(s) - ky);
        if (b[s - 1] === (pc | P)) score += 17;
        if (dx < 3 && dy < 3) { force += dx + dy <= 2 ? 3 : 2; participants++; }
        score += Math.max(0, 5 - dx - dy) * (board.phase <= 12 ? 8 : 4);
    }
    const ec = (1 - side) << 3, guards = cnt[ec | A] + cnt[ec | E];
    if (participants >= 2) {
        const danger = Math.min(20, Math.max(0, force + participants - guards));
        score += PRESSURE[danger];
    }
    const ownGuards = cnt[pc | A] + cnt[pc | E];
    if (cnt[pc | C] && ownGuards + cnt[pc | P] < 2) score -= 23;
    if (cnt[pc | H] && cnt[pc | C]) score += 14;
    if (cnt[pc | R] && cnt[pc | H] && board.phase <= 16) score += 15;
    if (cnt[pc | R] === 2 && !cnt[ec | R]) score += 22;
    if (cnt[pc | A] === 2) score += 12;
    if (cnt[pc | E] === 2) score += 11;
    return score;
}
function evaluate(board) {
    const mg = board.mg, eg = board.eg, phase = board.phase, cnt = board.counts;
    let val = ((mg * phase + eg * (32 - phase)) >> 5) + activity(board, 0) - activity(board, 1);
    if (phase < 16) {
        // Discount material that is difficult to convert against a fortress.
        const leader = val >= 0 ? 0 : 8, other = leader ^ 8;
        const rooks = cnt[leader | R], minors = cnt[leader | H] + cnt[leader | C], pawns = cnt[leader | P];
        const guards = cnt[other | A] + cnt[other | E];
        if (rooks + minors + pawns === 0) val = (val / 16) | 0;
        else if (!rooks && minors + pawns === 1) {
            if (guards >= 3) val = (val / 4) | 0;
            else if (cnt[leader | C] && !cnt[leader | A] && !cnt[leader | E] && !guards)
                val = (val / 16) | 0;
            else if (guards === 2) val = (val * 0.62) | 0;
        } else if (rooks === 1 && !minors && !pawns && guards === 4)
            val = (val * 0.63) | 0;
    }
    return (board.turn ? -val : val) + 9;
}

function exchangeValue(board, pc, sq) {
    const type = pc & 7;
    return type === P && board.g.home[sq] !== sideOf(pc) ? 173 : VALUE[type];
}
// Make the least valuable legal recapture. Rays, screens, pins and horse legs
// are recalculated on each exchange, including a king's right to recapture.
function takeCheapest(board, side, t, ply) {
    const offset = side * 16;
    for (let i = 0; i < ATTACK_ORDER.length; i++) {
        const s = board.loc[offset + ATTACK_ORDER[i]];
        if (!s || !board.attacks(s, t)) continue;
        const m = (s << 8) | t;
        board.make(m, ply);
        if (!board.isCheck(side)) return m;
        board.undo(m, ply);
    }
    return 0;
}
function exchange(board, m, gains, moves) {
    const t = m & 255, pc = board.cells[m >> 8], victim = board.cells[t];
    const price = exchangeValue(board, pc, t), loot = exchangeValue(board, victim, t);
    if (price <= loot || (pc & 7) === K) return loot - ((pc & 7) === K ? 0 : price);
    let n = 0, onTarget = price;
    gains[0] = loot; moves[0] = m;
    board.make(m, MAX_PLY);
    for (;;) {
        const reply = takeCheapest(board, board.turn, t, MAX_PLY + n + 1);
        if (!reply) break;
        moves[++n] = reply;
        gains[n] = onTarget - gains[n - 1];
        const recapturer = board.cells[t];
        if (Math.max(-gains[n - 1], gains[n]) < 0 || (recapturer & 7) === K) break;
        onTarget = exchangeValue(board, recapturer, t);
    }
    for (let i = n; i > 0; i--) {
        board.undo(moves[i], MAX_PLY + i);
        gains[i - 1] = -Math.max(-gains[i - 1], gains[i]);
    }
    board.undo(m, MAX_PLY);
    return gains[0];
}

// A chase is attributed only to the moved piece. Victims keep their piece IDs
// throughout the cycle. A pinned or otherwise illegal recapture is no defence.
function looseTargets(board, from, candidates) {
    const pc = board.cells[from], type = pc & 7, side = sideOf(pc), offset = (side ^ 1) * 16;
    if (type === K || type === P) return 0;
    let mask = 0;
    for (let bits = candidates; bits; bits &= bits - 1) {
        const i = lowBitIndex(bits), t = board.loc[offset + 1 + i];
        if (!t || !board.attacks(from, t)) continue;
        const victim = board.cells[t];
        if ((victim & 7) === P && board.g.home[t] === (side ^ 1)) continue;
        const m = (from << 8) | t;
        board.make(m, 0);
        if (!board.isCheck(side)) {
            const reply = takeCheapest(board, side ^ 1, t, 1);
            if (reply) board.undo(reply, 1);
            else mask |= 1 << i;
        }
        board.undo(m, 0);
    }
    return mask;
}

class Trail {
    constructor(board, history) {
        this.half = 0;
        for (let i = history.length - 1; i >= 0 && !history[i].captured; i--) this.half++;
        let start = history.length;
        while (start > 0 && history.length - start < 120) {
            const m = history[start - 1];
            if (m.captured || (m.piece.toUpperCase() === 'P' && Math.abs(m.to - m.from) === 9)) break;
            start--;
        }
        this.base = history.length - start;
        const size = this.base + MAX_PLY + 3;
        this.hash = new Int32Array(size); this.lock = new Int32Array(size);
        this.move = new Uint16Array(size); this.check = new Uint8Array(size);
        let hash = board.hash, lock = board.lock;
        this.hash[this.base] = hash; this.lock[this.base] = lock;
        for (let i = this.base; i > 0; i--) {
            const old = history[start + i - 1], m = encode(old), piece = CHARS.indexOf(old.piece) << 8;
            this.move[i] = m; this.check[i] = old.check ? 1 : 0;
            const a = piece | (m >> 8), z = piece | (m & 255), g = board.g;
            hash ^= g.z1[a] ^ g.z1[z] ^ g.side1; lock ^= g.z2[a] ^ g.z2[z] ^ g.side2;
            this.hash[i - 1] = hash; this.lock[i - 1] = lock;
        }
    }
    // -2 denotes a second occurrence. A nonnegative index begins a threefold cycle.
    occurrence(idx, floor) {
        const h = this.hash[idx], k = this.lock[idx];
        let result = -1;
        for (let i = idx - 4; i >= floor; i -= 2) {
            if (this.hash[i] === h && this.lock[i] === k) {
                if (result === -2) return i;
                result = -2;
            }
        }
        return result;
    }
    ruling(current, start, end, poll) {
        const allCheck = [true, true];
        let side = current.turn;
        for (let i = start + 1; i <= end; i++, side ^= 1)
            if (!this.check[i]) allCheck[side] = false;
        if (allCheck[0] || allCheck[1]) {
            if (allCheck[0] === allCheck[1]) return 0;
            return allCheck[current.turn] ? -1 : 1;
        }
        const pieces = Array.from({length: 90}, (_, i) => CHARS[current.cells[fromAPI(i)]] || '.');
        const copy = new Board(pieces, current.turn);
        for (let i = end; i > start; i--) {
            const m = this.move[i];
            copy.make(((m & 255) << 8) | (m >> 8), 2);
        }
        const possible = [0xfffe, 0xfffe]; // never chase the general
        for (let i = start + 1; i <= end; i++) {
            if ((i & 7) === 0) poll();
            const m = this.move[i], who = copy.turn;
            if (!this.check[i] && possible[who]) {
                const before = looseTargets(copy, m >> 8, possible[who]);
                copy.make(m, 2);
                possible[who] = looseTargets(copy, m & 255, possible[who] & ~before);
            } else copy.make(m, 2);
            if (!(possible[0] | possible[1])) return 0;
        }
        if (!!possible[0] === !!possible[1]) return 0;
        return possible[current.turn] ? -1 : 1;
    }
}

// Small endings were solved offline by retrograde analysis of legal moves.
// Signed entries store distance to a win or loss, with zero for a draw. Files
// are mirrored by the kings. Each material class is decompressed on its first probe.
let endLayout;
const endBlocks = new Map();
function endingLayout() {
    if (endLayout) return endLayout;
    const ids = Array.from({length: 16}, () => new Int8Array(256).fill(-1));
    const sizes = new Uint8Array(16);
    const view = Array.from({length: 4}, () => new Uint8Array(256));
    for (let y = 0; y < 10; y++) for (let x = 0; x < 9; x++) {
        const s = square(x,y);
        view[0][s] = s; view[1][s] = square(x,9-y);
        view[2][s] = square(8-x,y); view[3][s] = square(8-x,9-y);
        for (let pc = K; pc < 16; pc++) {
            const t = pc & 7;
            if (!t) continue;
            if (t === K && !palace(x,y)) continue;
            if (t === A && !(y === 1 && x === 4 || (y === 0 || y === 2) && (x === 3 || x === 5))) continue;
            if (t === E && !(y === 2 && (x === 0 || x === 4 || x === 8) ||
                (y === 0 || y === 4) && (x === 2 || x === 6))) continue;
            if (t === P && (y < 3 || y < 5 && (x & 1))) continue;
            ids[pc][pc & 8 ? square(x,9-y) : s] = sizes[pc]++;
        }
    }
    const pairs = new Uint8Array(81);
    let n = 0;
    for (let a = 0; a < 9; a++) for (let b = 0; b < 9; b++) {
        if (a % 3 === 2 || (a % 3 === 1 && b % 3 === 2)) continue;
        pairs[a * 9 + b] = n;
        const mirror = (a + 2 - 2 * (a % 3)) * 9 + (b + 2 - 2 * (b % 3));
        if (mirror !== a * 9 + b) pairs[mirror] = 64 | n;
        n++;
    }
    sizes[0] = 1;
    endLayout = {ids, sizes, pairs, view};
    return endLayout;
}
let fixedCodes;
function reverseBits(value, n) {
    let r = 0;
    for (let i = 0; i < n; i++, value >>>= 1) r = (r << 1) | (value & 1);
    return r;
}
function endingCodes() {
    if (fixedCodes) return fixedCodes;
    const literal = new Uint16Array(512), distance = new Uint8Array(32);
    for (let i = 0; i < 288; i++) {
        let n, code;
        if (i < 144) { n = 8; code = 48 + i; }
        else if (i < 256) { n = 9; code = 400 + i - 144; }
        else if (i < 280) { n = 7; code = i - 256; }
        else { n = 8; code = 192 + i - 280; }
        for (let j = reverseBits(code,n); j < 512; j += 1 << n) literal[j] = (n << 9) | i;
    }
    for (let i = 0; i < 32; i++) distance[i] = reverseBits(i,5);
    fixedCodes = {literal, distance};
    return fixedCodes;
}
const LENGTH_BASE = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
const DIST_BASE = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
// The embedded streams use only stored and fixed-Huffman DEFLATE blocks.
function unpackEnding(source, length) {
    const packed = atob(source), data = new Int8Array(length), codes = endingCodes();
    let bit = 0, w = 0;
    function peek(n) {
        const i = bit >> 3;
        const word = packed.charCodeAt(i) | (packed.charCodeAt(i+1) << 8) | (packed.charCodeAt(i+2) << 16);
        return (word >>> (bit & 7)) & ((1 << n) - 1);
    }
    function read(n) { const v = peek(n); bit += n; return v; }
    let final;
    do {
        final = read(1);
        const kind = read(2);
        if (kind === 0) {
            bit = (bit + 7) & ~7;
            const size = read(16);
            bit += 16;
            for (let i = 0; i < size; i++) data[w++] = read(8);
            continue;
        }
        if (kind !== 1) throw new Error('Invalid ending block');
        for (;;) {
            const entry = codes.literal[peek(9)], symbol = entry & 511;
            bit += entry >> 9;
            if (symbol < 256) { data[w++] = symbol; continue; }
            if (symbol === 256) break;
            const l = symbol - 257;
            const extra = l < 8 || l === 28 ? 0 : (l >> 2) - 1;
            const count = LENGTH_BASE[l] + read(extra);
            const d = codes.distance[read(5)];
            const span = DIST_BASE[d] + read(Math.max(0, (d >> 1) - 1));
            for (let j = 0; j < count; j++, w++) data[w] = data[w - span];
        }
    } while (!final);
    return data;
}
const endReplies = new Uint16Array(STRIDE);
function reconstructEnding(board) {
    // For rook versus horse, cannon or pawn, only the rook-to-move half is
    // stored. Every legal reply reaches a stored state or a three-piece ending.
    const side = board.turn, check = board.isCheck(side), ply = MAX_PLY + 34;
    const n = board.generate(endReplies, 0, false);
    let shortest = INF, longest = 0, draw = false;
    for (let i = 0; i < n; i++) {
        const m = endReplies[i], cap = board.cells[m & 255];
        board.make(m, ply);
        if (!board.legalAfter(side, m, check, cap)) { board.undo(m, ply); continue; }
        const v = probeEnding(board);
        board.undo(m, ply);
        if (v === null) return null;
        if (v < 0) shortest = Math.min(shortest, -v);
        else if (v > 0) longest = Math.max(longest, v);
        else draw = true;
    }
    return shortest < INF ? shortest + 1 : draw ? 0 : -longest - 1;
}
function probeEnding(board) {
    if (board.total === 2) return 0;
    let primary = 0, secondary = 0;
    for (let i = 2; i <= 32; i++) {
        const s = board.loc[i];
        if (!s || i === 17) continue;
        if (!primary) primary = s;
        else secondary = s;
    }
    const b = board.cells;
    if (secondary && ((b[secondary] & 7) === R || (b[primary] & 7) <= E))
        [primary, secondary] = [secondary, primary];
    const side = sideOf(b[primary]), t = b[primary] & 7;
    const other = secondary ? b[secondary] ^ (side << 3) : 0;
    const id = t * 16 + other, packed = ENDINGS[id];
    if (packed === undefined) return null;
    if (packed === 0) return 0;
    const oneSide = t === R && (other === (8 | H) || other === (8 | C) || other === (8 | P));
    if (oneSide && side !== board.turn) return reconstructEnding(board);
    const g = endingLayout(), v = g.view[side];
    const a = g.ids[K][v[board.loc[1 + side * 16]]];
    const z = g.ids[K | 8][v[board.loc[1 + (1 - side) * 16]]];
    const pair = g.pairs[a * 9 + z], block = pair & 63;
    const tx = g.view[side | ((pair >> 5) & 2)];
    const p = g.ids[t][tx[primary]], q = secondary ? g.ids[other][tx[secondary]] : 0;
    if (p < 0 || q < 0) return null;
    const planes = oneSide ? 1 : 2;
    let data = endBlocks.get(id);
    if (!data) {
        data = unpackEnding(packed, 45 * planes * g.sizes[t] * g.sizes[other]);
        endBlocks.set(id, data);
    }
    const plane = block * planes + (board.turn ^ side);
    return data[(plane * g.sizes[t] + p) * g.sizes[other] + q];
}

const EXACT = 1, LOWER = 2, UPPER = 3;
class Transpositions {
    constructor(bits) {
        this.mask = (1 << bits) - 1;
        const size = (this.mask + 1) * 2;
        this.hash = new Int32Array(size); this.lock = new Int32Array(size);
        this.move = new Uint16Array(size); this.value = new Int16Array(size);
        this.depth = new Int8Array(size); this.bound = new Uint8Array(size);
    }
    find(b) {
        const i = (b.hash & this.mask) << 1;
        if (this.hash[i] === b.hash && this.lock[i] === b.lock && this.bound[i]) return i;
        if (this.hash[i + 1] === b.hash && this.lock[i + 1] === b.lock && this.bound[i + 1]) return i + 1;
        return -1;
    }
    store(b, i, depth, score, bound, move, ply) {
        if (i >= 0) {
            if (depth + (bound === EXACT ? 1 : 0) < this.depth[i]) return;
        } else {
            i = (b.hash & this.mask) << 1;
            if (this.bound[i] && (!this.bound[i + 1] || this.depth[i + 1] < this.depth[i])) i++;
            if (this.bound[i] && depth + 3 < this.depth[i]) return;
        }
        this.hash[i] = b.hash; this.lock[i] = b.lock;
        this.depth[i] = depth; this.bound[i] = bound; this.move[i] = move;
        this.value[i] = score > WIN ? score + ply : score < -WIN ? score - ply : score;
    }
    read(i, ply) {
        const v = this.value[i];
        return v > WIN ? v - ply : v < -WIN ? v + ply : v;
    }
}

class Search {
    constructor(position, deadline, fallback) {
        this.deadline = deadline;
        this.board = new Board(position.board, position.turn === 'black' ? 1 : 0);
        this.trail = new Trail(this.board, position.history);
        this.tt = new Transpositions(position.timeLimitMs < 400 ? 14 : position.timeLimitMs < 1500 ? 16 : 17);
        this.moves = new Uint16Array(STRIDE * MAX_PLY);
        this.scores = new Int32Array(STRIDE * MAX_PLY);
        this.witness = new Uint16Array(STRIDE);
        this.killers = new Uint16Array(2 * MAX_PLY);
        this.counter = new Uint16Array(4096);
        this.hist = new Int16Array(4096);
        this.gains = new Int16Array(33); this.swaps = new Uint16Array(33);
        this.evalHash = new Int32Array(16384); this.evalLock = new Int32Array(16384);
        this.evalValue = new Int16Array(16384);
        this.dependent = new Uint8Array(MAX_PLY + 2);
        this.root = position.legalMoves.map(m => ({ move: encode(m), api: m, score: -INF, work: 0 }));
        this.best = fallback;
        this.nodes = 0; this.completed = 0; this.bestScore = 0;
        this.maxExtensions = 2;
        this.rootSensitive = false;
        for (let i = 4; i <= this.trail.base; i++) {
            if (this.trail.occurrence(i, 0) !== -1) { this.rootSensitive = true; break; }
        }
    }
    poll() { if (performance.now() >= this.deadline) throw STOP; }
    tick() { if ((++this.nodes & 63) === 0) this.poll(); }
    staticEval() {
        const b = this.board, i = b.hash & 16383;
        if (this.evalHash[i] === b.hash && this.evalLock[i] === b.lock) return this.evalValue[i];
        const v = evaluate(b);
        this.evalHash[i] = b.hash; this.evalLock[i] = b.lock; this.evalValue[i] = v;
        return v;
    }
    ending(ply, half, risky) {
        const value = probeEnding(this.board);
        if (value === null) return null;
        if (value === -1) return -MATE + ply;
        if (risky || Math.abs(value) - 1 + half > 120) return null;
        if (value === 0) return Math.max(-22, Math.min(22, this.staticEval() >> 5));
        return Math.sign(value) * (MATE - ply - Math.abs(value) + 1);
    }
    terminal(ply, idx, prior, check) {
        const b = this.board;
        if (!hasMove(b, check, ply, this.witness)) return -MATE + ply;
        this.dependent[ply] = 1;
        if (prior >= 0) {
            const result = this.trail.ruling(b, prior, idx, () => this.poll());
            return result * (MATE - 1 - ply);
        }
        return 0;
    }
    moveScore(m, ttMove, ply, reply) {
        if (m === ttMove) return 8000000;
        const b = this.board, f = m >> 8, t = m & 255, pc = b.cells[f], cap = b.cells[t];
        if (cap) {
            const gain = exchange(b, m, this.gains, this.swaps);
            const order = exchangeValue(b, cap, t) * 16 - VALUE[pc & 7];
            return gain >= 0 ? 2000000 + order : -100000 + gain * 20 + order;
        }
        const killer = ply * 2;
        if (m === this.killers[killer]) return 950000;
        if (m === this.killers[killer + 1]) return 920000;
        if (m === reply) return 850000;
        const high = pc << 8, pst = b.g.pieceMg;
        return this.hist[high | t] + (pst[high | t] - pst[high | f]) * (b.turn ? -4 : 4);
    }
    next(i, end) {
        const scores = this.scores, moves = this.moves;
        let best = i;
        for (let j = i + 1; j < end; j++) if (scores[j] > scores[best]) best = j;
        const m = moves[best], s = scores[best];
        moves[best] = moves[i]; scores[best] = scores[i];
        moves[i] = m; scores[i] = s;
        return m;
    }
    historyBonus(key, bonus) {
        const h = this.hist[key];
        this.hist[key] = h + bonus - ((h * Math.abs(bonus) / 16384) | 0);
    }
    reward(m, ply, depth, start, end, previous) {
        const b = this.board;
        if (b.cells[m & 255]) return;
        const k = ply * 2, bonus = Math.min(2200, 32 * depth * depth + 32);
        if (m !== this.killers[k]) { this.killers[k + 1] = this.killers[k]; this.killers[k] = m; }
        if (previous) this.counter[previous] = m;
        this.historyBonus((b.cells[m >> 8] << 8) | (m & 255), bonus);
        for (let i = start; i < end; i++) {
            const other = this.moves[i], t = other & 255;
            if (!b.cells[t]) this.historyBonus((b.cells[other >> 8] << 8) | t, -(bonus >> 1));
        }
    }
    record(ply, m, check) {
        const tr = this.trail, i = tr.base + ply, b = this.board;
        tr.hash[i] = b.hash; tr.lock[i] = b.lock; tr.move[i] = m; tr.check[i] = check ? 1 : 0;
    }
    couldCheck(m, king) {
        const b = this.board, g = b.g, head = king << 8, f = m >> 8, t = m & 255;
        if (g.sensitive[head | f] || g.line[head | t] >= 0) return true;
        return (b.cells[f] & 7) === H && !!g.leg[256 + king - t];
    }
    qsearch(alpha, beta, ply, check, floor, half, risky, allowChecks) {
        this.tick();
        this.dependent[ply] = 0;
        const b = this.board, side = b.turn, tr = this.trail, idx = tr.base + ply;
        const prior = idx - floor >= 4 ? tr.occurrence(idx, floor) : -1;
        if (prior >= 0 || half >= 120) return this.terminal(ply, idx, prior, check);
        risky = risky || prior === -2;
        if (b.total <= 4) {
            const v = this.ending(ply, half, risky);
            if (v !== null) return v;
        }
        if (ply >= MAX_PLY - 2)
            return hasMove(b, check, ply, this.witness) ? this.staticEval() : -MATE + ply;
        const tt = this.tt, slot = tt.find(b), cache = !risky && half < 108;
        const depthTag = allowChecks ? 0 : -1;
        if (cache && slot >= 0 && tt.depth[slot] >= depthTag && beta === alpha + 1) {
            const v = tt.read(slot, ply), flag = tt.bound[slot];
            if (flag === EXACT || (flag === LOWER && v >= beta) || (flag === UPPER && v <= alpha)) return v;
        }
        let best = -INF, bestMove = 0;
        const original = alpha;
        if (!check) {
            if (!hasMove(b, false, ply, this.witness)) return -MATE + ply;
            best = this.staticEval();
            if (best >= beta) return best;
            if (best > alpha) alpha = best;
        }
        const stand = best, start = ply * STRIDE, king = b.loc[1 + (1 - side) * 16];
        const ttMove = slot >= 0 ? tt.move[slot] : 0;
        const quietChecks = allowChecks && !check;
        let end = b.generate(this.moves, start, !check && !quietChecks), write = start;
        for (let i = start; i < end; i++) {
            const m = this.moves[i], t = m & 255;
            if (quietChecks && !b.cells[t] && !this.couldCheck(m, king)) continue;
            this.moves[write] = m;
            this.scores[write++] = this.moveScore(m, ttMove, ply, 0);
        }
        end = write;
        let legal = 0;
        for (let i = start; i < end; i++) {
            const m = this.next(i, end), f = m >> 8, t = m & 255, pc = b.cells[f], victim = b.cells[t];
            b.make(m, ply);
            if (!b.legalAfter(side, m, check, victim)) { b.undo(m, ply); continue; }
            const gives = b.isCheck(side ^ 1);
            if (!check && ((!victim && !gives) || (victim && !gives &&
                (this.scores[i] < -20000 || stand + exchangeValue(b, victim, t) + 150 < alpha)))) {
                b.undo(m, ply); continue;
            }
            legal++;
            const resets = !!victim || ((pc & 7) === P && ((f ^ t) & 240) !== 0);
            this.record(ply + 1, m, gives);
            const v = -this.qsearch(-beta, -alpha, ply + 1, gives, resets ? idx + 1 : floor,
                victim ? 0 : half + 1, resets ? false : risky, false);
            this.dependent[ply] |= this.dependent[ply + 1];
            b.undo(m, ply);
            if (v > best) { best = v; bestMove = m; }
            if (v > alpha) {
                alpha = v;
                if (v >= beta) break;
            }
        }
        if (check && !legal) best = -MATE + ply;
        if (cache && !this.dependent[ply]) tt.store(b, tt.find(b), depthTag, best,
            best >= beta ? LOWER : best <= original ? UPPER : EXACT, bestMove, ply);
        return best;
    }
    search(depth, alpha, beta, ply, check, floor, half, risky, extensions, allowNull) {
        const pv = beta - alpha > 1;
        if (depth <= 0) return this.qsearch(alpha, beta, ply, check, floor, half, risky, pv);
        this.tick();
        this.dependent[ply] = 0;
        const b = this.board, side = b.turn, tr = this.trail, idx = tr.base + ply;
        const prior = idx - floor >= 4 ? tr.occurrence(idx, floor) : -1;
        if (prior >= 0 || half >= 120) return this.terminal(ply, idx, prior, check);
        risky = risky || prior === -2;
        if (b.total <= 4) {
            const v = this.ending(ply, half, risky);
            if (v !== null) return v;
        }
        if (ply >= MAX_PLY - 2)
            return hasMove(b, check, ply, this.witness) ? this.staticEval() : -MATE + ply;
        alpha = Math.max(alpha, -MATE + ply); beta = Math.min(beta, MATE - ply - 1);
        if (alpha >= beta) return alpha;
        const original = alpha, tt = this.tt, slot = tt.find(b), cache = !risky && half < 108;
        const ttMove = slot >= 0 ? tt.move[slot] : 0;
        if (cache && !pv && slot >= 0 && tt.depth[slot] >= depth) {
            const v = tt.read(slot, ply), flag = tt.bound[slot];
            if (flag === EXACT || (flag === LOWER && v >= beta) || (flag === UPPER && v <= alpha)) return v;
        }
        const pruning = !pv && !check && !risky && half < 108 && Math.abs(beta) < WIN;
        const stand = check ? -INF : this.staticEval();
        if (pruning && depth <= 4 && stand - 105 * depth >= beta)
            return hasMove(b, false, ply, this.witness) ? stand : -MATE + ply;
        if (pruning && allowNull && depth >= 3 && stand >= beta && b.phase >= 10) {
            const c = side << 3, cnt = b.counts;
            if (cnt[c | R] + cnt[c | H] + cnt[c | C] >= 2 && hasMove(b, false, ply, this.witness)) {
                const reduction = 2 + ((depth / 4) | 0) + Math.min(2, ((stand - beta) / 230) | 0);
                b.turn ^= 1; b.hash ^= b.g.side1; b.lock ^= b.g.side2;
                this.record(ply + 1, 0, false);
                const v = -this.search(depth - 1 - reduction, -beta, 1 - beta, ply + 1,
                    false, idx + 1, 0, false, extensions, false);
                b.turn ^= 1; b.hash ^= b.g.side1; b.lock ^= b.g.side2;
                if (v >= beta && Math.abs(v) < WIN) return v;
            }
        }
        const prev = tr.move[idx], pt = prev & 255;
        const previous = prev ? (b.cells[pt] << 8) | pt : 0;
        const reply = this.counter[previous], start = ply * STRIDE;
        const end = b.generate(this.moves, start, false);
        for (let i = start; i < end; i++) this.scores[i] = this.moveScore(this.moves[i], ttMove, ply, reply);
        let best = -INF, bestMove = 0, searched = 0;
        for (let i = start; i < end; i++) {
            const m = this.next(i, end), f = m >> 8, t = m & 255, pc = b.cells[f], victim = b.cells[t];
            b.make(m, ply);
            if (!b.legalAfter(side, m, check, victim)) { b.undo(m, ply); continue; }
            const gives = b.isCheck(side ^ 1), important = this.scores[i] >= 850000;
            if (pruning && searched && best > -WIN && !victim && !gives && !important && depth <= 3 &&
                ((depth <= 2 && stand + 125 * depth + 35 <= alpha) || searched >= 4 + depth * depth * 2)) {
                b.undo(m, ply); continue;
            }
            this.record(ply + 1, m, gives);
            const resets = !!victim || ((pc & 7) === P && ((f ^ t) & 240) !== 0);
            const lo = resets ? idx + 1 : floor, clock = victim ? 0 : half + 1, risk = !resets && risky;
            const extend = gives && extensions < this.maxExtensions ? 1 : 0;
            const child = depth - 1 + extend, ext = extensions + extend;
            let v;
            if (!searched) {
                v = -this.search(child, -beta, -alpha, ply + 1, gives, lo, clock, risk, ext, true);
            } else {
                let reduction = 0;
                if (depth >= 3 && searched >= (pv ? 4 : 2) && !check && !gives && !victim && !important) {
                    reduction = 1 + (searched >= 8 && depth >= 4 ? 1 : 0) + (searched >= 16 && depth >= 6 ? 1 : 0);
                    if (pv || this.scores[i] > 1600) reduction = Math.max(0, reduction - 1);
                }
                v = -this.search(child - reduction, -alpha - 1, -alpha, ply + 1, gives, lo, clock, risk, ext, true);
                if (v > alpha && reduction)
                    v = -this.search(child, -alpha - 1, -alpha, ply + 1, gives, lo, clock, risk, ext, true);
                if (pv && v > alpha && v < beta)
                    v = -this.search(child, -beta, -alpha, ply + 1, gives, lo, clock, risk, ext, true);
            }
            this.dependent[ply] |= this.dependent[ply + 1];
            b.undo(m, ply); searched++;
            if (v > best) { best = v; bestMove = m; }
            if (v > alpha) {
                alpha = v;
                if (v >= beta) { this.reward(m, ply, depth, start, i, previous); break; }
            }
        }
        if (!searched) best = -MATE + ply;
        if (cache && !this.dependent[ply]) tt.store(b, tt.find(b), depth, best,
            best >= beta ? LOWER : best <= original ? UPPER : EXACT, bestMove, ply);
        return best;
    }
    rootSearch(depth, alpha, beta) {
        const b = this.board, tr = this.trail;
        let best = -INF, move = this.root[0];
        for (let i = 0; i < this.root.length; i++) {
            this.poll();
            const item = this.root[i], m = item.move, f = m >> 8, t = m & 255;
            const victim = b.cells[t], pc = b.cells[f], before = this.nodes;
            const resets = !!victim || ((pc & 7) === P && ((f ^ t) & 240) !== 0);
            const lo = resets ? tr.base + 1 : 0, half = victim ? 0 : tr.half + 1;
            const risk = !resets && this.rootSensitive;
            b.make(m, 0);
            const gives = b.isCheck(b.turn), ext = gives ? 1 : 0, d = depth - 1 + ext;
            this.record(1, m, gives);
            let v;
            if (i === 0) v = -this.search(d, -beta, -alpha, 1, gives, lo, half, risk, ext, true);
            else {
                v = -this.search(d, -alpha - 1, -alpha, 1, gives, lo, half, risk, ext, true);
                if (v > alpha && v < beta)
                    v = -this.search(d, -beta, -alpha, 1, gives, lo, half, risk, ext, true);
            }
            b.undo(m, 0);
            item.work = this.nodes - before;
            item.score = i === 0 || v > alpha ? v : -INF;
            if (v > best) { best = v; move = item; }
            if (v > alpha) { alpha = v; if (v >= beta) break; }
        }
        return { value: best, move };
    }
    run() {
        for (const item of this.root) item.score = this.moveScore(item.move, 0, 0, 0);
        this.root.sort((a, b) => b.score - a.score);
        for (let depth = 1; depth <= 64; depth++) {
            this.poll();
            this.maxExtensions = 1 + ((depth + 1) >> 1);
            let delta = depth < 4 ? INF * 2 : 52;
            let alpha = Math.max(-INF, this.bestScore - delta), beta = Math.min(INF, this.bestScore + delta);
            let result;
            for (;;) {
                result = this.rootSearch(depth, alpha, beta);
                this.root.sort((a, b) => (b === result.move) - (a === result.move) || b.score - a.score || b.work - a.work);
                if (result.value > alpha && result.value < beta) break;
                delta = Math.min(INF * 2, delta * 2);
                if (result.value <= alpha) alpha = Math.max(-INF, result.value - delta);
                else beta = Math.min(INF, result.value + delta);
            }
            this.best = result.move.api; this.bestScore = result.value; this.completed = depth;
            if (Math.abs(result.value) > WIN) {
                // A checking extension may prove a long mate before ordinary
                // replies have had enough depth to reveal a shorter one.
                const distance = MATE - Math.abs(result.value);
                if (result.value < 0 || depth >= Math.min(3, distance - 1)) break;
            }
        }
        return this.best;
    }
}

// Small-budget fallback also works before any lookup tables have been built.
function cheapAttacker(board, target, black) {
    const x = target % 9, y = (target / 9) | 0;
    let cheapest = 0;
    for (let i = 0; i < 90; i++) {
        const pc = board[i];
        if (!pc || i === target) continue;
        const code = CHARS.indexOf(pc);
        if (sideOf(code) !== black) continue;
        const f = i % 9, r = (i / 9) | 0, dx = x - f, dy = y - r;
        const ax = Math.abs(dx), ay = Math.abs(dy), type = code & 7;
        let attacks = false;
        if (type === P) attacks = (!dx && dy === (black ? 1 : -1)) ||
            (!dy && ax === 1 && (black ? r >= 5 : r <= 4));
        else if (type === H && ax * ay === 2)
            attacks = !board[i + (ax === 2 ? Math.sign(dx) : 9 * Math.sign(dy))];
        else if (type === R || type === C) {
            if (dx && dy) continue;
            const step = dx ? Math.sign(dx) : Math.sign(dy) * 9;
            let screens = 0;
            for (let s = i + step; s !== target; s += step) if (board[s]) screens++;
            attacks = screens === (type === C ? 1 : 0);
        } else if (type === E) attacks = ax === 2 && ay === 2 && (black ? y <= 4 : y >= 5) && !board[(i + target) >> 1];
        else if (type === A || type === K) attacks = x >= 3 && x <= 5 && (black ? y <= 2 : y >= 7) &&
            (type === A ? ax === 1 && ay === 1 : ax + ay === 1);
        if (attacks && (!cheapest || VALUE[type] < cheapest)) cheapest = VALUE[type];
    }
    return cheapest;
}
function hangingCost(b, t, side) {
    const type = CHARS.indexOf(b[t]) & 7;
    if (type === K) return 0;
    const attacker = cheapAttacker(b, t, side ^ 1);
    if (!attacker) return 0;
    return Math.max(0, VALUE[type] - (cheapAttacker(b, t, side) ? attacker : 0));
}
function fallbackMove(position) {
    const b = position.board.slice(), side = position.turn === 'black' ? 1 : 0;
    let best = position.legalMoves[0], high = -INF;
    const threatened = [];
    for (let i = 0; i < 90; i++) {
        if (!b[i] || sideOf(CHARS.indexOf(b[i])) !== side) continue;
        const cost = hangingCost(b, i, side);
        if (cost > 0) threatened.push({square: i, cost});
    }
    threatened.sort((a, b) => b.cost - a.cost);
    const enemyKing = b.indexOf(side ? 'K' : 'k');
    for (const m of position.legalMoves) {
        const f = m.from, t = m.to, pc = b[f], victim = b[t], type = CHARS.indexOf(pc) & 7;
        const advance = (((f / 9) | 0) - ((t / 9) | 0)) * (side ? -1 : 1);
        let score = victim ? VALUE[CHARS.indexOf(victim) & 7] : 0;
        b[f] = null; b[t] = pc;
        let risk = hangingCost(b, t, side);
        const givesCheck = cheapAttacker(b, enemyKing, side) !== 0;
        if (givesCheck) score += 16;
        else for (let i = 0; i < Math.min(2, threatened.length); i++) {
            const sq = threatened[i].square;
            if (sq !== f) risk = Math.max(risk, hangingCost(b, sq, side));
        }
        score -= risk;
        b[f] = pc; b[t] = victim;
        score += 2 * (Math.abs(f % 9 - 4) - Math.abs(t % 9 - 4));
        score += type === K ? -10 : Math.min(3, advance) * 3;
        if (score > high) { best = m; high = score; }
    }
    return best;
}

export function chooseMove(position) {
    const start = performance.now(), legal = position.legalMoves;
    if (!legal.length) return null;
    if (legal.length === 1 || position.version !== 1) return legal[0];
    let fallback = legal[0], engine;
    try {
        const book = opening(position);
        if (book) return book;
        const total = Math.max(0, position.timeLimitMs);
        // In a fresh browser Worker its performance time origin includes module
        // loading. Reserve additional wall time for the iframe and the reply.
        const workerAge = typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope ? start : 0;
        const reserve = Math.min(total * 0.86, 46 + Math.min(65, total * 0.20) + total * 0.0195);
        const deadline = start + Math.max(0, total - workerAge - reserve);
        if (deadline - performance.now() < 2) return fallback;
        fallback = fallbackMove(position);
        if (deadline - performance.now() < (geometry ? 3 : 16)) return fallback;
        engine = new Search(position, deadline, fallback);
        engine.run();
    } catch (err) {
        if (err !== STOP) return fallback;
    }
    // The root retains the original objects from the authoritative arena list.
    const best = engine ? engine.best : fallback;
    return legal.includes(best) ? best : fallback;
}

// Self-generated endgame tables. The key combines the primary and second pieces.
const ENDINGS = {
    32: 0,
    48: 0,
    64: 'Y2BAAC4MwEYEYIEBLtzgMwx8hYHvuMFXDICmgAcIuNAgBxcIcnFxwCEXBwsHCw8HDxsHCxcTBxMHG1CMiQWIuVjY2LiATC6gi4HiHDxMPGxAIZCaj19BbkSFIPu/fv/8/Sscfv75/SfIlUDy+9efYPL7z79gud9A9v+fYE8wQNT8/f6d4efXn6BQ4EEJE6AbgYgNFbKAXAKkmYAQxAI6mIWJCeQTIAXELEBxNjAGiTOBlH3GdDLUsV8RTgY79udnsNOBwQkmv/79DXT+158//3/9/vv3V7A4A1jN758MDECHIyUNBh4Y4MAA8ASAKcJFBMBMG3DwEwbgUY8pggb4uDATByRB8CCSBihRsIFTCxswDtjAJDCtQ5MNiM0BEmeDqAGxgULI4fyZiHD+Dg/n3z/Bcj+/Mnz/Dgnn7wzQuGAAp2cupITLA6GRAIQDdCUodYBJYNKGphQWFkgW5AKFOVAWnDo4wJkSJII1PX8nKj3/hqVnBnBgfwUlCagaUHpmoLjcIAaQVG4QBMSVG+CgBpYbLKBo5wCVHqDgBicOoBCwlEAqN8BqgEyyy42f0HD+ixTOCDX/iS432DhARQEHNNiYwAkDVGLASgkmpHKDDVKSEFdufMcoN35+/w0qMYBlxndQKYFcbnwHlSTfv3OxcYGyDgeIhkAI4IA7EOwWJnAaZoJCFkgJxwJyLBOEDXUxWIQJLAqpH75DUsFnEPEbCD+D3AVifQXxfv8GFWa/f/4GM4D459+f/38DC2gg8//vv1+B+Ofvv7+BTv8NFgGLoqRnRGEHB3jKL0Q+xRDBBB9hAJ6g4UkcnkzhIvDCDlMEDKClA5J9LGAICmgWGGQBFwyIWhqaOJjAHEiAQygWJBFwtQAKaCD99SOYBwTgNAt2D5j79+dfYFIABe9foMhfUID/BZFA/t+/DJ//AsP353+guv8/ISJ/QSIo4cwHA/Cgw6xm4CLwlMNDBPiMAb7iBnhaHmBAYnqG8FDSMyT1IqdniCzl6RmSekHp+Tc0Pf+lVnomBpCXnnEABmyA6m1ROKB6W5SHZm3Rr9Rui6IlAFq0RT/TrC0KB1Rvi2KmDWq1RbmGYFuUgaS2KAMLAzgLMgBFGCBtUQZIW5SBBSSCnJ4ZaNYWJa/cIAlQvS3KQ7O26Fdqt0WJKTcobIt+pnpblAtWd3PRrC36nWZtUcxKnFptUTgY/G3Rr7C26FeatUUxCw5qtUUxG6UUtkVJSM/ktkW/06wtSl56JgnQrC0KB1Rvi8IB1cdFGUhpizJwMYDbogxAcQZIW5QB0hb9+BVjfIOBwrYoA2xclIt+46LfadYWxWyUUqstitkoJastyseFMS7KRe22KDHhTEpblAelMUTNcVEs6fkrzdqiJJUb5AGqj4tyUKctSmY4EzUuykW/cdHvVG+LstG+LfqdZm1RPEP/FLZF4YDqbVEOardFf8Laoj9p1hbFM/1GYVsUDqjVFmWjfVv0O83aoiSlZ/IABW1RAA==',
    74: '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',
    75: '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',
    80: 'Y2CgB/hNGfiLClhAgIkFCshnMGEAsGVwW8lngFzJ8B9IgIVA3gfbCbOdAgZ2N1PD0SA3/2eAuhkcZQxDIW2gARaaASqEMwMsnP/Cw/kvzd1MadJggKVnmJv/Dum0QWG5wYKcB+FSVAjn3wzo5cbf39QpNzDdzMREpfTMgF5ugKWYaAZAVv2HFrD/YdUB8QygRrDu3////2f4DwKI0KcP+EtNgBSf5AA85QY4nEkOXmQGpk8hIoM6nHGUG4M5Pf/GSM//h2x6ZqAvGG2LjrZFadrwGG2LDqe2KA3SxmhbdIi3ReHVMemV+MC3RalaiWM2LanZFkWE8xBsi5IXzgPSFqUsPQ9wW5Sq6ZlhgMBoW3S0LUqLhsdoW3RYtkWplzZG26LDpS1KeiU+iNqi1KjE8bQxqdkWJatROljaoiSF88C2RclKz4OlLUqN9AwA',
    90: 'Y2BgYMECmECAhUgwqpgoxUw0Az+xgL8g8JMg+D2qGAkwMJBiMljxfxDAGQFogAEEMETZ2DjY2JAJMACmGCABZhFBjCqGqSPVZDa8EsSB799/fv+OTIDA778g4uf33xiyKMTP7z+Ban7/BakcmYp//kYQP78zMPwGBh2QC8pfaLK/f4MwKgHOU9gkQIZ9RxBA8xggEQPWgSbLwcHGwYFMgAEThGLBkEUhwPkWWL5DUs1IVAwWgxJQJUxskFoPTRZkCjoBD24ONAmS8uBPUDpDJkA0OHlB6oDvhAlEhTHCFYPrQQgLi+xvDIIBDjBk0WtYPIoZRtuiA6kYvynEgu9YALiV850AANcOI1oxSkYB1YNAgLMtSnzzEtM2sDpwwxXDDRw4AbCcZuHAC9gQVecIVQyq5GAEG1gVuAoE1WRosiQBNnA1CidA5kHtA9XLaLKg1tZPBPETWmyDuV9/YpMdBXi7hAyQXiE6wAxJBiQdmLIYVTHMZAxZbD0RDljXkIX4Ts2oYmh/kANnP4+EPIjVeBwmY+0PQjqFv4nqLkFS2AhVjNkfBElAshV6f/Dvb3QC0bxEk8DsD/78jjAZTZZhFIxgABrc+zuqeIABpL0FJxAA2NDhYgK1pJAIULmLToABNolhrxgsTCzACGcOhAQXpiwLGoEYnsWQxd4R+vv9//ffX0ElP0YPCduw4X9SxhiHk2KMehAMsNWD2EISqu4rptxvFAJcD/78/fc7aAQGSKDK4h0X5QB3TQgRTMj9mBGlmIQBTNLGRUH9PwTBAcmCTPBOKIos1qYohPv761e01IBtcA952JAIYlgpxtYZxDF6iRbO4DYuQjGmLDLxHWmclQFDloGJDTQGhyDggAXSAUJJddgVo4rhJIahYiYUAgGgYqAAgxHoeRA6/Il10oI0gJau/v/+/f8/0swx3tQJVvwXNBRIRFIe/opBI5eQKT4GTNm/4AFTOIHIf2gSYOI3SAeCgE7q/wWP5IAtQJJlYEAb5yZpjHxUMX0Uk75MhgQAHUkYVUxIMY6JCexTE/9RAVoXEEUOlBiYkAkmRLMLYyQQm2IMMZzEcFMMbiUgCNiIJiTo2LDJkjA3gVh2g9SahRqKKou2QuP//9/Q+AePzmFbxIGmGNIFwqtuZChGXvXCgEUJ2rjob7iOv1hkUfXiNXl0bHDEA3DLiVgw7BWDq0L6AjxtJdhIHIJgGgUkAbTWJgqBUwLc/QS1OZAIpJ4mqDGCQvz9C01lEALRxEHuj8AIbIrRxHASw08xZBUonIDmQXDlBBmTQZZF04tchmE3GTnsQT1NiEmQ9XAosqPVwGg9OAoGFoyuFx1+e5e+ggCRG3BGNzoNhr1LKKMuXGwsXPg24IxudBr8e5e+Er93aXSj06Dcu8RG/N6l0Y1Og3Dv0tev37+SsHdpdKPT6N6l0b1LA7l3aXSj01DfuzS60Wkw7F1C7wzCdywRtwFndKPTEN+7NLrRaRDuXfoJYxDe2jO60Wl079IoGN3oNLp3iaTdOqMbnQbl3iXM4h/Pbp3RjU6Dbu8SSbt1Rjc6DcK9S9hG5L5DR9YxBvJGNzoNmb1LbCRt7Rm5G50G7d4lYpPo6Ean0b1Lo4oHfu/S6EanQbh3CVrKE7e1Z+RudBrEe5egqYm4rT2jG51G9y6NgtGNTqN7l6iwSWd0o9Ng2rsEWuZB9NaekbvRaXTv0igY3eg0Ckb3Lo3uXRrd6DTU9i6NbnQaZnuXRvpGp6G/d2mkb3Qa6nuXRjc6je5dGt27NIT2Lg3LjU4jau/SsNzoNOT2Lo1udBrZe5eG/0anIbh3aaRvdBrduzQKRjc6je5dot3WnmG/0Wlo7l0a3eg0tPcujW50Gup7l0Y3Og3PvUsjeKPT8Ni7NLrRaXTv0qjiobN3aSRvdBq0e5dG7kan4bJ3aXSj0+jepVEwutFpdO8SvXf0jJSNTkNj79LI3eg0undpFIxudBoFQAAA',
    91: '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',
    92: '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',
    94: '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',
    95: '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',
    96: 0,
    98: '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',
    99: 0,
    106: 0,
    107: 0,
    112: 'Y2BAAmwYgIkY8B0D/MYBRAR4+IQEeDi4+AR4eDg42Li4+EA0CxuQBaJZmIAsHh4WFgYmJgEBuLvefvz6+T2Y+Pjx69ef379//gyif/4GskD0399AFlDkL8P/jx/fwrUJ8XHxCAAJLj4+IMHGxsHFA6ZZgCwQzcQEZgFpBiALru31+88f377//P3rx/efP3///vPr148g+vdPIAtE//4LZAFFfv9n+Pv+PQNWwAEDLCSBrzDwkxCA+Y1HAOw3Dg4eqN+ALBDNxgJkAUW4QL4XItpvDFC/ff/O8BnJb8B44xFAijdgSILjDRR+PBBPsnFAGSwcxMcbAyTefjIwIMcbA/40SRT4TjTAkSY5oGkSwgKLgMKAaL/9hPvtKzFpkg2aJqEsYOLkAuYF4uONAWu8gewBWyYENhtkK8hoMAucuUEsSCYHsuDagHa8fw007PN7kNkgr70H52kQC0j/B7OANAOYhRRZPDzgdIEKSEj2WFP+X+wAlCRFgJbxCIASHjh2wHaBWNCEyMEDtYADkSaBUfLxLZgA2wVkfASlRDALlCLBLIidQBaS37iQAAkJ8TMIEFs+wgD2eGODxhuURXK8/SYt3ggD/PGGAzCM1jijNc5ojTNa44zWOKM1zmiNM1rjjNY4ozXOaI0zWuMMoxoHAA==',
    122: 'Y2CgJuADAZyyXFxcHAxsXDDAAQLYdIBl2djYONjAiplAgAMO8NvBBAcIHQxDBnwGAZyy379//wkmIeAnCODT8fM3WPF/EPgJB0MiIGBxxsXAw0ZAHRuI5GLgACcYPDrA6thYoEazsbGwQZIYw3AG3xm+ElLyG5hQIIzfP3//HlK+A8cdFzhCWQiqA0U8ExsLOFHh1QGUZoIazTACwPefRKelwQB4UFlceNVxwAkWuGIuvOoQSQOnDmyAhWAaHCzgKyrrO151iKTxF66Y2GTwd8C9ykWKOkiGBzdKWAiqg9U+MMAyPEsGMtQNnSYGRe0SYtWxMXCwUdnoUTAKRsEgBjw8RGZ4HuJ0jLSC4evX0TSE1m3lIlIdea0jrtFQHuqACdJ6BRJ8bATUcUB6uExssMYsHxtRxoM1MAzn4ZLvJPdwfw9BXxI5IsrCAuzUsIA7NyxgNm512MFwTSVEdnD+/v2LYP39OzT8xgOvS9hAaYSLA586DphiFhZQJwdpMI6IxDWsGzbAYuE3yZ3gQdJr5iIakKR4QAF9KxFiAUmKqQOoNwjCRbxiNkipwEaKDgZCOpiwsIZMDcJAwmD6T2Bp8n0wjqjxEACgDu4wBBR3bokFwKj/OpgBdVPT6MoBysDoygG00bLRlQMUtmNGVw4wjK4cwJ9ERlcOjK4cwKFudOUAdnVIg3CjKwdGVw7gVje6cmAUjIKRBUZXDlA6uDKahtC6raMrB0YBXjC6coAa7d3RlQNIPdrRlQPYwejKgdGVA4SLhdGVA6MrB0ZXDjCMrhzAkdNHVw6MrhwYXTmAAKMrBygDoysH0EbLRlcOUNiOGV05wDC6cgB/EhldOTC6cgCHutGVA9jVIQ3Cja4cGF05gFvd6MqBUTAKRhYYXTlA6eDKaBpC67aOrhwYBXjB6MoBarR3R1cOIPVoR1cOYAejKwdGVw4QLhZGVw6MrhwYXTnAMLpyAEdOH105MLpyYGivHAAA',
    123: 'Y2AYBaNgFBANeFC5XASV4NXAhUsZKmDBJ8mF2zIWfKZwjUbmKCAD8OHNEFiU8BGXPfjwWcpGbJ7kw6ePjbDTR8EoGAWjYBQMujqA6HbZaB0wCkb7AeToGwWjYBSMglEwaOsABjLrAKL1jYJRMCz7AaTk5VEwCsgpOfkIKuEiLnvgLZHZiM2TXCT0hPlGI3MUDHrAgdKj5SBTHwOZpowCSsFPPLwhnibxNSU4iNfAg0sZA7a0S7g1Q4opo62gUTD4ARs2imR9DGSaMgooBb/x8Eb7AXToBzCM9gNGwSgYBaNgFIyCUUAtMLo6ehSMbDC6OnoUjIJRMApG6wC61gFEt8tG64BRMNoPIEffKBgFo2AUjIJBWwcwkFkHEK1vFIyCYdkPICUvj4JRQE7JObo6ehSMAhqC0dXRQxuMro5mGF0dPQpGAQVgdHX00Aajq6MZRldHj4JRMApGwSgYBaNgmIDR1dGjYGSD0dXRo2AUjIJRMFoH0LUOILpdNloHjILRfgA5+kbBKBgFo2AUDNo6gIHMOoBofaNgFAzLfgApeXkUjAJySs7R1dGjYBTQEIyujh7aYHR1NMPo6uhRMAooAKOro4c2GF0dzTC6OnoUjIJRMAoGMwAA',
};
