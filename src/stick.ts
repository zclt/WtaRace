// Direcional de uma mão: transforma a posição do polegar em volante, acelerador e freio. Sem navegador, para os testes.
export interface Push { steer: number; gas: boolean; brake: boolean; }

/**
 * x e y vão de -1 a 1 a partir do centro (y negativo é para a frente).
 * O pedal entra com um empurrão claro e só sai perto do meio: assim dá para virar bastante sem perder o acelerador.
 */
export function push(x: number, y: number, was: Push): Push {
  const side = Math.min(1, Math.max(0, Math.abs(x) - 0.14) / 0.66);
  return {
    // Curva suave: perto do centro o volante é mais fino.
    steer: Math.sign(x) * side ** 1.3,
    gas: y < (was.gas ? -0.08 : -0.25),
    brake: y > (was.brake ? 0.12 : 0.3),
  };
}
