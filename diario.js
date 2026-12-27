const SINTOMAS = ['hinchazón','ardor','gases','dolor','cambios en el tránsito'];
const hoyF = () => iso(new Date());
const opc = (lista, v, vacio = '—') => `<option value="">${vacio}</option>` + lista.map(x => `<option value="${x}" ${String(v) === String(x) ? 'selected' : ''}>${String(x).replace('_',' ')}</option>`).join('');
const diasEntre = (a, b) => Math.round((new Date(b+'T12:00') - new Date(a+'T12:00')) / 864e5);
const mio = async (tabla, id, f) => ok(await db.from(tabla).select('*').eq('user_id', id).eq('fecha', f));

async function diario(f = hoyF()) {
  const id = await yo(), m = await menu(f), list = await meals();
  const fb = await mio('meal_feedback', id, f), log = (await mio('daily_logs', id, f))[0] || {sintomas: []};
  const p = ok(await db.from('profiles').select('*').eq('id', id).single());
  const ciclo = p.registra_ciclo ? ok(await db.from('cycle_log').select('*').eq('user_id', id).lte('inicio', f).order('inicio', {ascending: false}).limit(1))[0] : null;
  const planned = TIPOS.map(tipo => {
    const it = m?.menu_items.find(i => i.fecha === f && i.tipo === tipo), o = it?.menu_overrides.find(x => x.user_id === id);
    const meal = list.find(x => x.id === (o ? o.meal_id : it?.meal_id));
    return {tipo, meal, old: fb.find(x => x.tipo === tipo)};
  });
  main(`<h1>Diario</h1><input id="f" type="date" value="${f}" max="${hoyF()}">${planned.map(x => `<div class="card t-${x.tipo}" data-t="${x.tipo}"><small>${ICONOS[x.tipo]} ${label(x.tipo)}</small><br><b>${esc(x.meal?.nombre || 'Sin menú')}</b><select class="v">${opc(['bien','regular','mal','otra_cosa'], x.old?.valoracion, '¿Cómo ha sentado?')}</select><input class="nt" placeholder="Nota o qué comiste" value="${esc(x.old?.nota)}" style="margin-top:8px"></div>`).join('')}
  <div class="card"><b>El día</b><select id="dia">${opc(['bien','regular','mal'], log.dia, '¿Cómo ha ido?')}</select><div class="chips" style="margin-top:10px">${SINTOMAS.map(s => `<label class="chip"><input type="checkbox" value="${s}" ${log.sintomas.includes(s) ? 'checked' : ''}>${s}</label>`).join('')}</div>
  <label>Cansancio (1 a 5)<select id="ca">${opc([1,2,3,4,5], log.cansancio)}</select></label><label>Estrés (1 a 5)<select id="es">${opc([1,2,3,4,5], log.estres)}</select></label><input id="tx" placeholder="Algo más sobre el día" value="${esc(log.texto)}" style="margin-top:8px"></div>
  ${p.registra_ciclo ? `<div class="card"><b>Ciclo</b><br><small>${ciclo ? `Día ${diasEntre(ciclo.inicio, f) + 1} del ciclo` : 'Sin registros'}</small><div class="row"><button class="sec" id="ini">Empieza la regla</button><button class="sec" id="fin">Termina</button></div></div>` : ''}<button id="g">Guardar el día</button>`);
  $('#f').onchange = e => e.target.value && diario(e.target.value).catch(fail);
  if (p.registra_ciclo) {
    $('#ini').onclick = async () => { const {error} = await db.from('cycle_log').upsert({user_id: id, inicio: f}); error ? fail(error) : diario(f); };
    $('#fin').onclick = async () => { if (!ciclo) return alert('Marca primero el inicio.'); const {error} = await db.from('cycle_log').update({fin: f}).eq('user_id', id).eq('inicio', ciclo.inicio); error ? fail(error) : alert('Guardado'); };
  }
  $('#g').onclick = async () => {
    try {
      for (const x of planned) {
        const c = $(`[data-t="${x.tipo}"]`), valoracion = c.querySelector('.v').value || null, nota = c.querySelector('.nt').value.trim() || null;
        if (valoracion || nota) ok(await db.from('meal_feedback').upsert({user_id: id, fecha: f, tipo: x.tipo, meal_id: x.old ? x.old.meal_id : x.meal?.id ?? null, valoracion, nota}));
        else if (x.old) ok(await db.from('meal_feedback').delete().eq('user_id', id).eq('fecha', f).eq('tipo', x.tipo));
      }
      ok(await db.from('daily_logs').upsert({user_id: id, fecha: f, dia: $('#dia').value || null, sintomas: [...document.querySelectorAll('.chip input:checked')].map(c => c.value), cansancio: +$('#ca').value || null, estres: +$('#es').value || null, texto: $('#tx').value.trim() || null}));
      alert('Guardado');
    } catch (e) { fail(e); }
  };
}

