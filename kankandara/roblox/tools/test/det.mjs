// 두 언어의 삼각함수는 마지막 자리가 다를 수 있다. 비교 시험에서만 같은 식으로 계산하게 바꾼다(det.luau와 한 줄씩 같다).
const sqrt = Math.sqrt, floor = Math.floor, PI = Math.PI, T = PI * 2;
const sin = x => { x = x - T * floor(x / T + .5); const y = x * x; let s = 0; for (let k = 27; k >= 3; k -= 2) s = -(1 + s) * y / (k * (k - 1)); return x * (1 + s); };
const cos = x => { x = x - T * floor(x / T + .5); const y = x * x; let s = 0; for (let k = 28; k >= 2; k -= 2) s = -(1 + s) * y / (k * (k - 1)); return 1 + s; };
const at = x => { x = x / (1 + sqrt(1 + x * x)); x = x / (1 + sqrt(1 + x * x)); const y = x * x; let s = 0; for (let k = 41; k >= 1; k -= 2) s = 1 / k - y * s; return 4 * x * s; };
const atan2 = (y, x) => { if (x === 0 && y === 0) return 0; const a = Math.abs(x), b = Math.abs(y); let r = a >= b ? at(b / a) : PI / 2 - at(a / b); if (x < 0) r = PI - r; return y < 0 ? -r : r; };
Object.assign(Math, { sin, cos, atan2, hypot: (a, b, c = 0) => c === 0 ? sqrt(a * a + b * b) : sqrt(a * a + b * b + c * c) });
