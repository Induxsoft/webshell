/*!
 * induxsoft.v12.captura.js — módulo común de captura de partidas de V12 (window.V12Capture)
 * Receta: v12_qa/docs/guia-captura-v12.md (D112, 2026-12-24). Entregas 1 a 3 de su sección 7.
 * Requiere EdiTable 2.0.0-beta.9 (induxsoft.controls.editable.js) e InputKey 2 (induxsoft.controls.js).
 *
 * Reglas que cuida (receta §1 y §6):
 *  - La respuesta del servidor va al OBJETO de la partida que la pidió (nunca por índice); si ya no está, se descarta.
 *  - Una respuesta tardía no mueve el cursor ni pisa lo que el usuario escribió después.
 *  - Nada de _printRows: solo se pintan las celdas que cambiaron (la celda en edición no se toca).
 *  - Se va a una celda por su campo, nunca por posición.
 *  - Código igual a uno entra aunque sea parte de otros; si no existe se abre el buscador (Esc deja todo igual);
 *    si el usuario ya siguió, el código queda pendiente y se avisa.
 *  - Teclas: F4, F8, F12, Ctrl+D, Ctrl+V, Ctrl+Supr; Enter/Tab/Mayús los resuelve EdiTable (enter-mode, skip-readonly).
 *  - Modo Lector (botón en la barra de la tabla), teclas al pie de la tabla y mensajes junto a la tabla (sin alert).
 *
 * El texto que ve el usuario va en español (interfaz de V12); los identificadores, en inglés.
 */