// Coincidencias: proporción de días malos con cada factor, comparada con la media
function pistas(logs, fb, cycles, list) {
  const dias = [...new Set([...logs, ...fb].map(x => x.fecha))].map(f => {
    const l = logs.find(x => x.fecha === f), c = fb.filter(x => x.fecha === f), factores = new Set();
    if (l?.estres >= 4) factores.add('estrés alto');
    if (l?.cansancio >= 4) factores.add('cansancio alto');
    if (cycles.some(r => f >= r.inicio && f <= (r.fin || r.inicio))) factores.add('regla');
    c.filter(x => x.valoracion !== 'otra_cosa').forEach(x => list.find(m => m.id === x.meal_id)?.meal_ingredients.forEach(i => factores.add(i.nombre)));
    return {mal: l?.dia === 'mal' || !!l?.sintomas.length || c.some(x => x.valoracion === 'mal'), factores};
  });
  const media = dias.filter(d => d.mal).length / dias.length;
  return [...new Set(dias.flatMap(d => [...d.factores]))].map(k => { const con = dias.filter(d => d.factores.has(k)); return {k, n: con.length, mal: con.filter(d => d.mal).length}; })
    .filter(x => x.n >= 3 && x.mal >= 2 && x.mal / x.n > media).sort((a, b) => b.mal / b.n - a.mal / a.n).slice(0, 8);
}

async function progreso() {
  const id = await yo(), list = await meals();
  const q = async (t, col) => ok(await db.from(t).select('*').eq('user_id', id).order(col, {ascending: false}).limit(1000));
  const w = (await q('weight_log', 'fecha')).reverse(), ps = pistas(await q('daily_logs', 'fecha'), await q('meal_feedback', 'fecha'), await q('cycle_log', 'inicio'), list);
  let graf = '<small>Apunta al menos dos pesos para ver la gráfica.</small>';
  if (w.length > 1) {
    const kg = w.map(x => +x.kg), min = Math.min(...kg), max = Math.max(...kg), total = diasEntre(w[0].fecha, w.at(-1).fecha) || 1;
    graf = `<svg viewBox="-6 -6 312 112" style="width:100%"><polyline fill="none" stroke="var(--green)" stroke-width="3" stroke-linejoin="round" points="${w.map(x => `${diasEntre(w[0].fecha, x.fecha) / total * 300},${max === min ? 50 : (max - x.kg) / (max - min) * 100}`).join(' ')}"/></svg><small>De ${kg[0]} a ${kg.at(-1)} kg (mínimo ${min}, máximo ${max})</small>`;
  }
  const d = new Date(); d.setDate(d.getDate() - 30);
  main(`<h1>Progreso</h1><div class="card"><b>Peso</b>${graf}<div class="row"><input id="kg" inputmode="decimal" placeholder="kg hoy"><button id="pw">Apuntar</button></div></div>
  <div class="card"><b>Pistas</b>${ps.map(x => `<div class="ing">${esc(x.k)} <small>mal en ${x.mal} de ${x.n} días</small></div>`).join('') || '<br><small>Aún no hay datos suficientes.</small>'}<br><small>Son coincidencias, no un diagnóstico. La app no sustituye a un profesional de la salud.</small></div>
  <div class="card"><b>Informe para una IA</b><label>Desde<input id="de" type="date" value="${iso(d)}"></label><label>Hasta<input id="ha" type="date" value="${hoyF()}"></label><select id="qn"><option value="yo">Solo yo</option><option value="otro">La otra persona</option><option value="dos">Los dos</option></select><button id="inf">Descargar informe</button><small>La app no envía nada. Revisa el texto libre antes de compartirlo.</small></div>
  <a class="btn sec" href="#catalogo">Catálogo</a><a class="btn sec" href="#perfil">Perfil</a>`);
  $('#pw').onclick = async () => {
    const kg = Number($('#kg').value.replace(',', '.'));
    if (!(kg > 20 && kg < 300)) return alert('Escribe un peso válido en kg.');
    const {error} = await db.from('weight_log').upsert({user_id: id, fecha: hoyF(), kg}); error ? fail(error) : progreso().catch(fail);
  };
  $('#inf').onclick = () => informe(id, $('#de').value, $('#ha').value, $('#qn').value, list).catch(fail);
}

