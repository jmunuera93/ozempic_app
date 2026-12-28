const db = supabase.createClient('https://abtwcbyxcvspzwavkrfx.supabase.co','sb_publishable_V7l4UthBhWabwHA6o1JjLA_XL4hjIkH', {global: {fetch: async (url, opt = {}) => {
  const lectura = (opt.method || 'GET') === 'GET' && String(url).includes('/rest/'), k = 'datos:' + url;
  try {
    const r = await fetch(url, opt);
    if (lectura && r.ok) try { localStorage.setItem(k, await r.clone().text()); } catch {}
    return r;
  } catch (e) {
    const guardado = lectura && localStorage.getItem(k);
    if (guardado) return new Response(guardado, {headers: {'Content-Type': 'application/json'}});
    throw e;
  }
}}});
const sesion = async () => {
  const {data: {session}} = await db.auth.getSession();
  if (session) { localStorage.setItem('uid', session.user.id); return session.user.id; }
  return navigator.onLine ? null : localStorage.getItem('uid');
};
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const main = h => $('#m').innerHTML = h;
const ok = ({data, error}) => { if (error) throw error; return data; };
const fail = e => alert('No se ha podido completar: ' + e.message);
const NAV = {hoy:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.500 19 5"/>',
  semana:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  diario:'<path d="M5 4a2 2 0 0 1 2-2h12v18H7a2 2 0 0 0-2 2zM9 7h6M9 11h6"/>',
  compra:'<path d="M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2"/>',
  progreso:'<path d="M4 20h16M6 16l4-5 4 3 5-8"/>'};
const TIPOS = ['desayuno','media_manana','comida','merienda','cena'];
const label = t => t === 'media_manana' ? 'media mañana' : t;
const norm = s => s.trim().toLowerCase();
const meals = async () => ok(await db.from('meals').select('*, meal_ingredients(*)').order('nombre'));

function login() {
  $('#n').hidden = true;
  main('<h1>Menús</h1><input id="e" type="email" placeholder="Email" autocomplete="username"><input id="p" type="password" placeholder="Contraseña" autocomplete="current-password"><button id="b">Entrar</button>');
  $('#b').onclick = async () => {
    const {error} = await db.auth.signInWithPassword({email: $('#e').value.trim(), password: $('#p').value});
    if (error) alert('Email o contraseña incorrectos, o no hay conexión.'); else route();
  };
}

async function catalogo() {
  const list = await meals();
  main(`<h1>Catálogo</h1><small>${list.length} recetas</small><label class="btn">Importar JSON<input id="f" type="file" accept=".json,application/json" hidden></label><button id="x">Exportar copia</button><button id="nr">Nueva receta</button><div id="prev"></div><input id="q" placeholder="Buscar receta"><div id="l" style="display:grid;gap:8px"></div>`);
  const paint = () => $('#l').innerHTML = list.filter(m => norm(m.nombre).includes(norm($('#q').value))).map(m =>
    `<details class="card"><summary>${esc(m.nombre)}</summary><small>${m.tipos_comida.map(label).join(', ')}</small>${m.meal_ingredients.map(i =>
    `<div>${esc(i.nombre)} <small>${[i.p1_normal, i.p2_normal].map(v => v ?? '—').join(' / ')} ${esc(i.unidad)} ${esc(i.nota)}${i.p2_estimada ? ' (2.ª estimada)' : ''}</small></div>`).join('')}<button data-e="${m.id}">Editar</button></details>`).join('');
  $('#q').oninput = paint; paint();
  $('#nr').onclick = () => editar();
  $('#l').onclick = e => e.target.dataset.e && editar(list.find(m => m.id === e.target.dataset.e));
  $('#x').onclick = () => exportar(list);
  $('#f').onchange = e => preview(e.target.files[0], list).catch(fail);
}

async function preview(file, list) {
  const data = JSON.parse(await file.text());
  if (!Array.isArray(data.recetas)) throw Error('El archivo no tiene una lista de recetas.');
  const seen = new Set(list.map(m => norm(m.nombre))), nuevas = [];
  let dup = 0, bad = 0;
  for (const r of data.recetas) {
    if (!r.nombre?.trim() || !r.tipos_comida?.length || !r.tipos_comida.every(t => TIPOS.includes(t)) || !Array.isArray(r.ingredientes) || !r.ingredientes.every(i => i.nombre)) bad++;
    else if (seen.has(norm(r.nombre))) dup++;
    else { seen.add(norm(r.nombre)); nuevas.push(r); }
  }
  $('#prev').innerHTML = `<div class="card">Nuevas: ${nuevas.length}. Duplicadas: ${dup}. Con errores: ${bad}.<br><small>${nuevas.map(r => esc(r.nombre)).join('<br>')}</small>${nuevas.length ? '<button id="ok">Guardar las nuevas</button>' : ''}</div>`;
  if (nuevas.length) $('#ok').onclick = async e => {
    e.target.disabled = true;
    try { for (const r of nuevas) await guardar(r); } catch (err) { fail(err); }
    catalogo().catch(fail);
  };
}

