// Menú común de 7 días: al azar entre las recetas menos usadas, sin repetir en el mismo día
const TIPOS_DIA = ['desayuno','media_manana','comida','merienda','cena'];
function generar(meals, fechas, azar = Math.random) {
  const usos = {}, items = [];
  for (const fecha of fechas) {
    const hoy = new Set();
    for (const tipo of TIPOS_DIA) {
      let c = meals.filter(m => m.tipos_comida.includes(tipo) || (tipo === 'media_manana' && m.tipos_comida.includes('merienda')));
      if (c.some(m => !hoy.has(m.id))) c = c.filter(m => !hoy.has(m.id));
      const min = Math.min(...c.map(m => usos[m.id] || 0));
      c = c.filter(m => (usos[m.id] || 0) === min);
      const m = c[Math.floor(azar() * c.length)];
      if (m) { usos[m.id] = min + 1; hoy.add(m.id); }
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
if (typeof module !== 'undefined') module.exports = {generar, cantidad};
