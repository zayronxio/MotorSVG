// Footwear Engine (Fase 5): calzado independiente con articulación y
// deformación limitada.
//
// Cada zapato se construye por partes —suela (segmento trasero y
// segmento de punta, articulados en la articulación metatarsofalángica),
// talón, punta y parte superior— y atraviesa los tres estados de la
// especificación durante la caminata:
//
//   1. apoyo completo: suela plana sobre el suelo;
//   2. elevación del talón: la parte trasera rota sobre la punta del
//      pie, que permanece plantada;
//   3. flexión de la punta: la suela se dobla en la articulación
//      metatarsofalángica durante el despegue, con el segmento de
//      punta todavía plano en el suelo.
//
// Control de contacto: durante el apoyo el pie se desplaza hacia atrás
// a velocidad constante (la del cuerpo que avanza), de modo que
// respecto al suelo —marcas que se mueven a esa misma velocidad— el
// punto de contacto permanece quieto: sin deslizamiento visual.
//
// Todo es función pura de la fase de marcha: determinista.

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

// Fracción del ciclo en apoyo (stance). El resto es balanceo (swing).
export const STANCE_END = 0.62;

// Estado de marcha para una fase de ciclo en [0, 1).
//   xNorm: posición horizontal del tobillo respecto al cuerpo,
//          +1 adelante al tocar el suelo, -1 atrás al despegar.
//          En apoyo varía linealmente: velocidad constante = sin
//          deslizamiento si el suelo se mueve a esa velocidad.
//   liftNorm: elevación del pie en balanceo, 0 en contacto.
//   heelLift / toeFlex: 0..1, el talón se eleva ANTES de que la
//          punta flexione al máximo, como en la marcha real.
export function gaitState(phase) {
  const p = ((phase % 1) + 1) % 1;
  const contact = p < STANCE_END;
  let xNorm, liftNorm;
  if (contact) {
    xNorm = lerp(1, -1, p / STANCE_END);
    liftNorm = 0;
  } else {
    const s = (p - STANCE_END) / (1 - STANCE_END);
    xNorm = lerp(-1, 1, smoothstep(0, 1, s));
    liftNorm = Math.sin(s * Math.PI);
  }
  // Talón: se eleva en la segunda mitad del apoyo.
  const heelLift = smoothstep(0.38, 0.55, p)
    * (1 - smoothstep(STANCE_END, 0.78, p));
  // Punta: flexiona después del talón, máximo en el despegue.
  const toeFlex = smoothstep(0.48, STANCE_END, p)
    * (1 - smoothstep(STANCE_END, 0.8, p));
  // Inclinación global del zapato (rad, + = punta hacia abajo):
  // al tocar el suelo la punta va ligeramente arriba, en apoyo plano
  // es 0, y en balanceo el pie va casi neutro.
  let pitch;
  if (p < 0.12) pitch = lerp(-0.16, 0, smoothstep(0, 0.12, p));
  else if (contact) pitch = 0;
  else pitch = lerp(0.12, -0.16, smoothstep(STANCE_END, 1, p));
  const state = !contact ? 'vuelo'
    : toeFlex > 0.45 ? 'flexion-punta'
    : heelLift > 0.08 ? 'elevacion-talon'
    : 'apoyo-completo';
  return { phase: p, contact, state, xNorm, liftNorm, heelLift, toeFlex, pitch };
}

// Geometría local del tenis en unidades H, origen en el tobillo,
// x hacia adelante (punta), y hacia abajo. Alto de calzado 0.30 H
// según la ficha: de la parte superior (-0.10) a la suela (0.20).
export const SHOE = {
  soleY: 0.20,          // cara inferior de la suela
  soleTopY: 0.145,      // cara superior de la suela
  heelX: -0.17,         // extremo del talón
  toeX: 0.30,           // extremo de la punta
  ballX: 0.13,          // articulación metatarsofalángica
  topY: -0.10,          // parte superior (cuello del tenis)
};

const rot = ([x, y], a) => [
  x * Math.cos(a) - y * Math.sin(a),
  x * Math.sin(a) + y * Math.cos(a),
];