async function guardar(r) {
  const {id} = ok(await db.from('meals').insert({nombre: r.nombre.trim(), tipos_comida: r.tipos_comida, origen: r.origen,
    calorias: r.calorias, proteinas_g: r.macros?.proteinas_g, hidratos_g: r.macros?.hidratos_g, grasas_g: r.macros?.grasas_g}).select().single());
  const rows = r.ingredientes.map(i => {
    const row = {meal_id: id, nombre: i.nombre, unidad: i.unidad, categoria: i.categoria_compra ?? null, p2_estimada: !!i.persona_2_estimada};
    const notas = i.nota ? [i.nota] : [];
    for (const [p, k] of [[1,'persona_1'], [2,'persona_2']]) for (const d of ['normal','deporte']) {
      const v = i.cantidades?.[k]?.[d] ?? null;
      row[`p${p}_${d}`] = typeof v === 'number' ? v : null;
      if (typeof v === 'string') notas.push(`P${p}: ${v}`);
    }
    row.nota = notas.join('; ') || null;
    return row;
  });
  const {error} = await db.from('meal_ingredients').insert(rows);
  if (error) { await db.from('meals').delete().eq('id', id); throw error; }
}

function exportar(list) {
  const recetas = list.map(m => ({nombre: m.nombre, tipos_comida: m.tipos_comida, origen: m.origen, calorias: m.calorias,
    macros: {proteinas_g: m.proteinas_g, hidratos_g: m.hidratos_g, grasas_g: m.grasas_g},
    ingredientes: m.meal_ingredients.map(i => ({nombre: i.nombre, unidad: i.unidad, categoria_compra: i.categoria, nota: i.nota, persona_2_estimada: i.p2_estimada,
      cantidades: {persona_1: {normal: i.p1_normal, deporte: i.p1_deporte}, persona_2: {normal: i.p2_normal, deporte: i.p2_deporte}}}))}));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({version: 1, recetas}, null, 1)], {type: 'application/json'}));
  a.download = 'copia-catalogo.json'; a.click();
}

async function perfil() {
  const {data: {user}} = await db.auth.getUser();
  const p = ok(await db.from('profiles').select('*').eq('id', user.id).single());
  main(`<h1>Perfil</h1><label>Nombre<input id="no" value="${esc(p.nombre)}"></label><label>Objetivo<input id="ob" value="${esc(p.objetivo)}"></label><label><input id="ci" type="checkbox" ${p.registra_ciclo ? 'checked' : ''}> Registrar el ciclo menstrual</label><button id="g">Guardar</button><button class="sec" id="cc">Copia de seguridad completa</button><button class="sec" id="s">Cerrar sesión</button>`);
  $('#g').onclick = async () => {
    const {error} = await db.from('profiles').update({nombre: $('#no').value, objetivo: $('#ob').value, registra_ciclo: $('#ci').checked}).eq('id', user.id);
    error ? fail(error) : alert('Guardado');
  };
  $('#cc').onclick = () => copiaCompleta().catch(fail);
  $('#s').onclick = async () => { localStorage.removeItem('menu-offline'); await db.auth.signOut(); localStorage.clear(); login(); };
}

async function route() {
  if (!navigator.onLine) return verOffline();
  if (!await sesion()) return login();
  const v = location.hash.slice(1) || 'hoy';
  const tabs = ['hoy','semana','diario','compra','progreso'];
  const on = tabs.includes(v) ? v : /^(dia|semana)=/.test(v) ? 'semana' : v === 'compra=1' ? 'compra' : 'progreso';
  $('#n').hidden = false;
  $('#n').innerHTML = tabs.map(t => `<a href="#${t}" class="${t === on ? 'on' : ''}"><svg viewBox="0 0 24 24">${NAV[t]}</svg>${t[0].toUpperCase() + t.slice(1)}</a>`).join('');
  if (v === 'catalogo') return catalogo().catch(fail);
  if (v === 'perfil') return perfil().catch(fail);
  if (v === 'hoy') return dia(iso(new Date())).catch(fail);
  if (v.startsWith('semana')) return semana(v === 'semana=1' ? 1 : 0).catch(fail);
  if (v.startsWith('dia=')) return dia(v.slice(4)).catch(fail);
  if (v === 'diario') return diario().catch(fail);
  if (on === 'progreso') return progreso().catch(fail);
  if (v.startsWith('compra')) return compra(v === 'compra=1' ? 1 : 0).catch(fail);
  if (v === 'compra') return compra().catch(fail);
  const fase = {hoy: 4, semana: 4, diario: 5, compra: 6, progreso: 5}[on];
  main(`<h1>${on[0].toUpperCase() + on.slice(1)}</h1><p class="muted">Llegará en la fase ${fase}.</p>${on === 'progreso' ? '<a class="btn" href="#catalogo">Catálogo</a><a class="btn" href="#perfil">Perfil</a>' : ''}`);
}
addEventListener('hashchange', route);
addEventListener('online', route); addEventListener('offline', route);
route().then(async () => { if (navigator.onLine && (await db.auth.getSession()).data.session) await guardarOffline(); }).catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
