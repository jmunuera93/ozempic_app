// ---------- Aprovechar cocinados: lo que se hace de más en una comida o cena y sirve para otra de los días siguientes ----------
// [nombre, cómo empieza el ingrediente, días que aguanta en la nevera, ¿hace falta que conste el modo de cocinarlo?]
const COCINADOS = [
  ['patata', /^patatas?\b/, 2], ['boniato', /^boniatos?\b/, 2], ['calabaza', /^calabaza\b/, 2], ['berenjena', /^berenjenas?\b/, 2], ['judía verde', /^judias? verdes?\b/, 2],
  ['calabacín', /^calabacin(es)?\b/, 2, true], ['zanahoria', /^zanahorias?\b/, 2, true], ['pimiento', /^pimientos?\b/, 2, true], ['brócoli', /^brocoli\b/, 2], ['coliflor', /^coliflor\b/, 2],
  ['arroz', /^arroz\b/, 1], ['quinoa', /^quinoa\b/, 2], ['cuscús', /^cuscus\b/, 2], ['pasta', /^(pasta|macarron(es)?|espaguetis?)\b(?! de (calabacin|tomate|cacahuete|almendra))/, 2],
  ['lentejas', /^lentejas?\b/, 2], ['garbanzos', /^garbanzos?\b/, 2], ['alubias', /^alubias?\b/, 2],
  ['pollo', /^((pechugas?|filetes?|muslos?|contramuslos?) de )?pollo\b/, 2], ['pavo', /^((pechugas?|filetes?) de )?pavo\b/, 2]];
const MODOS = [['al horno', /\bhorno\b|\basad[oa]s?\b/], ['a la plancha', /\bplancha\b/], ['al vapor', /\bvapor\b/], ['cocido', /\bcocid[oa]s?\b|\bhervid[oa]s?\b|\bpure\b/]];
const NO_VALE = /\b(fiambre|lonchas?|bote|conserva|vasito|frit[oa]s?|chips|hamburguesa)\b/;
const llano = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const modo = s => MODOS.find(m => m[1].test(s))?.[0] || null;
function cocinados(r) {
  const plato = llano(r?.nombre), trozos = plato.split(/,| con | y | e /), out = [];
  if (/\b(risotto|paella|caldoso|meloso)\b/.test(plato)) return out;
  for (const i of r?.meal_ingredients || []) {
    const n = llano(i.nombre), todo = n + ' ' + llano(i.nota), b = COCINADOS.find(b => b[1].test(n));
    if (!b || NO_VALE.test(todo) || out.some(x => x.que === b[0])) continue;
    // El modo se busca en el ingrediente y, si no, en el trozo del nombre del plato que lo menciona
    const raiz = llano(b[0]).slice(0, 5), trozo = trozos.find(t => t.includes(raiz)) || '';
    if (NO_VALE.test(trozo) || (b[0] === 'pavo' && /^(pan|tostadas?|tortitas|sandwich)\b/.test(plato))) continue;
    const m = modo(todo) || modo(trozo);
    if (m || !b[3]) out.push({que: b[0], modo: m, dias: b[2]});
  }
  return out;
}
const entreDias = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);
// Recorre las comidas en orden. Cada cocinado se aprovecha una sola vez, siempre en otro día y en otro plato
function seguimiento() {
  let hechos = [];
  const casa = (fecha, r) => cocinados(r).map(c => [c, hechos.find(h => { const d = entreDias(h.fecha, fecha);
    return h.que === c.que && d >= 1 && d <= c.dias && h.id !== r.id && (!h.modo || !c.modo || h.modo === c.modo); })]);
  return {
    sirve: (fecha, r) => casa(fecha, r).some(x => x[1]),
    anotar(fecha, tipo, r) {
      const pares = casa(fecha, r), usos = pares.filter(x => x[1]), nuevos = pares.filter(x => !x[1]);
      hechos = hechos.filter(h => !usos.some(x => x[1] === h));
      hechos.push(...nuevos.map(([c]) => ({...c, fecha, tipo, id: r.id})));
      return usos.map(([c, h]) => { const m = c.modo || h.modo;
        return {de: {fecha: h.fecha, tipo: h.tipo}, a: {fecha, tipo}, texto: c.que + (m && m !== 'cocido' ? ' ' + m : '')}; });
    }
  };
}
// Qué se puede aprovechar en un menú ya hecho. plato(item) devuelve la receta, o nada si se come fuera
function aprovechar(items, plato) {
  const s = seguimiento(), orden = i => i.fecha + (i.tipo === 'cena' ? 1 : 0);
  return items.filter(i => ['comida','cena'].includes(i.tipo) && plato(i)).sort((a, b) => orden(a) < orden(b) ? -1 : 1).flatMap(i => s.anotar(i.fecha, i.tipo, plato(i)));
}

// Menú común de 7 días: al azar entre las recetas menos usadas, sin repetir en el mismo día.
// A veces (no siempre, y como mucho 3 por semana) elige una que aproveche algo cocinado uno o dos días antes
const TIPOS_DIA = ['desayuno','media_manana','comida','merienda','cena'];
const APROVECHAR = .5, MAX_APROVECHAR = 3;
function generar(meals, fechas, azar = Math.random, libre = () => false) {
  const usos = {}, items = [], cocina = seguimiento();
  let aprovechados = 0;
  for (const fecha of fechas) {
    const hoy = new Set();
    for (const tipo of TIPOS_DIA) {
      if (libre(fecha, tipo)) { items.push({fecha, tipo, meal_id: null}); continue; }
      const principal = tipo === 'comida' || tipo === 'cena';
      let c = meals.filter(m => m.tipos_comida.includes(tipo) || (tipo === 'media_manana' && m.tipos_comida.includes('merienda')));
      if (c.some(m => !hoy.has(m.id))) c = c.filter(m => !hoy.has(m.id));
      const min = Math.min(...c.map(m => usos[m.id] || 0));
      c = c.filter(m => (usos[m.id] || 0) === min);
      if (principal && aprovechados < MAX_APROVECHAR) {
        const sirven = c.filter(m => cocina.sirve(fecha, m));
        if (sirven.length && azar() < APROVECHAR) c = sirven;
      }
      const m = c[Math.floor(azar() * c.length)];
      if (m) { usos[m.id] = min + 1; hoy.add(m.id); if (principal && cocina.anotar(fecha, tipo, m).length) aprovechados++; }
      items.push({fecha, tipo, meal_id: m?.id ?? null});
    }
  }
  return items;
}
// Cantidad de una persona; en día de deporte sin dato: +20 % de hidratos (estimado)
const HIDRATOS = /^(pan$|avena|arroz|quinoa|pasta|patata|boniato|tortitas|fajitas)/i;
function cantidad(i, p, deporte) {
  const base = i[`p${p}_normal`];
  if (!deporte) return {v: base, est: p === 2 && i.p2_estimada};
  if (i[`p${p}_deporte`] != null) return {v: i[`p${p}_deporte`]};
  if (base == null || !HIDRATOS.test(i.nombre)) return {v: base, est: p === 2 && i.p2_estimada};
  return {v: i.unidad === 'ud' ? Math.round(base * 2.4) / 2 : Math.round(base * 1.2 / 5) * 5, est: true};
}
if (typeof module !== 'undefined') module.exports = {generar, cantidad, cocinados, aprovechar};
