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

const COLOR = {bien:'#2f9e6e', regular:'#e9a23b', mal:'#d9534f'};
function barra(nombre, v, total, color) {
  return `<div class="ing"><span style="flex:0 0 42%">${nombre}</span><span style="flex:1;align-self:center"><i style="display:block;height:10px;border-radius:5px;width:${total ? v / total * 100 : 0}%;background:${color}"></i></span><small>${v}</small></div>`;
}
function resumen(logs, fb) {
  const dias = [...Array(30)].map((_, n) => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() - 29 + n); return iso(d); });
  const L = logs.filter(x => x.fecha >= dias[0]), F = fb.filter(x => x.fecha >= dias[0]);
  const bloque = (titulo, rows) => { const n = rows.filter(Boolean); return `<div class="card"><b>${titulo}</b>${Object.keys(COLOR).map(k => barra(k, n.filter(v => v === k).length, n.length, COLOR[k])).join('')}</div>`; };
  const media = k => { const v = L.map(x => x[k]).filter(Boolean); return v.length ? (v.reduce((a, b) => a + b) / v.length).toFixed(1) : 0; };
  return `<div class="card"><b>Tus últimos 30 días</b><div style="display:grid;grid-template-columns:repeat(10,1fr);gap:4px;margin:10px 0">${dias.map(f => `<i title="${f}" style="height:22px;border-radius:6px;background:${COLOR[L.find(x => x.fecha === f)?.dia] || 'var(--bg)'}"></i>`).join('')}</div><small>Cada cuadro es un día: verde bien, naranja regular, rojo mal, vacío sin registro. El último es hoy.</small></div>
  ${bloque('Cómo han ido los días', L.map(x => x.dia))}${bloque('Cómo han sentado las comidas', F.map(x => x.valoracion))}
  <div class="card"><b>Síntomas (días)</b>${SINTOMAS.map(s => barra(s, L.filter(x => x.sintomas.includes(s)).length, L.length, '#8b6fd6')).join('')}</div>
  <div class="card"><b>Media de 1 a 5</b>${barra('cansancio', media('cansancio'), 5, '#3d7fc4')}${barra('estrés', media('estres'), 5, '#e5678a')}</div>`;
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

// series: [{color, puntos:[[fecha, valor]]}]
function grafica(series, desde, hasta, min, max) {
  const X = f => 34 + diasEntre(desde, f) / (diasEntre(desde, hasta) || 1) * 270, Y = v => 100 - (v - min) / ((max - min) || 1) * 88;
  const corta = f => f.slice(8) + '/' + f.slice(5, 7);
  return `<svg class="chart" viewBox="0 0 312 124">${[min, max].map(v => `<line x1="34" x2="304" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--muted)" opacity=".25"/><text x="0" y="${Y(v) + 4}">${+v.toFixed(1)}</text>`).join('')}${series.map(s => `<polyline fill="none" stroke="${s.color}" stroke-width="3" stroke-linejoin="round" points="${s.puntos.map(p => X(p[0]) + ',' + Y(p[1])).join(' ')}"/>${s.puntos.map(p => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="3.5" fill="${s.color}"/>`).join('')}`).join('')}<text x="34" y="120">${corta(desde)}</text><text x="304" y="120" text-anchor="end">${corta(hasta)}</text></svg>`;
}

async function progreso() {
  const id = await yo(), list = await meals();
  const q = async (t, col) => ok(await db.from(t).select('*').eq('user_id', id).order(col, {ascending: false}).limit(1000));
  const w = (await q('weight_log', 'fecha')).reverse(), logs = await q('daily_logs', 'fecha'), fb = await q('meal_feedback', 'fecha');
  const ps = pistas(logs, fb, await q('cycle_log', 'inicio'), list);
  const d = new Date(); d.setHours(12); d.setDate(d.getDate() - 29);
  const desde = iso(d), ult = [...Array(30)].map((_, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return iso(x); });
  const kg = w.map(x => +x.kg);
  const peso = w.length ? `<b style="font-size:28px">${kg.at(-1)} kg</b>${w.length > 1 ? `<small>${+(kg.at(-1) - kg[0]).toFixed(1)} kg desde el primer registro</small>` : ''}${grafica([{color: 'var(--green)', puntos: w.map(x => [x.fecha, +x.kg])}], w[0].fecha, w.at(-1).fecha, Math.min(...kg) - 1, Math.max(...kg) + 1)}` : '<small>Apunta tu primer peso.</small>';
  const rec = fb.filter(x => x.fecha >= desde && x.valoracion);
  const barras = [['bien', '#2f9e6e'], ['regular', '#e9a23b'], ['mal', '#d9534f'], ['otra_cosa', '#8b6fd6']].map(([v, c]) => { const n = rec.filter(x => x.valoracion === v).length;
    return `<div class="bar" style="--c:${c}"><span>${v.replace('_', ' ')}</span><div><i style="display:block;width:${rec.length ? n / rec.length * 100 : 0}%"></i></div><b>${n}</b></div>`; }).join('');
  const serie = (k, color) => ({color, puntos: logs.filter(l => l.fecha >= desde && l[k]).map(l => [l.fecha, l[k]]).reverse()});
  main(`<h1>Progreso</h1><div class="card"><b>Peso</b>${peso}<div class="row"><label>Fecha<input id="pf" type="date" value="${hoyF()}" max="${hoyF()}"></label><label>Kilos<input id="kg" inputmode="decimal"></label></div><button id="pw">Apuntar peso</button></div>
  <div class="card"><b>Comidas, últimos 30 días</b>${barras}</div>
  <div class="card"><b>Cómo han ido los días</b><div class="dias">${ult.map(f => `<i class="${logs.find(l => l.fecha === f)?.dia || ''}">${+f.slice(8)}</i>`).join('')}</div><small>Verde bien, naranja regular, rojo mal.</small></div>
  <div class="card"><b>Estrés y cansancio</b>${grafica([serie('estres', '#d9534f'), serie('cansancio', '#3d7fc4')], desde, hoyF(), 1, 5)}<small>Rojo: estrés. Azul: cansancio.</small></div>
  <div class="card"><b>Pistas</b>${ps.map(x => `<div class="ing">${esc(x.k)} <small>mal en ${x.mal} de ${x.n} días</small></div>`).join('') || '<small>Aún no hay datos suficientes.</small>'}<small>Son coincidencias, no un diagnóstico. La app no sustituye a un profesional de la salud.</small></div>
  <div class="card"><b>Informe para una IA</b><label>Desde<input id="de" type="date" value="${desde}"></label><label>Hasta<input id="ha" type="date" value="${hoyF()}"></label><select id="qn"><option value="yo">Solo yo</option><option value="otro">La otra persona</option><option value="dos">Los dos</option></select><button id="inf">Descargar informe</button><small>La app no envía nada. Revisa el texto libre antes de compartirlo.</small></div>
  <a class="btn sec" href="#catalogo">Catálogo</a><a class="btn sec" href="#perfil">Perfil</a>`);
  $('#pw').onclick = async () => {
    const v = Number($('#kg').value.replace(',', '.')), fecha = $('#pf').value;
    if (!fecha || !(v > 20 && v < 300)) return alert('Revisa la fecha y el peso.');
    const {error} = await db.from('weight_log').upsert({user_id: id, fecha, kg: v}); error ? fail(error) : progreso().catch(fail);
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