async function informe(id, de, ha, quien, list) {
  const people = ok(await db.from('profiles').select('*').order('persona')).filter(p => quien === 'dos' || (p.id === id) === (quien === 'yo'));
  const rango = async (t, p) => ok(await db.from(t).select('*').eq('user_id', p).gte('fecha', de).lte('fecha', ha).order('fecha'));
  const items = ok(await db.from('menu_items').select('*, menu_overrides(*)').gte('fecha', de).lte('fecha', ha).order('fecha'));
  const receta = x => list.find(m => m.id === x);
  const out = {explicacion: {menu: 'Comida prevista por día; cambiado indica una sustitución individual', feedback: 'Valoración de cada comida (bien, regular, mal, otra_cosa) y nota', diario: 'Valoración del día, síntomas, cansancio y estrés de 1 a 5, texto libre', deporte: 'Días con deporte', peso: 'kg', ciclo: 'Inicio y fin de la regla', recetas: 'Ingredientes por persona; en días de deporte sin dato se sumó un 20 % estimado de hidratos'}, desde: de, hasta: ha, personas: [], recetas: {}};
  for (const p of people) {
    const sin = rows => rows.map(({user_id, meal_id, ...r}) => ({...r, ...(meal_id && {comida: receta(meal_id)?.nombre})}));
    out.personas.push({persona: p.persona, objetivo: p.objetivo,
      menu: items.map(it => { const o = it.menu_overrides.find(x => x.user_id === p.id), r = receta(o ? o.meal_id : it.meal_id);
        if (r) out.recetas[r.nombre] = r.meal_ingredients.map(i => `${i.nombre}: ${i[`p1_normal`] ?? '?'} / ${i.p2_normal ?? '?'} ${i.unidad ?? ''}`);
        return {fecha: it.fecha, tipo: it.tipo, comida: (o ? o.fuera_de_casa : it.fuera_de_casa) ? 'libre o fuera de casa' : r?.nombre, cambiado: !!o}; }),
      feedback: sin(await rango('meal_feedback', p.id)), diario: sin(await rango('daily_logs', p.id)), peso: sin(await rango('weight_log', p.id)),
      deporte: (await rango('sport_days', p.id)).map(x => x.fecha),
      ciclo: ok(await db.from('cycle_log').select('inicio, fin').eq('user_id', p.id).gte('inicio', de).lte('inicio', ha))});
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], {type: 'text/plain'}));
  a.download = `informe-${de}-${ha}.txt`; a.click();
}
if (typeof module !== 'undefined') module.exports = {pistas};
