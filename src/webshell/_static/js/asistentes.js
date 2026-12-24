/*
	Gestión de asistentes de IAE (webshell 1.5.0): envío del formulario, baja y «Abrir asistente».
	Las reglas (requeridos, «solo estos grupos» con al menos un grupo, id del agente único) las declara el elemento
	webshell.asistente (_ddm/asistentes.ddm) y las revisa el servidor. Se envía JSON para que un error se muestre sin salir
	de la página ni perder lo capturado.
*/
(function () {
	'use strict';
	const MENSAJES = {
		204: 'No tiene permiso para hacer esto.',
		205: 'Este asistente ya no existe.',
		206: 'Otra persona modificó este asistente. Vuelva a abrirlo para continuar.',
		212: 'Ya existe otro asistente con ese id del agente.'
	};
	const $ = (id) => document.getElementById(id);
	const form = () => $('ws_asist_form');
	const vacio = (v) => v === null || v === undefined || String(v).trim() === '';
	let ocupado = false;
	// Renglones de grupos guardados: clave del grupo -> sys_pk del renglón (se leen al cargar el formulario)
	const guardados = {};

	function textoError(e) {
		const m = String((e && e.message) || 'No se pudo completar la operación.');
		if (e && MENSAJES[e.code]) return MENSAJES[e.code];
		if (/duplicate entry/i.test(m)) return /ux_webshell_assistant_group/.test(m) ? 'Ese grupo ya está en la lista de los que lo ven.' : MENSAJES[212];
		const ref = m.match(/^La referencia '([^']+)' no se encontró por su clave/);
		if (ref) return 'No se encontró el grupo que capturó (' + ref[1].replace(/^grupos\[(\d+)\].*$/, (x, i) => 'renglón ' + (Number(i) + 1)) + ').';
		return m.replace(/^\{\d+\}\s*/, '');
	}
	function mostrarError(e) {
		const caja = $('ws_asist_error');
		caja.textContent = textoError(e);
		caja.hidden = false;
		caja.scrollIntoView({ block: 'nearest' });
	}
	function limpiarError() { const c = $('ws_asist_error'); if (c) { c.hidden = true; c.textContent = ''; } }

	// Petición JSON al enlace del elemento; devuelve data o lanza {code, message}
	async function pedir(url, metodo, cuerpo) {
		let r;
		try {
			r = await fetch(url, { method: metodo || 'GET', credentials: 'same-origin', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
		} catch (x) { throw { code: 0, message: 'No hay conexión con el servidor. Lo capturado sigue en la pantalla: inténtelo de nuevo.' }; }
		if (r.status === 204) return null;
		const t = await r.text();
		let j = null;
		try { j = JSON.parse(t); } catch (x) { /* no es JSON */ }
		if (j === null) throw { code: 0, message: /perdido sesión/.test(t) ? 'La sesión terminó. Inicie sesión en otra pestaña y vuelva a intentarlo.' : 'El servidor no pudo completar la operación.' };
		if (j.ok === 0) throw j.error;
		if (!r.ok) throw { code: r.status, message: j.message || (j.error && j.error.message) || 'El servidor no pudo completar la operación.' };
		return 'ok' in j ? j.data : j;
	}

	// Lo capturado, con la forma del elemento
	function leer() {
		const f = form();
		new FormData(f);   // confirma la celda que se está editando
		const v = (n) => (f.elements[n] ? f.elements[n].value.trim() : '');
		const datos = {
			sys_recver: v('sys_recver'),
			name: v('name'),
			agent_id: v('agent_id'),
			description: v('description'),
			icon: v('icon'),
			position: vacio(v('position')) ? 0 : Number(v('position')),
			active: $('chk_active').checked ? 1 : 0,
			everyone: $('rad_todos').checked ? 1 : 0
		};
		// Grupos: sin repetir. Un grupo que ya estaba guardado viaja con el sys_pk de su renglón (aunque se haya quitado y
		// vuelto a agregar): el motor empareja los renglones por su llave y así no intenta insertarlo otra vez.
		const t = $('et_grupos');
		const vistos = {};
		datos.grupos = [];
		(t && t.FormRows ? t.FormRows : []).forEach((r) => {
			const g = (r.grupo && !vacio(r.grupo.groupid)) ? String(r.grupo.groupid).trim() : '';
			if (g === '' || vistos[g]) return;
			vistos[g] = 1;
			const fila = { grupo: { groupid: g } };
			const pk = guardados[g.toLowerCase()];
			if (pk) fila.sys_pk = pk;
			datos.grupos.push(fila);
		});
		return datos;
	}

	async function guardar() {
		if (ocupado) return;
		const f = form(), id = Number(f.getAttribute('data-el-id') || 0), base = f.getAttribute('data-asist-base');
		limpiarError();
		const falta = Array.from(f.querySelectorAll('[required]')).find((c) => c.matches('input,select,textarea') && vacio(c.value));
		if (falta) { falta.focus(); falta.reportValidity(); return; }
		ocupado = true;
		document.body.classList.add('ws-asist-ocupado');
		try {
			await pedir(base + (id || '_new') + '/', 'POST', leer());
			sessionStorage.setItem('ws_asist_aviso', 'Se guardó el asistente.');
			window.onbeforeunload = null;
			window.location.href = base;
		} catch (e) {
			ocupado = false;
			document.body.classList.remove('ws-asist-ocupado');
			mostrarError(e);
		}
	}

	function filaActual() {
		const t = $(asistentes.tabla);
		return t && t.DataArray ? t.DataArray[t.CurrentRowIndex()] : null;
	}

	async function eliminar(id) {
		const f = form();
		const base = f ? f.getAttribute('data-asist-base') : asistentes.base;
		const texto = (f && f.__el && f.__el.meta.operations.delete && f.__el.meta.operations.delete.confirm) || '¿Eliminar el asistente? Sus usuarios dejarán de verlo en la barra.';
		id = id || (f ? f.getAttribute('data-el-id') : '');
		if (!id) return;
		if (!(await Induxsoft.dialog.confirm(texto, { okText: 'Eliminar', cancelText: 'No', danger: true }))) return;
		limpiarError();
		try {
			await pedir(base + id + '/delete/', 'POST', {});
			sessionStorage.setItem('ws_asist_aviso', 'Se eliminó el asistente.');
			window.location.href = base;
		} catch (e) { mostrarError(e); }
	}

	// Abre el asistente en una pestaña del entorno (si ya está abierta, pasa al frente) o en el marco principal
	function abrir(id) {
		let guid = '', titulo = '';
		const f = form();
		if (f) { guid = f.getAttribute('data-asist-guid'); titulo = f.elements.name.value; }
		else {
			const t = $(asistentes.tabla);
			const r = (t && t.DataArray ? t.DataArray : []).find((x) => String(x.sys_pk) === String(id)) || filaActual();
			if (r) { guid = r.sys_guid; titulo = r.name; }
		}
		if (!guid) return;
		const url = '/!/webshell/asistente/' + encodeURIComponent(guid) + '/';
		const w = window.top;
		try {
			if (w.WebShellTabs && w.WebShellTabs.enabled) { w.WebShellTabs.open(url, { title: titulo }); return; }
			if (w.top_screen) { w.top_screen.load(url); return; }
		} catch (x) { /* fuera del entorno */ }
		window.location.href = url;
	}

	// Barra de acciones de V12: a qué registro se aplica una acción
	function actual() {
		const f = form();
		if (f) return { item_id: Number(f.getAttribute('data-el-id') || 0) || '', context: {} };
		const r = filaActual();
		return { item_id: r ? r.sys_pk : '', context: {} };
	}
	function lista(tabla, base) {
		asistentes.tabla = tabla;
		asistentes.base = base;
		const t = $(tabla);
		if (t) t.setAttribute('html-encode', 'true');
	}

	// «Todos los usuarios» apaga la captura de grupos (se conservan por si se regresa a «Solo estos grupos»)
	function visible() {
		const c = $('ws_asist_grupos');
		if (c) c.classList.toggle('ws-asist-apagado', $('rad_todos').checked);
	}

	document.addEventListener('DOMContentLoaded', () => {
		const a = sessionStorage.getItem('ws_asist_aviso');
		if (a) { sessionStorage.removeItem('ws_asist_aviso'); setTimeout(() => { try { Induxsoft.dialog.toast(a, { type: 'success' }); } catch (x) { } }, 50); }
		const f = form();
		if (f) {
			try { JSON.parse($('et_grupos').getAttribute('data') || '[]').forEach((r) => { if (r.sys_pk && r.grupo && r.grupo.groupid) guardados[String(r.grupo.groupid).toLowerCase()] = r.sys_pk; }); } catch (x) { }
			f.addEventListener('submit', (ev) => { ev.preventDefault(); guardar(); });
			['rad_todos', 'rad_grupos'].forEach((id) => $(id).addEventListener('change', visible));
		}
	});

	window.asistentes = { guardar, eliminar, abrir, actual, lista, pedir, mostrarError, limpiarError };
})();