// Puntos clave del zapato ya deformados, en px de pantalla.
//   ankle: posición del tobillo [x, y]
//   Hpx: px por H (270 en la chica)
//   gait: resultado de gaitState (o valores equivalentes)
// El segmento de punta permanece plano mientras hay contacto; la
// parte trasera rota sobre el punto de apoyo de la punta (ball)
// cuando el talón se eleva, y la suela se dobla ahí (toeFlex).
export function shoeGeometry({ ankle, Hpx, gait }) {
  const heelAngle = gait.heelLift * 0.62;        // rotación trasera
  const toeAngle = gait.pitch; // punta plana en el suelo al despegar
  const ball = [SHOE.ballX, SHOE.soleY];         // punto de apoyo
  // Parte trasera: rota sobre ball con heelAngle (+ pitch global).
  const rear = ([x, y]) => {
    const r = rot([x - ball[0], y - ball[1]], heelAngle + gait.pitch);
    return [ankle[0] + (ball[0] + r[0]) * Hpx,
      ankle[1] + (ball[1] + r[1]) * Hpx];
  };
  // Punta: rota sobre ball solo con su ángulo (plana en contacto).
  const toe = ([x, y]) => {
    const r = rot([x - ball[0], y - ball[1]], toeAngle);
    return [ankle[0] + (ball[0] + r[0]) * Hpx,
      ankle[1] + (ball[1] + r[1]) * Hpx];
  };
  const S = SHOE;
  return {
    ball: [ankle[0] + ball[0] * Hpx, ankle[1] + ball[1] * Hpx],
    // Suela trasera (talón -> articulación) y suela de punta.
    soleRear: [
      rear([S.heelX, S.soleTopY]), rear([S.ballX, S.soleTopY]),
      rear([S.ballX, S.soleY]), rear([S.heelX + 0.015, S.soleY]),
    ],
    soleToe: [
      toe([S.ballX, S.soleTopY]), toe([S.toeX - 0.03, S.soleTopY - 0.012]),
      toe([S.toeX, S.soleY - 0.035]), toe([S.toeX - 0.035, S.soleY]),
      toe([S.ballX, S.soleY]),
    ],
    // Talón (contrafuerte) y parte superior trasera.
    heelCounter: [
      rear([S.heelX - 0.012, S.soleTopY]), rear([S.heelX - 0.02, -0.02]),
      rear([-0.1, S.topY]), rear([-0.02, S.topY + 0.015]),
      rear([0.02, 0.02]), rear([0.05, S.soleTopY]),
    ],
    upperRear: [
      rear([-0.1, S.topY]), rear([0.06, S.topY + 0.03]),
      rear([S.ballX, 0.045]), rear([S.ballX, S.soleTopY]),
      rear([0.0, S.soleTopY]), rear([-0.06, 0.0]),
    ],
    // Punta (puntera) y parte superior delantera.
    toeCap: [
      toe([S.ballX, 0.045]), toe([0.22, 0.075]),
      toe([S.toeX - 0.015, 0.115]), toe([S.toeX - 0.03, S.soleTopY]),
      toe([S.ballX, S.soleTopY]),
    ],
    // Franja decorativa lateral.
    stripe: [
      rear([-0.14, 0.125]), rear([0.0, 0.045]),
      toe([0.17, 0.085]), toe([0.08, 0.13]), rear([-0.06, 0.14]),
    ],
    // Cordones: tres líneas sobre el empeine.
    laces: [0.0, 0.045, 0.09].map((dx) => [
      rear([0.015 + dx, -0.045 + dx * 0.55]),
      rear([0.075 + dx, -0.01 + dx * 0.55]),
    ]),
    heelBottom: rear([S.heelX + 0.015, S.soleY]),
    toeBottom: toe([S.toeX - 0.035, S.soleY]),
  };
}

const shade = (c, f) => [c[0] * f, c[1] * f, c[2] * f, c[3]];

// Lista de dibujo del tenis (blanco con verde, como la ficha).
export function shoeDrawList({ ankle, Hpx, gait, far = false }) {
  const g = shoeGeometry({ ankle, Hpx, gait });
  const white = far ? shade([252, 250, 246, 255], 0.86) : [252, 250, 246, 255];
  const green = far ? shade([52, 176, 110, 255], 0.8) : [52, 176, 110, 255];
  const soleCol = far ? shade([52, 176, 110, 255], 0.68) : shade([52, 176, 110, 255], 0.88);
  const laceCol = far ? shade([210, 208, 200, 255], 0.9) : [210, 208, 200, 255];
  return [
    { type: 'poly', pts: g.heelCounter, fill: white },
    { type: 'poly', pts: g.upperRear, fill: white },
    { type: 'poly', pts: g.toeCap, fill: white },
    { type: 'poly', pts: g.stripe, fill: green },
    ...g.laces.map((pts) => ({ type: 'line', pts, stroke: laceCol, width: 7 })),
    { type: 'poly', pts: g.soleRear, fill: soleCol },
    { type: 'poly', pts: g.soleToe, fill: soleCol },
  ];
}