(function (global) {
  'use strict';
  if (global.V12Capture) return;

  const VERSION = '0.1.3';
  const SRC = 'v12capture';
  const addNative = (t, type, fn, capture) => EventTarget.prototype.addEventListener.call(t, type, fn, capture);
  const removeNative = (t, type, fn, capture) => EventTarget.prototype.removeEventListener.call(t, type, fn, capture);

  // ------------------------------------------------------------------ rutas con punto (como EditTable._dcLeer/_dcPoner)
  const isPath = (o, k) => typeof k === 'string' && k.includes('.') && !(o && typeof o === 'object' && Object.hasOwn(o, k));
  function get(o, k) {
    if (o == null) return undefined;
    if (!isPath(o, k)) return o[k];
    let x = o;
    for (const p of k.split('.')) { if (x == null || typeof x !== 'object' || !Object.hasOwn(x, p)) return undefined; x = x[p]; }
    return x;
  }
  function set(o, k, v) {
    if (o == null || typeof o !== 'object') return;
    if (!isPath(o, k)) { o[k] = v; return; }
    const ps = k.split('.'); let x = o;
    for (let i = 0; i < ps.length - 1; i++) { if (x[ps[i]] == null || typeof x[ps[i]] !== 'object') x[ps[i]] = {}; x = x[ps[i]]; }
    x[ps[ps.length - 1]] = v;
  }
  const clone = (o) => (o == null ? {} : JSON.parse(JSON.stringify(o)));
  function leaves(o, pre, out) {
    Object.entries(o || {}).forEach(([k, v]) => {
      if (k.startsWith('__')) return;
      if (v !== null && typeof v === 'object' && !Array.isArray(v)) leaves(v, pre + k + '.', out);
      else out.set(pre + k, v);
    });
    return out;
  }
  const str = (v) => (v == null ? '' : String(v));
  const lc = (v) => str(v).trim().toLowerCase();
  const blank = (v) => v == null || String(v).trim() === '';
  const same = (a, b) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '') || str(a) === str(b);

  // ------------------------------------------------------------------ estilos (una vez)
  function css() {
    if (document.getElementById('v12cap-css')) return;
    const s = document.createElement('style');
    s.id = 'v12cap-css';
    s.textContent = [
      '.v12cap-bar{display:flex;gap:.5rem;align-items:center;justify-content:flex-end;padding:.25rem 0;font:inherit;font-size:.9em}',
      '.v12cap-bar button{font:inherit;padding:.15rem .6rem;border:1px solid #8a8a8a;border-radius:3px;background:transparent;color:inherit;cursor:pointer}',
      '.v12cap-bar button[aria-pressed="true"]{background:#c62828;border-color:#c62828;color:#fff}',
      '.v12cap-msg{min-height:1.3em;padding:.2rem 0;font-size:.9em}',
      '.v12cap-msg[data-kind="error"]{color:#c62828}',
      '.v12cap-msg[data-kind="warn"]{color:#a15c00}',
      '.v12cap-keys{font-size:.8em;opacity:.8;padding:.15rem 0;display:flex;flex-wrap:wrap;gap:.25rem 1rem}',
      '.v12cap-keys kbd{font:inherit;font-weight:600;border:1px solid currentColor;border-radius:3px;padding:0 .25rem;opacity:.9}'
    ].join('\n');
    document.head.appendChild(s);
  }

  // ------------------------------------------------------------------ la captura de una tabla
  class Capture {
    constructor(et, opts) {
      if (!et || et.tagName !== 'EDIT-TABLE') throw new Error('V12Capture.attach: se esperaba un <edit-table>');
      this.et = et;
      this.o = Object.assign({
        mode: 'lines',
        codeField: 'producto.codigo',
        descField: 'producto.descripcion',
        qtyField: 'cantidad',
        priceField: null,             // con fetchPrice: el precio de lista se vuelve a consultar al cambiar cantidad o unidad
        unitField: null,
        notesField: 'notas',
        editable: null,
        tabMode: null,                // 'cells': Tab y Mayús+Tab pasan por todas las celdas visibles (EdiTable tab-mode); sin él, por las que se capturan
        readings: false,              // true: una lectura del lector de códigos entra como producto aunque el cursor no esté en Código
        tabAfterCode: null,           // con tabMode 'cells': a dónde va Tab al terminar de escribir un código (p. ej. 'unidad'); sin él, a la celda de al lado
        lookup: {},
        keepOnChange: ['cantidad', 'notas'],
        clearOnChange: [],            // p. ej. ['lote', 'caducidad', 'serie'] (receta 1.2)
        initialQty: 1,
        includedEditable: null,       // por omisión [qtyField, notesField]
        notifyField: null,            // campo con el que se avisa rowchange tras llenar (element.client recalcula); por omisión qtyField
        edited: null,                 // (row, field, info): la celda que cambió el usuario, antes que element.client y calc
        reader: undefined,
        keysLegend: true,
        toolbar: true,
        autofocus: undefined
      }, opts || {});
      const o = this.o;
      o.lookup = Object.assign({ key: 'codigo', text: 'descripcion', search: 'codigo|descripcion|codbar1|codbar2|codbar3', columns: 'codigo,descripcion', captions: 'Código,Descripción' }, o.lookup || {});
      if (!o.exactFields) o.exactFields = [o.lookup.key, 'codbar1', 'codbar2', 'codbar3'];
      if (!o.descKey) o.descKey = o.lookup.text || 'descripcion';
      if (!o.includedEditable) o.includedEditable = [o.qtyField, o.notesField].filter(Boolean);
      if (!o.notifyField) o.notifyField = o.qtyField;
      this.lines = (o.mode !== 'fixed');
      this.state = new Map();          // objeto de la partida → solicitud {text, state, prev, hadProduct, ...}
      this.touch = new WeakMap();      // objeto → Map(campo → número de cambio del usuario)
      this.manualPrice = new WeakSet();
      this.errors = new WeakMap();     // objeto → Set(campo) con error de validación puesto por focusError
      this.tick = 0;
      this.seq = 0;
      this.busy = false;               // buscador u otra ventana abierta
      this.queue = [];
      this.decision = null;
      this.reader = false;
      this.listeners = [];
      this.ready = new Promise((res) => { this._res = res; });
      this._wait();
    }

    // ---------------------------------------------------------------- arranque
    _wait() {
      const et = this.et;
      // los atributos de la receta (§6.2) antes de que EdiTable termine de iniciarse
      const want = this.lines
        ? { 'auto-confirm': 'true', 'enter-mode': 'next-cell', 'skip-readonly': 'true' }
        : { 'auto-confirm': 'true', 'enter-mode': 'down', 'skip-readonly': 'true' };
      if (this.o.tabMode) want['tab-mode'] = this.o.tabMode;
      Object.entries(want).forEach(([k, v]) => { if (!et.hasAttribute(k)) et.setAttribute(k, v); });
      if (!et.hasAttribute('tab-exit')) et.setAttribute('tab-exit', 'false');   // element.client lo enciende si falta: Tab al final debe agregar renglón
      let n = 0;
      const go = () => {
        if (this.detached) return;
        if (Array.isArray(et.Columns) && et.Columns.length && Array.isArray(et.DataArray) && et._table) { this._init(); return; }
        if (++n > 400) { console.warn('V12Capture: el edit-table no terminó de iniciarse'); return; }
        setTimeout(go, 25);
      };
      go();
    }
    _init() {
      const et = this.et, o = this.o;
      css();
      // propiedades por si EdiTable ya había leído sus atributos
      try { et.EnterMode = et.getAttribute('enter-mode'); } catch (e) { }
      et.SkipReadonly = true;
      if (et.hasAttribute('tab-mode')) et.TabMode = et.getAttribute('tab-mode');
      et.autoConfirm = true;
      if ('TabExit' in et) et.TabExit = false;
      if (!this.lines) { et.AutoAddRow = false; et.AutoDelRow = false; }
      // columnas: las de `editable` se capturan en ese orden; las demás son de solo lectura (skip-readonly las salta)
      if (Array.isArray(o.editable) && o.editable.length) {
        et.Columns.forEach((c) => {
          if (!c || !c.field) return;
          const k = o.editable.indexOf(c.field);
          if (k >= 0) { c.readonly = 'false'; c['tab-order'] = String(k + 1); }
          else c.readonly = 'true';
        });
      }
      this._hookEvents();
      this._k = (e) => this._onKey(e);
      this._p = (e) => this._onPaste(e);
      this._d = (e) => this._onDblClick(e);
      addNative(et, 'keydown', this._k, true);
      addNative(et, 'paste', this._p, true);
      addNative(et, 'dblclick', this._d, true);
      this._rc = (e) => this._onRowChange(e);
      et.addEventListener('rowchange', this._rc);   // EdiTable deja pasar rowchange como evento DOM
      // edited: en la fase de captura, para correr antes que los demás oyentes de rowchange (element.client recalcula
      // ahí los virtual y pisaría lo escrito en una columna calculada, p. ej. %Descuento)
      this._ed = (e) => this._onEdited(e);
      addNative(et, 'rowchange', this._ed, true);
      this._ui();
      if (this.lines) this._picker();
      // RV-2: sin renglones no hay celda donde empezar (clic, flechas, F4 e Insert no hacen nada). EdiTable solo agrega el
      // renglón vacío a las tablas con name (_dcIniciar); a las demás (precios por cliente) se lo pone aquí, sin eventos
      if (this.lines && et.AutoAddRow !== false && !et.ReadOnly && !et.ShowAsTree && !(et.DataArray || []).length) {
        try { et.InsertRow(undefined, true); } catch (x) { }
      }
      const stored = this._readStored();
      this.setReader(o.reader !== undefined ? !!o.reader : stored);
      this.inited = true;
      this._res(this);
      const af = (o.autofocus !== undefined ? o.autofocus : !this.lines);
      if (af) setTimeout(() => this.focusFirst(), 0);
    }
    // Events[...] de EdiTable tiene un solo manejador por evento: se encadena el que hubiera y el que se ponga después.
    _hookEvents() {
      const ev = this.et.Events, self = this;
      const mine = {
        beforeupdatecell: (e) => this._beforeUpdate(e)
      };
      this._saved = {};
      Object.keys(mine).forEach((k) => {
        let other = ev[k];
        this._saved[k] = other;
        const fn = function (e) {
          if (typeof other === 'function') other.call(this, e);
          if (e && e.cancel) return;
          mine[k](e);
        };
        Object.defineProperty(ev, k, {
          configurable: true, enumerable: true,
          get() { return self.detached ? other : fn; },
          set(f) { other = f; }
        });
      });
    }
    _ui() {
      const et = this.et;
      if (this.o.toolbar && this.lines) {
        const bar = document.createElement('div');
        bar.className = 'v12cap-bar';
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'v12cap-reader';
        b.textContent = 'Lector';
        b.title = 'Modo Lector: al entrar un producto el cursor pasa al código del siguiente renglón';
        b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', () => { this.setReader(!this.reader); this._refocus(); });
        bar.appendChild(b);
        et.parentNode.insertBefore(bar, et);
        this.bar = bar; this.readerBtn = b;
      }
      const msg = document.createElement('div');
      msg.className = 'v12cap-msg';
      msg.setAttribute('role', 'status');
      msg.setAttribute('aria-live', 'polite');
      const after = et.nextSibling;
      et.parentNode.insertBefore(msg, after);
      this.msg = msg;
      if (this.o.keysLegend) {
        const k = document.createElement('div');
        k.className = 'v12cap-keys';
        const items = this.lines
          ? [['Enter', 'avanza'], ['Mayús+Tab', 'regresa'], ['F4', 'buscar producto'], ['F8', 'cliente, proveedor o almacén'], ['F12', 'nota'], ['Ctrl+D', 'copiar abajo'], ['Ctrl+V', 'pegar de Excel'], ['Ctrl+Supr', 'quitar renglón']]
          : [['Enter', 'baja'], ['Mayús+Enter', 'sube'], ['Tab', 'siguiente'], ['Mayús+Tab', 'anterior']];
        if (!this.o.headerLookup || !this.o.headerLookup.F8) { const i = items.findIndex((x) => x[0] === 'F8'); if (i >= 0) items.splice(i, 1); }
        k.innerHTML = items.map(([a, b]) => '<span><kbd>' + a + '</kbd> ' + b + '</span>').join('');
        msg.parentNode.insertBefore(k, msg.nextSibling);
        this.legend = k;
      }
    }
    _picker() {
      const L = this.o.lookup;
      const ik = document.createElement('input-key');
      ik.className = 'v12cap-picker';
      ik.setAttribute('data-key', L.key);
      ik.setAttribute('data-search', L.key);
      ik.setAttribute('data-text', L.text);
      ik.setAttribute('data-source', this._url(L.source || '', '@search', true));
      ik.setAttribute('columns', L.columns);
      if (L.captions) ik.setAttribute('colcaptions', L.captions);   // input-key lee colcaptions (con captions salían los nombres de los campos)
      ik.setAttribute('autoselect', 'exact');
      ik.setAttribute('hidden-input', 'false');
      ik.setAttribute('box-title-text', L.title || 'Buscar producto');
      if (L.nodata) ik.setAttribute('box-nodata-text', L.nodata);   // opcional: el texto de «sin resultados» de la pantalla de antes
      ik.setAttribute('control-styles', '#container{display:none !important}');
      document.body.appendChild(ik);   // fuera del formulario: no se envía ni lo vigila element.client
      // Al abrirse solo (código que no entró) ya se tiene la respuesta: la primera búsqueda del buscador la usa en lugar
      // de volver a esperar al servidor. Las búsquedas que haga el usuario en la ventana van al servidor como siempre.
      const proto = Object.getPrototypeOf(ik);
      ik.request = (url, ok, fail, signal) => {
        const c = this._ikCache;
        if (c) { this._ikCache = null; setTimeout(() => ok(clone(c)), 0); return; }
        return proto.request.call(ik, url, ok, fail, signal);
      };
      this.ik = ik;
    }

    // ---------------------------------------------------------------- utilidades de la tabla
    get rows() { return this.et.DataArray; }
    indexOf(row) { return (typeof row === 'number') ? row : this.rows.indexOf(row); }
    colIndex(field) { return this.et.Columns.findIndex((c) => c && c.field === field); }
    tdOf(idx, field) {
      const tr = this.et.GetTrByIndex(idx);
      if (!tr) return null;
      const k = this.colIndex(field);
      return k < 0 ? null : (tr.querySelectorAll('td:not(.et-sel-col)')[k] || null);
    }
    ensureRow(idx) {
      if (this.rows[idx] == null || typeof this.rows[idx] !== 'object') this.rows[idx] = {};
      return this.rows[idx];
    }
    cur() {
      const et = this.et;
      const td = et.CurrentTd && et.CurrentTd();
      if (!td) return null;
      const cd = et.GetColumnDefOfTd(td);
      const idx = et.RowIndexOfTd(td);
      const row = this.rows[idx];
      if (row && this.hasCode(row)) { this._ult = row; this._ultIdx = idx; }   // la última partida con producto (current)
      return { td, field: cd ? cd.field : null, idx, row, editing: !!et.EdiTable.GetInput() };
    }
    hasCode(row) { return !!row && !blank(get(row, this.o.codeField)); }
    hasProduct(row) { const s = this.state.get(row); return this.hasCode(row) && !s; }
    isIncluded(row) { try { return !!(row && this.o.isIncluded && this.o.isIncluded(row)); } catch (e) { return false; } }
    focusCell(row, field) {
      const idx = this.indexOf(row);
      if (idx < 0) return false;
      const td = this.tdOf(idx, field);
      if (!td) return false;
      this.et.CellFocus(td);
      return true;
    }
    focusFirst() {
      const order = (typeof this.et.getCaptureOrder === 'function') ? this.et.getCaptureOrder() : [];
      const f = this.lines ? this.o.codeField : order[0];
      if (!f || !this.rows.length) return false;
      let i = 0;
      if (this.lines) { i = this.rows.findIndex((r) => !this.hasCode(r)); if (i < 0) { this.et.AddRow(); i = this.rows.length - 1; } }
      return this.focusCell(i, f);
    }
    _firstEmpty() {
      let i = this.rows.findIndex((r) => !this.hasCode(r));
      if (i < 0 && this.et.AutoAddRow) {
        // InsertRow no agrega a DataArray si la tabla no tiene valores predeterminados: el índice es el que sigue al último
        i = this.rows.length;
        if (i >= this.et.TRCount()) this.et.InsertRow(undefined, true);
      }
      return i;
    }
    _nextCode(idx) {
      if (idx + 1 >= this.et.TRCount()) {
        if (!this.et.AutoAddRow) return this.focusCell(idx, this.o.codeField);
        this.et.InsertRow(undefined, true);
      }
      return this.focusCell(idx + 1, this.o.codeField);
    }
    _refocus() { if (this._last) this.focusCell(this._last.row, this._last.field); }
    // Confirma la celda abierta (y lo que su BeforeUpdateCell dejó encargado). false si EdiTable no la aceptó.
    confirmOpen() {
      const et = this.et;
      const input = et.EdiTable.GetInput();
      if (!input) return true;
      const td = input.closest('td');
      const ok = et.ConfirmEdit(td);
      this._flush();
      return ok !== false;
    }
    say(text, kind) {
      if (!this.msg) return;
      this.msg.textContent = text || '';
      if (kind) this.msg.setAttribute('data-kind', kind); else this.msg.removeAttribute('data-kind');
    }

    // Escribe sin eventos (stopfire) y pinta solo las celdas que cambiaron.
    commit(idx, before, work) {
      const et = this.et;
      const a = leaves(before, '', new Map()), b = leaves(work, '', new Map());
      const changed = [];
      b.forEach((v, k) => { if (!a.has(k) || !same(a.get(k), v)) changed.push([k, v]); });
      a.forEach((v, k) => { if (!b.has(k) && !blank(v)) changed.push([k, '']); });
      changed.forEach(([k, v]) => et.UpdateDataMember(idx, k, v, true));
      // las claves internas (__…) no se pintan ni se envían, pero sí viven en el renglón (p. ej. __reqlote)
      const live = this.rows[idx];
      if (live && work) Object.keys(work).forEach((k) => { if (k.startsWith('__')) live[k] = work[k]; });
      if (changed.length) this.paint(idx, before);
      return changed.length;
    }
    paint(idx, before) {
      const et = this.et, row = this.rows[idx];
      const tr = et.GetTrByIndex(idx);
      if (!tr || !row) return;
      const tds = tr.querySelectorAll('td:not(.et-sel-col)');
      const sel = et.EdiTable.GetSelector();
      et.Columns.forEach((cd, k) => {
        if (!cd || !cd.field) return;
        const td = tds[k];
        if (!td) return;
        const v = get(row, cd.field);
        if (before && same(get(before, cd.field), v)) return;
        if (td.querySelector('input,select,textarea')) return;      // la celda que se está editando no se pisa
        if (sel && td.contains(sel)) { sel.textContent = str(v); return; }
        if (cd.template) { try { et.SetTdValue(td, et.applyTemplate(cd.template, row), false, cd); } catch (e) { } return; }
        et.SetTdValue(td, v == null ? '' : v, true, cd);
      });
      tr.classList.toggle('v12cap-included', this.isIncluded(row));
    }
    // element.client.js recalcula la fila con rowchange; se avisa con un campo que no es clave de referencia
    _notify(idx) {
      const row = this.rows[idx];
      try {
        this.et.dispatchEvent(new CustomEvent('rowchange', { bubbles: true, composed: true, detail: { index: idx, row, field: this.o.notifyField, source: SRC } }));
      } catch (e) { }
      this._rowsChanged();
    }
    // Gancho edited (0.1.1): el módulo de la entidad recibe una copia de la partida con lo que escribió el usuario y el
    // campo; lo que cambie en ella (también claves __) se escribe en la partida y se pinta, sin otro rowchange. Después
    // siguen element.client (recalcula la fila) y calc, como siempre. Solo para cambios del usuario (no los de V12Capture).
    _onEdited(e) {
      const d = e.detail || {};
      if (d.source === SRC || typeof this.o.edited !== 'function' || !d.field) return;
      const row = d.row || this.rows[d.index];
      const idx = this.rows.indexOf(row);
      if (!row || idx < 0) return;
      const before = clone(row), work = clone(row);
      try { this.o.edited(work, d.field, { index: idx, value: get(row, d.field) }); } catch (x) { console.error('V12Capture.edited', x); return; }
      this.commit(idx, before, work);
    }
    _rowsChanged() { if (typeof this.o.onRowsChange === 'function') { try { this.o.onRowsChange(this.rows); } catch (e) { console.error('V12Capture.onRowsChange', e); } } }
    _calc(idx) {
      if (typeof this.o.calc !== 'function') return 0;
      const row = this.rows[idx];
      if (!row) return 0;
      const before = clone(row), work = clone(row);
      try { this.o.calc(work); } catch (e) { console.error('V12Capture.calc', e); return 0; }
      return this.commit(idx, before, work);
    }

    // ---------------------------------------------------------------- pendientes
    pending() {
      const out = [];
      this.state.forEach((s, row) => { const i = this.rows.indexOf(row); if (i >= 0) out.push({ row: i, code: s.text, field: s.field, state: s.state }); });
      return out.sort((a, b) => a.row - b.row);
    }
    _pendingChanged() {
      [...this.state.keys()].forEach((r) => { if (this.rows.indexOf(r) < 0) this.state.delete(r); });
      if (typeof this.o.onPendingChange === 'function') { try { this.o.onPendingChange(this.pending()); } catch (e) { console.error(e); } }
    }
    _markPending(req, message) {
      const i = this.rows.indexOf(req.row);
      if (i < 0) return;
      req.message = message;
      try { this.et.SetCellError(i, req.field, message); } catch (e) { }
      this.say(message, 'warn');
      this._pendingChanged();
    }
    _clearState(row, field) {
      const i = this.rows.indexOf(row);
      const s = this.state.get(row);
      this.state.delete(row);
      if (i >= 0) {
        try { this.et.ClearCellError(i, (s && s.field) || field || this.o.codeField); } catch (e) { }
      }
      this._pendingChanged();
    }

    // ---------------------------------------------------------------- código y descripción
    // BeforeUpdateCell del código o de la descripción: lo escrito no se guarda como cambio (element.client no dispara su
    // búsqueda por referencia); el módulo lo pone sin eventos y lo busca, guardando el OBJETO de la partida.
    _beforeUpdate(e) {
      const o = this.o;
      if (!this.lines || !e || !e.coldef) return;
      const f = e.coldef.field;
      if (f !== o.codeField && f !== o.descField) return;
      const idx = this.et.RowIndexOfTd(e.td);
      if (idx < 0) return;
      const row = this.ensureRow(idx);
      const curVal = str(get(row, f));
      const typed = str(e.text).trim();
      const st = this.state.get(row);
      if (this.isIncluded(row)) { e.text = curVal; this.decision = 'none'; this.say('Partida de otro documento: solo se cambian la cantidad y las notas.', 'warn'); return; }
      if (typed === '') {
        this.decision = 'clear';
        if (st) { const p = st.prev; this.state.delete(row); this._pendingChanged(); this._later(() => { this._restore(row, p); }); e.text = curVal; }
        return;
      }
      if (!st && lc(typed) === lc(curVal)) { e.text = curVal; this.decision = 'same'; return; }   // mismo código: no se toca
      if (st && st.state === 'searching' && st.text === typed) { e.text = curVal; this.decision = 'lookup'; return; }
      e.text = curVal;
      this.decision = 'lookup';
      this._later(() => this._lookup(row, f, typed, {}));
    }
    _later(fn) { this.queue.push(fn); queueMicrotask(() => this._flush()); }
    _flush() { const q = this.queue.splice(0); q.forEach((fn) => { try { fn(); } catch (e) { console.error('V12Capture', e); } }); }
    _restore(row, prev) {
      const i = this.rows.indexOf(row);
      if (i < 0 || !prev) return;
      const before = clone(row), work = clone(row);
      set(work, this.o.codeField, prev.code ?? '');
      if (this.o.descField) set(work, this.o.descField, prev.desc ?? '');
      this.commit(i, before, work);
      try { this.et.ClearCellError(i, this.o.codeField); this.et.ClearCellError(i, this.o.descField); } catch (e) { }
    }
    _url(source, text, raw) {
      const L = this.o.lookup;
      const t = raw ? text : encodeURIComponent(text);
      if (source.includes('@search')) return raw ? source : source.replace('@search', t);
      return source + (source.includes('?') ? '&' : '?') + 'f.' + L.search + '__like=' + t;
    }
    async _fetch(text, ctx) {
      if (typeof this.o.fetchProduct === 'function') return await this.o.fetchProduct(text, ctx);
      const r = await fetch(this._url(this.o.lookup.source || '', text, false), { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
      const j = await r.json();
      return Array.isArray(j) ? j : (j && (j.data || j.rows || j.items)) || [];
    }
    _exact(list, text, field) {
      const t = lc(text);
      const keys = (field === this.o.descField) ? [this.o.descKey].concat(this.o.exactFields) : this.o.exactFields;
      const val = (r, k) => (r[k] !== undefined ? r[k] : r[String(k).toLowerCase()]);
      const ex = (list || []).filter((r) => r && keys.some((k) => lc(val(r, k)) === t && t !== ''));
      // el mismo producto puede venir repetido (codigo y codbar iguales)
      const seen = new Set();
      return ex.filter((r) => { const k = lc(val(r, this.o.lookup.key)); if (seen.has(k)) return false; seen.add(k); return true; });
    }
    _lookup(row, field, typed, extra) {
      const o = this.o;
      const idx = this.rows.indexOf(row);
      if (idx < 0) return null;
      const st = this.state.get(row);
      const req = {
        id: ++this.seq, row, field, text: typed, state: 'searching',
        prev: st ? st.prev : { code: get(row, o.codeField), desc: o.descField ? get(row, o.descField) : undefined },
        hadProduct: st ? st.hadProduct : this.hasCode(row),
        tick: this.tick, keep: (extra && extra.keep) || null, read: this._readText === typed
      };
      this._readText = null;
      this.state.set(row, req);
      const before = clone(row), work = clone(row);
      set(work, field, typed);
      this.commit(idx, before, work);
      try { this.et.ClearCellError(idx, field); } catch (e) { }
      this._pendingChanged();
      if (extra && extra.noFetch) return req;
      this._fetch(typed, { field, row }).then((list) => this._arrived(req, list, null), (err) => this._arrived(req, null, err));
      return req;
    }
    _arrived(req, list, err) {
      if (this.detached || this.state.get(req.row) !== req) return;          // otra búsqueda la reemplazó
      const idx = this.rows.indexOf(req.row);
      if (idx < 0) { this.state.delete(req.row); this._pendingChanged(); return; }   // la partida ya no está
      if (lc(get(req.row, req.field)) !== lc(req.text)) { this.state.delete(req.row); this._pendingChanged(); return; }
      if (err) { req.state = 'error'; this._markPending(req, 'No se pudo consultar «' + req.text + '» (renglón ' + (idx + 1) + '). Enter o F4 en su celda para reintentar.'); return; }
      const ex = this._exact(list, req.text, req.field);
      if (ex.length === 1) { this._apply(req, ex[0], {}); return; }
      req.list = Array.isArray(list) ? list : [];
      req.state = (list && list.length) ? 'ambiguous' : 'notfound';
      if (!req.read && this._userOn(idx)) { this._pick(req.row, req.field, req.text, req, true); return; }
      const what = req.state === 'notfound' ? 'no existe' : 'coincide con varios productos';
      this._markPending(req, 'El código «' + req.text + '» del renglón ' + (idx + 1) + ' ' + what + '; quedó pendiente (F4 en su celda para buscarlo).');
    }
    // ¿Sigue el usuario en ese renglón, sin editar y sin otra ventana? Entonces se le puede abrir el buscador.
    _userOn(idx) {
      if (this.busy) return false;
      const c = this.cur();
      if (!c || c.editing || c.idx !== idx) return false;
      const sh = this.et._shadow;
      return !!(sh && sh.activeElement);
    }
    _apply(req, product, how) {
      const o = this.o, row = req.row;
      const idx = this.rows.indexOf(row);
      if (idx < 0) return false;
      if (this.isIncluded(row)) { this._restore(row, req.prev); this.state.delete(row); this._pendingChanged(); return false; }
      const before = clone(row), work = clone(row);
      const changed = !!req.hadProduct;
      const keep = {};
      if (changed) (o.keepOnChange || []).forEach((f) => { keep[f] = get(before, f); });
      // lo que el usuario escribió en ese renglón después de pedir el producto se respeta
      const t = this.touch.get(row);
      if (t) t.forEach((n, f) => { if (n > req.tick && f !== o.codeField && f !== o.descField) keep[f] = get(before, f); });
      if (req.keep) Object.assign(keep, req.keep);
      if (changed) (o.clearOnChange || []).forEach((f) => set(work, f, ''));
      // otro producto en el renglón: su precio (el de fillRow y después el de lista, fetchPrice), no el del anterior
      if (changed && o.priceField && !(o.priceField in keep)) set(work, o.priceField, '');
      const pv = (k) => (product[k] !== undefined ? product[k] : product[String(k).toLowerCase()]);
      set(work, o.codeField, pv(o.lookup.key) ?? req.text);
      if (o.descField && pv(o.descKey) !== undefined) set(work, o.descField, pv(o.descKey));
      if (typeof o.fillRow === 'function') {
        try { o.fillRow(work, product, { changed, previous: before, index: idx, capture: this.api }); }
        catch (e) { console.error('V12Capture.fillRow', e); }
      }
      if (!changed && !(o.qtyField in keep) && blank(get(before, o.qtyField))) {
        const q = (typeof o.initialQty === 'function') ? o.initialQty(work, product) : o.initialQty;
        if (q !== undefined && q !== null && blank(get(work, o.qtyField))) set(work, o.qtyField, q);
      }
      Object.entries(keep).forEach(([f, v]) => { if (v !== undefined) set(work, f, v); });
      if (typeof o.calc === 'function') { try { o.calc(work); } catch (e) { console.error('V12Capture.calc', e); } }
      this.state.delete(row);
      this.commit(idx, before, work);
      try { this.et.ClearCellError(idx, o.codeField); if (o.descField) this.et.ClearCellError(idx, o.descField); } catch (e) { }
      if (o.priceField && !(o.priceField in keep)) this.manualPrice.delete(row);
      this._pendingChanged();
      if (this.msg && this.msg.getAttribute('data-kind') === 'warn' && !this.pending().some((p) => p.state !== 'searching')) this.say('');
      this._notify(idx);
      // precio de lista del cliente al poner el producto (como addProduct de hoy), a su renglón aunque el cursor siga
      if (o.fetchPrice && o.priceField && !(o.priceField in keep)) this._reprice(row, true);
      return true;
    }
    // Esc mientras el buscador todavía carga (servidor lento): la ventana se cierra en cuanto abre, como si el Esc
    // hubiera llegado a ella; así no se pierde la tecla ni queda una ventana abierta que nadie pidió.
    _escLoading() {
      const pick = this._picking;
      if (!pick || !this.ik || this.ik.IsOpen) return;
      pick.cancel(null);                                   // _pick sigue como si se hubiera cancelado (busy = false)
      const ik = this.ik, t0 = Date.now();
      const back = this.cur();
      const tick = () => {
        if (this._picking && this._picking !== pick) return;   // otro buscador: ese es del usuario
        if (ik.IsOpen) {
          ik.close();
          if (back) this.focusCell(back.row, back.field);
          return;
        }
        if (Date.now() - t0 < 30000) setTimeout(tick, 50);
      };
      tick();
    }
    // Buscador (InputKey 2, pick). auto=true: lo abrió un código que no entró; Esc deja el renglón como estaba.
    async _pick(row, field, text, req, auto, backField) {
      if (!this.ik) return;
      const o = this.o;
      const back = { row, field: backField || field };
      this.busy = true;
      const pick = this._picking = {};
      this._ikCache = (auto && req && Array.isArray(req.list)) ? req.list : null;
      let rec = null;
      const cancel = new Promise((r) => { pick.cancel = r; });
      try { rec = await Promise.race([this.ik.pick(text || '', { autoselect: false }), cancel]); }
      catch (e) { console.error('V12Capture: buscador', e); }
      finally { this.busy = false; this._ikCache = null; if (this._picking === pick) this._picking = null; }
      if (this.detached) return;
      const idx = this.rows.indexOf(row);
      if (idx < 0) return;
      const st = this.state.get(row);
      if (rec) {
        const r = (st && (!req || st === req)) ? st : { row, field, text: text, prev: { code: get(row, o.codeField), desc: get(row, o.descField) }, hadProduct: this.hasCode(row) && !st, tick: this.tick };
        if (st && st !== r) this.state.delete(row);
        const had = r.hadProduct;
        this.state.set(row, r);
        this._apply(r, rec, { picked: true });
        if (!had) { if (this.reader) this._nextCode(idx); else this.focusCell(row, o.qtyField); }
        else this.focusCell(back.row, back.field);
        return;
      }
      if (auto && st && st === req) { this._restore(row, st.prev); this._clearState(row, field); this.say(''); }
      this.focusCell(back.row, back.field);
    }

    // ---------------------------------------------------------------- cambios del usuario
    _onRowChange(e) {
      const d = e.detail || {};
      if (d.source === SRC) return;
      const row = d.row || this.rows[d.index];
      const idx = this.rows.indexOf(row);
      if (!row || idx < 0) return;
      let m = this.touch.get(row);
      if (!m) { m = new Map(); this.touch.set(row, m); }
      m.set(d.field, ++this.tick);
      const ef = this.errors.get(row);
      if (ef && ef.has(d.field)) { ef.delete(d.field); try { this.et.ClearCellError(idx, d.field); } catch (x) { } }
      const o = this.o;
      if (o.priceField && d.field === o.priceField) this.manualPrice.add(row);
      // lo que calc cambió (p. ej. impuestos de la partida) se avisa a element.client para que recalcule el encabezado
      if (this._calc(idx)) this._notify(idx);
      else this._rowsChanged();
      if (o.fetchPrice && o.priceField && (d.field === o.qtyField || (o.unitField && d.field === o.unitField)) && this.hasProduct(row) && !this.manualPrice.has(row)) this._reprice(row);
    }
    async _reprice(row, quiet) {
      const o = this.o;
      const ask = { qty: get(row, o.qtyField), unit: o.unitField ? get(row, o.unitField) : undefined, tick: this.tick };
      let price;
      try { price = await o.fetchPrice(clone(row)); } catch (e) { return; }
      const idx = this.rows.indexOf(row);
      if (idx < 0 || price == null || isNaN(Number(price))) return;
      if (!same(get(row, o.qtyField), ask.qty) || (o.unitField && !same(get(row, o.unitField), ask.unit))) return;   // cambió otra vez: llegará otra respuesta
      if (this.manualPrice.has(row)) return;                                                                              // lo escribió a mano mientras tanto
      const old = Number(get(row, o.priceField));
      if (old === Number(price)) return;
      const before = clone(row), work = clone(row);
      set(work, o.priceField, Number(price));
      if (typeof o.calc === 'function') { try { o.calc(work); } catch (e) { } }
      this.commit(idx, before, work);
      if (!quiet) this.say('El precio del renglón ' + (idx + 1) + ' cambió de ' + old + ' a ' + Number(price) + '.', 'warn');
      this._notify(idx);
    }

    // ---------------------------------------------------------------- teclado
    _stop(e) { e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation(); }
    _onDblClick(e) {
      const c = this.cur();
      if (c && this.lines && this.isIncluded(c.row) && !this.o.includedEditable.includes(c.field)) { this._stop(e); this.say('Partida de otro documento: solo se cambian la cantidad y las notas.', 'warn'); }
    }
    _onKey(e) {
      if (!this.inited || this.detached) return;
      const et = this.et, o = this.o;
      if (this._reading(e)) return;                   // lectura de un lector de códigos
      if (et._f8Pend) return;                         // tecleo rápido en curso: EdiTable repite las teclas en el editor
      const c = this.cur();
      if (!c) return;
      if (this.busy) { this._stop(e); if (e.key === 'Escape') this._escLoading(); return; }
      this._last = { row: c.row, field: c.field };
      const k = e.key;
      const ctrl = (e.ctrlKey || e.metaKey) && !e.altKey;
      const plain = !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey;
      // partida de otro documento: solo cantidad y notas
      if (this.lines && c.row && this.isIncluded(c.row) && !o.includedEditable.includes(c.field) && !c.editing) {
        const starts = (k && k.length === 1 && !ctrl) || k === 'F2' || (k === 'Delete' && !ctrl) || (k === 'Enter' && et.EnterMode === 'current');
        if (starts) { this._stop(e); this.say('Partida de otro documento: solo se cambian la cantidad y las notas.', 'warn'); return; }
      }
      if (k === 'F4' && !e.altKey) { this._stop(e); this._f4(c); return; }
      if (k === 'F8' && !e.altKey) { this._stop(e); this._f8(c); return; }
      if (k === 'F12') { this._stop(e); this._f12(c); return; }
      if (k === 'Escape' && !c.editing) { this._stop(e); return; }            // no hace nada; no sale de la pantalla
      if (ctrl && !e.shiftKey && (k === 'd' || k === 'D')) { this._stop(e); this._ctrlD(c); return; }
      if (ctrl && k === 'Delete' && !c.editing) { this._stop(e); if (this.lines) this._delRow(c); return; }
      if (!this.lines) return;
      if (k === 'Enter' && plain && c.editing && (c.field === o.codeField || c.field === o.descField)) { this._stop(e); this._enterCode(c); return; }
      if (k === 'Enter' && plain && !c.editing && (c.field === o.codeField || c.field === o.descField) && c.row && this.state.get(c.row) && this.state.get(c.row).state !== 'searching') {
        this._stop(e); const st = this.state.get(c.row); this._pick(c.row, st.field, st.text, st, false); return;
      }
      if (k === 'Tab' && plain && c.editing && o.tabAfterCode && c.field === o.codeField) {
        const inp = et.EdiTable.GetInput(), txt = inp ? inp.value.trim() : '';
        if (txt && txt !== String(get(c.row, c.field) ?? '').trim()) setTimeout(() => {
          const d = this.cur();
          if (d && !d.editing && !this.busy && d.idx === c.idx && d.field !== o.codeField) this.focusCell(c.idx, o.tabAfterCode);
        }, 0);
      }
      if (k === 'ArrowDown' && !e.shiftKey && !ctrl) setTimeout(() => this._downToCode(), 0);
    }
    // Lector de códigos: escribe la clave en ráfaga (unos ms por tecla) y la termina en Enter, en Tab o en nada. Antes, si el
    // cursor no estaba en Código, la lectura se perdía; con el cursor en Cantidad quedaba como cantidad. Si cae en una celda
    // que no es de texto libre (notas, lote, serie, caducidad), entra como producto en el primer renglón libre.
    _reading(e) {
      if (!this.lines || !this.o.readings || e.isTrusted === false) return false;         // teclas repetidas por EdiTable: ya se contaron
      const k = e.key || '', ts = e.timeStamp;
      if (k === 'Shift' || k === 'CapsLock' || k === 'AltGraph') return false;
      let b = this._burst;
      clearTimeout(this._burstT);
      if (k.length === 1 && k !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (!b || ts - b.last > 80) {
          const c = this.cur(), inp = this.et.EdiTable.GetInput();
          // con una lectura anterior todavía por acomodar, lo que hay en el editor es de ella, no escrito a mano (#443)
          const prev = this._readQ && this._readQ.length;
          b = this._burst = { text: '', t0: ts, cell: c, pre: !prev && inp && 'value' in inp && inp.tagName !== 'SELECT' ? inp.value : null };
        }
        if (e.repeat) b.held = true;                                    // tecla sostenida
        b.text += k; b.last = ts;
        // sin terminador: fuera de Código no hay quien la confirme
        if (b.text.length >= 8) this._burstT = setTimeout(() => { if (this._burst === b && this._isReading(b, false) && this._readsHere(b)) { this._burst = null; this._readIn(b, null); } }, 120);
        return false;
      }
      this._burst = null;
      if (!b || (k !== 'Enter' && k !== 'Tab') || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || ts - b.last > 80 || !this._isReading(b, true)) return false;
      if (this._readsHere(b)) { this._stop(e); this._readIn(b, k); return true; }
      if (b.cell && (b.cell.field === this.o.codeField || b.cell.field === this.o.descField)) {
        this._readText = b.text;                                       // si no existe, no abre el buscador: ahí se perdería la siguiente
        if (k === 'Tab' && this.reader && b.cell.field === this.o.codeField) {
          this._stop(e);
          this._afterPend(() => { const c = this.cur(); if (c) this._enterCode(c); });
          return true;
        }
      }
      return false;
    }
    // Rápido (hasta 20 ms por tecla): 6 teclas, o 4 si trae letras (una clave corta). Inalámbricos y económicos (hasta 50 ms por
    // tecla, sin pausas de más de 80), solo con terminador: 8 teclas a 50 ms, 6 o 7 a 40 ms, o 4 o 5 con letras a 40 ms. Una persona no escribe así; lo pegado no llega por teclas.
    _isReading(b, ended) {
      const n = b.text.length, avg = (b.last - b.t0) / (n - 1);
      if (b.held || /^(.)\1*$/.test(b.text)) return false;
      if (n >= (/[^0-9.,]/.test(b.text) ? 4 : 6) && avg <= 20) return true;
      if (!ended) return false;
      if (n >= 8 ? avg <= 50 : n >= 6 && avg <= 40) return true;
      // Clave corta con letras (VDP1) a 20-40 ms: también, salvo en Descripción, donde una persona escribe palabras cortas
      // (1.6.42: 60 lecturas a 26 ms dejaban 31 partidas, y «VDP2» quedaba como cantidad 2 del renglón anterior)
      return n >= 4 && /[^0-9.,]/.test(b.text) && avg <= 40 && !(b.cell && b.cell.field === this.o.descField);
    }
    _readsHere(b) {
      const c = b.cell, o = this.o;
      if (!c || !c.field || c.field === o.codeField || this.busy) return false;
      if (c.field === o.descField) return this.hasCode(c.row);
      if ([o.notesField, 'notas', 'lote', 'serie', 'fcad'].includes(c.field)) return false;
      const cd = this.et.GetColumnDefOfTd(c.td);
      return !(cd && cd.type === 'Memo');
    }
    _afterPend(fn) { if (this.et._f8Pend) setTimeout(() => this._afterPend(fn), 2); else fn(); }
    // Las lecturas se acomodan en el orden en que llegaron: con el equipo lento, una que esperaba el editor de EdiTable
    // (_f8Pend) quedaba detrás de la siguiente y cambiaba el orden de las partidas (#443).
    _readIn(b, k) {
      const q = this._readQ || (this._readQ = []);
      q.push([b, k]);
      if (q.length === 1) this._readNext();
    }
    _readNext() {
      const q = this._readQ;
      if (!q.length) return;
      if (this.detached) { q.length = 0; return; }
      this._afterPend(() => {
        const [b, k] = q[0];
        try { this._readPut(b, k); }
        finally { q.shift(); this._readNext(); }
      });
    }
    _readPut(b, k) {
      const inp = this.et.EdiTable.GetInput();
      if (inp) {
        if (b.pre != null && b.pre !== '') { inp.value = b.pre; this.confirmOpen(); }      // lo que ya había escrito a mano se queda
        else this.et.CancelEdit(inp.closest('td'));
      }
      const i = this._firstEmpty();
      if (i < 0) { this.say('No hay renglón libre para «' + b.text + '».', 'warn'); return; }
      const row = this.ensureRow(i), o = this.o;
      this._readText = b.text;
      this._lookup(row, o.codeField, b.text, {});
      if (this.reader) this._nextCode(i);
      else this.focusCell(row, (k === 'Tab' && o.tabAfterCode) || o.qtyField);
    }
    _enterCode(c) {
      const o = this.o;
      const row = this.ensureRow(c.idx);
      const wasEmpty = !this.hasProduct(row) && !(this.state.get(row) && this.state.get(row).hadProduct);
      this.decision = null;
      if (!this.confirmOpen()) return;
      const d = this.decision;
      if (d === 'lookup') {
        if (wasEmpty) { if (this.reader) this._nextCode(c.idx); else this.focusCell(row, o.qtyField); }
        else this.focusCell(row, c.field);
        return;
      }
      if (d === 'same') { this.focusCell(row, o.qtyField); return; }
      this.focusCell(row, c.field);
    }
    _downToCode() {
      const c = this.cur();
      if (!c || c.editing || !this.lines) return;
      if (!this.hasCode(c.row) && c.field !== this.o.codeField) this.focusCell(c.idx, this.o.codeField);
    }
    _f4(c) {
      const o = this.o;
      const row = this.ensureRow(c.idx);
      const back = { row, field: c.field };
      // campo con buscador propio (lote, serie)
      if (o.fieldLookup && typeof o.fieldLookup[c.field] === 'function') {
        this.confirmOpen();
        const done = () => this.focusCell(back.row, back.field);
        this.focusCell(row, c.field);
        o.fieldLookup[c.field](row, done, { index: this.rows.indexOf(row), capture: this.api });
        return;
      }
      if (!this.lines || !this.ik) return;
      if (this.isIncluded(row)) { this.confirmOpen(); this.focusCell(row, c.field); this.say('Partida de otro documento: no se cambia el producto.', 'warn'); return; }
      let text = '';
      if (c.editing && (c.field === o.codeField || c.field === o.descField)) {
        const inp = this.et.EdiTable.GetInput();
        text = inp ? inp.value.trim() : '';
        this.et.CancelEdit(c.td);
      } else {
        this.confirmOpen();
        const st = this.state.get(row);
        if (st) text = st.text;
      }
      this.focusCell(row, c.field);
      const st = this.state.get(row);
      this._pick(row, st ? st.field : o.codeField, text, st || null, false, c.field);   // el buscador vuelve a la celda de donde salió
    }
    async _f8(c) {
      const o = this.o;
      const fn = o.headerLookup && (o.headerLookup.F8 || o.headerLookup.f8);
      const row = c.row;
      const back = { row: this.ensureRow(c.idx), field: c.field };
      this.confirmOpen();
      this.focusCell(back.row, back.field);
      if (typeof fn !== 'function') return;
      this.busy = true;
      let r;
      try { r = await fn({ row, index: c.idx, field: c.field, capture: this.api }); }
      catch (e) { console.error('V12Capture F8', e); }
      finally { this.busy = false; }
      if (r && this.lines) { const i = this._firstEmpty(); if (i >= 0) { this.focusCell(i, o.codeField); return; } }
      this.focusCell(back.row, back.field);
    }
    _f12(c) {
      const o = this.o;
      const row = this.ensureRow(c.idx);
      const back = { row, field: c.field };
      this.confirmOpen();
      const done = () => { if (!this.detached) this.focusCell(back.row, back.field); };
      if (typeof o.onNote === 'function') {
        this.focusCell(back.row, back.field);
        try { o.onNote(row, done, { index: this.rows.indexOf(row), capture: this.api }); } catch (e) { console.error('V12Capture F12', e); done(); }
        return;
      }
      // sin onNote: la celda de notas del mismo renglón, abierta
      if (o.notesField && this.focusCell(row, o.notesField)) {
        const td = this.tdOf(this.rows.indexOf(row), o.notesField);
        setTimeout(() => { if (td && td.isConnected) this.et.StartEdit(td, ''); }, 1);
      } else this.focusCell(back.row, back.field);
    }
    _ctrlD(c) {
      const o = this.o;
      const row = this.ensureRow(c.idx);
      this.confirmOpen();
      this.focusCell(row, c.field);
      if (c.field === o.codeField || c.field === o.descField) { this.say('Ctrl+D no copia el producto; escribe el código en cada renglón.', 'warn'); return; }
      const cd = this.et.Columns[this.colIndex(c.field)];
      if (!cd || (cd.readonly != null && !/^(false|0|no)$/i.test(String(cd.readonly)))) return;
      if (!this.hasCode(row)) return;
      const v = get(row, c.field);
      let n = 0;
      const start = this.rows.indexOf(row);
      for (let i = start + 1; i < this.rows.length; i++) {
        const r = this.rows[i];
        if (!this.hasCode(r)) continue;                                 // solo los renglones que ya tienen datos
        if (this.isIncluded(r) && !o.includedEditable.includes(c.field)) continue;
        if (same(get(r, c.field), v)) continue;
        const before = clone(r);
        this.et.UpdateDataMember(i, c.field, v);                        // con eventos: es un cambio del usuario
        this.paint(i, before);
        n++;
      }
      this.say(n ? ('Se copió a ' + n + ' renglón' + (n === 1 ? '' : 'es') + '.') : '');
    }
    _delRow(c) {
      const et = this.et;
      const row = c.row, field = c.field, idx = c.idx;
      if (!et.DeleteRow(idx)) return;
      if (row) { this.state.delete(row); this._pendingChanged(); }
      if (!this.rows.length) et.InsertRow(undefined, true);
      const n = this.rows.length;
      this.focusCell(Math.min(idx, n - 1), field);                     // misma columna, del renglón que ocupa su lugar
      this._rowsChanged();
    }

    // ---------------------------------------------------------------- Ctrl+V (A.6)
    _onPaste(e) {
      if (!this.inited || this.detached || !this.lines) return;
      const c = this.cur();
      if (!c || c.editing) return;                                     // en una celda abierta, el pegado normal
      const text = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
      if (!text) return;
      this._stop(e);
      this.paste(text, c.idx);
    }
    async paste(text, at) {
      const o = this.o, et = this.et;
      let lines = String(text).replace(/\r/g, '').split('\n');
      while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
      let cells = lines.map((l) => l.split('\t'));
      if (!cells.length) return { rows: 0 };
      const isNum = (s) => s.trim() !== '' && !isNaN(Number(s.trim().replace(/,/g, '')));
      const pair = cells.every((r) => r.length <= 2) && cells.some((r) => r.length === 2);
      // encabezado: «Código / Cantidad» o los títulos de la tabla
      const titles = new Set(); et.Columns.forEach((cd) => { if (cd) { titles.add(lc(cd.title)); titles.add(lc(cd.field)); } });
      ['codigo', 'código', 'clave', 'code', 'producto'].forEach((t) => titles.add(t));
      const h = cells[0];
      if (titles.has(lc(h[0])) || (pair && h.length === 2 && !isNum(h[1]) && h[1].trim() !== '')) cells = cells.slice(1);
      const vis = et.Columns.filter((cd) => cd && cd.field && !(et._f1ColumnaOculta && et._f1ColumnaOculta(cd.field)));
      const start = Math.max(0, at == null ? 0 : at);
      const targets = [];
      let i = start;
      const reqs = [];
      for (const r of cells) {
        const code = str(r[0]).trim();
        if (!code) continue;
        while (i < this.rows.length && this.hasCode(this.rows[i])) i++;    // no se pisan renglones con datos
        if (i >= et.TRCount()) { const n0 = et.TRCount(); et.InsertRow(undefined, true); if (et.TRCount() <= n0) break; }
        const row = this.ensureRow(i);
        const keep = {};
        if (pair) { if (r.length > 1 && isNum(r[1])) keep[o.qtyField] = Number(r[1].trim().replace(/,/g, '')); }
        else r.forEach((v, j) => { const cd = vis[j]; if (!cd || j === 0 || cd.field === o.codeField || cd.field === o.descField) return; if (Array.isArray(o.editable) && !o.editable.includes(cd.field)) return; if (v.trim() === '') return; keep[cd.field] = isNum(v) && (cd.type === 'Number' || cd.field === o.qtyField) ? Number(v.trim().replace(/,/g, '')) : v; });
        const req = this._lookup(row, o.codeField, code, { keep, noFetch: true });
        if (req) {
          const before = clone(row), work = clone(row);
          Object.entries(keep).forEach(([f, v]) => set(work, f, v));
          this.commit(i, before, work);
          reqs.push(req); targets.push(i);
        }
        i++;
      }
      if (!reqs.length) return { rows: 0 };
      this.say('Buscando ' + reqs.length + ' código' + (reqs.length === 1 ? '' : 's') + '…');
      const codes = [...new Set(reqs.map((r) => r.text))];
      let list = null, err = null;
      try {
        if (typeof o.fetchProducts === 'function') list = await o.fetchProducts(codes);
        else list = (await Promise.all(codes.map((cd) => this._fetch(cd, { paste: true })))).flat();   // sin fetchProducts: una consulta por código
      } catch (x) { err = x; }
      let ok = 0, bad = 0;
      reqs.forEach((req) => {
        if (this.state.get(req.row) !== req || this.rows.indexOf(req.row) < 0) return;
        const ex = err ? [] : this._exact(list, req.text, req.field);
        if (ex.length === 1) { this._apply(req, ex[0], {}); ok++; }
        else { req.state = err ? 'error' : (ex.length ? 'ambiguous' : 'notfound'); req.message = 'El código «' + req.text + '» no existe.'; try { et.SetCellError(this.rows.indexOf(req.row), req.field, req.message); } catch (x) { } bad++; }
      });
      this._pendingChanged();
      this.say('Se pegaron ' + (ok + bad) + ' renglones' + (bad ? '; ' + bad + ' con código pendiente.' : '.'), bad ? 'warn' : null);
      return { rows: ok + bad, found: ok, pending: bad };
    }

    // ---------------------------------------------------------------- validar y errores (sin ventana de aviso)
    validate() {
      const o = this.o;
      this.confirmOpen();
      for (let i = 0; i < this.rows.length; i++) {
        const row = this.rows[i];
        const st = this.state.get(row);
        if (st) return { ok: false, row: i, field: st.field, message: st.state === 'searching' ? ('Todavía se está buscando el código «' + st.text + '» del renglón ' + (i + 1) + '.') : ('El código «' + st.text + '» del renglón ' + (i + 1) + ' está pendiente.') };
        if (this.lines && !this.hasCode(row)) continue;
        if (typeof o.validateRow === 'function') {
          let r = null;
          try { r = o.validateRow(row, i); } catch (e) { r = { field: o.codeField, message: String(e.message || e) }; }
          if (r && r.field) return { ok: false, row: i, field: r.field, message: r.message || 'Valor inválido' };
        }
      }
      return { ok: true };
    }
    focusError(row, field, message) {
      const idx = this.indexOf(row);
      if (idx < 0) return false;
      if (!this.confirmOpen()) return false;
      const r = this.rows[idx];
      if (message) {
        try { this.et.SetCellError(idx, field, message); } catch (e) { }
        if (r) { let s = this.errors.get(r); if (!s) { s = new Set(); this.errors.set(r, s); } s.add(field); }
        this.say(message, 'error');
      }
      return this.focusCell(idx, field);
    }

    // ---------------------------------------------------------------- partidas desde el módulo de la entidad
    // Lo que agrega o cambia un módulo propio (lote, serie, promociones, partidas de otro documento): por el objeto de la
    // partida, solo las celdas que cambian, y element.client recalcula con rowchange (receta §1: nada de _printRows).
    current() {
      const c = this.cur();
      if (c && c.row && this.hasCode(c.row)) return { index: c.idx, row: c.row, field: c.field };
      const i = this.et.CurrentRowIndex ? this.et.CurrentRowIndex() : -1;
      const r = i >= 0 ? this.rows[i] : null;
      if (r && this.hasCode(r)) return { index: i, row: r, field: null };
      // sin celda actual (recién puesto un producto con serie, o al abrir «Más ▾» la tabla la pierde): la última partida con
      // producto que se tocó, si sigue en la tabla (punto 27 de venta-revision: «Seleccione la partida» con el renglón marcado)
      const k = this._ult ? this.rows.indexOf(this._ult) : -1;
      if (k >= 0 && this.hasCode(this._ult)) return { index: k, row: this._ult, field: null };
      const u = this._ultIdx != null ? this.rows[this._ultIdx] : null;
      return u && this.hasCode(u) ? { index: this._ultIdx, row: u, field: null } : null;
    }
    setFields(row, values, quiet) {
      const idx = this.indexOf(row);
      if (idx < 0 || !this.rows[idx]) return 0;
      const before = clone(this.rows[idx]), work = clone(this.rows[idx]);
      Object.entries(values || {}).forEach(([f, v]) => set(work, f, v));
      if (typeof this.o.calc === 'function') { try { this.o.calc(work); } catch (e) { console.error('V12Capture.calc', e); } }
      const n = this.commit(idx, before, work);
      if (n && !quiet) this._notify(idx);
      return n;
    }
    // addRows(list, {at: 'start'}): cada renglón entra al principio (como el unshift de la captura de compra de hoy:
    // el último de la lista queda primero); sin opción, en los primeros renglones libres
    addRows(list, opts) {
      const et = this.et;
      const alInicio = !!(opts && opts.at === 'start');
      let i = 0;
      const out = [];
      (list || []).forEach((src) => {
        if (alInicio) { const n0 = et.TRCount(); et.InsertRow(0, true); if (et.TRCount() <= n0) return; i = 0; }
        else {
          while (i < this.rows.length && this.hasCode(this.rows[i])) i++;
          if (i >= et.TRCount()) { const n0 = et.TRCount(); et.InsertRow(undefined, true); if (et.TRCount() <= n0) return; }
        }
        const row = this.ensureRow(i);
        const before = clone(row), work = clone(row);
        leaves(src, '', new Map()).forEach((v, k) => set(work, k, v));
        Object.keys(src).filter((k) => k.startsWith('__')).forEach((k) => { row[k] = src[k]; });
        this.commit(i, before, work);
        this.paint(i);
        this._notify(i);
        out.push(this.rows[i]);
        i++;
      });
      return out;
    }
    removeRows(pred) {
      let n = 0;
      for (let i = this.rows.length - 1; i >= 0; i--) {
        const r = this.rows[i];
        if (!r || !pred(r, i)) continue;
        this.state.delete(r);
        try { this.et.DeleteRow(i); n++; } catch (e) { }
      }
      if (n) this._rowsChanged();
      return n;
    }

    // ---------------------------------------------------------------- Lector
    _readStored() {
      const k = this.o.readerStorageKey;
      if (!k) return false;
      try { return global.localStorage.getItem(k) === '1'; } catch (e) { return false; }
    }
    setReader(on) {
      this.reader = !!on;
      if (this.readerBtn) this.readerBtn.setAttribute('aria-pressed', this.reader ? 'true' : 'false');
      const k = this.o.readerStorageKey;
      if (k) { try { global.localStorage.setItem(k, this.reader ? '1' : '0'); } catch (e) { } }
      return this.reader;
    }

    detach() {
      if (this.detached) return;
      this.detached = true;
      const et = this.et;
      if (this._k) { removeNative(et, 'keydown', this._k, true); removeNative(et, 'paste', this._p, true); removeNative(et, 'dblclick', this._d, true); }
      if (this._rc) EventTarget.prototype.removeEventListener.call(et, 'rowchange', this._rc);
      if (this._ed) removeNative(et, 'rowchange', this._ed, true);
      if (this._saved) Object.keys(this._saved).forEach((k) => { const cur = et.Events[k]; delete et.Events[k]; if (cur !== undefined) et.Events[k] = cur; });
      [this.bar, this.msg, this.legend, this.ik].forEach((x) => { if (x && x.parentNode) x.parentNode.removeChild(x); });
      this.state.clear();
    }
  }

  function attach(et, opts) {
    if (et && et.__v12cap) et.__v12cap.detach();
    const c = new Capture(et, opts);
    const api = {
      version: VERSION,
      table: et,
      ready: c.ready,
      pending: () => c.pending(),
      validate: () => c.validate(),
      focusError: (row, field, message) => c.focusError(row, field, message),
      focusCell: (row, field) => c.focusCell(row, field),
      focusFirst: () => c.focusFirst(),
      setReader: (on) => c.setReader(on),
      isReader: () => c.reader,
      paste: (text, at) => c.paste(text, at),
      say: (t, k) => c.say(t, k),
      current: () => c.current(),
      setFields: (row, values, quiet) => c.setFields(row, values, quiet),
      addRows: (list, opts) => c.addRows(list, opts),
      removeRows: (pred) => c.removeRows(pred),
      rows: () => c.rows,
      detach: () => { c.detach(); if (et.__v12cap === c) et.__v12cap = null; },
      _c: c
    };
    c.api = api;
    et.__v12cap = c;
    return api;
  }

  global.V12Capture = { version: VERSION, attach, get, set };
})(typeof window !== 'undefined' ? window : globalThis);
