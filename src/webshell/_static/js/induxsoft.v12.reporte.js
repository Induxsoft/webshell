/*
    webshell (V12 Mercurio): comportamiento de la vista común de reportes (webshell/_lib/mercurio/report.dk, que pinta
    webshell/_lib/rpt.tabla.dk). rpt.tabla ya trae Imprimir y CSV; este módulo agrega lo que falta para usarlo con el
    servidor lento y con teclado, sin tocar rpt.tabla (lo usan los reportes de hoy):

    V12Report.init()
      - Aplicar: un solo envío aunque se pulse varias veces; el botón dice «Consultando…» y la tabla queda marcada
        (aria-busy) hasta que llega la página nueva.
      - Teclas: Enter en un filtro aplica; Ctrl+P imprime la hoja del reporte; Ctrl+Shift+E exporta el CSV.
    V12Report.rows() / V12Report.csv(): los renglones y el CSV que exporta rpt.tabla (mismos datos y orden), para
    pruebas, agentes y otros módulos.
*/
(function (global) {
    'use strict';

    function q(v) {
        if (v === null || v === undefined) return '';
        v = String(v);
        if (/[",;\r\n]/.test(v)) return '"' + v.replace(/"/g, '""') + '"';
        return v;
    }

    var R = {
        busy: false,

        data: function () {
            var s = document.getElementById('rpt_datos');
            if (!s) return { cols: [], rows: [], file: 'reporte' };
            try { return JSON.parse(s.textContent); } catch (e) { return { cols: [], rows: [], file: 'reporte' }; }
        },
        rows: function () { return R.data().rows; },
        csv: function () {
            var d = R.data();
            var lines = [d.cols.map(function (c) { return q(c.t); }).join(',')];
            d.rows.forEach(function (r) { lines.push(d.cols.map(function (c) { return q(r[c.f]); }).join(',')); });
            return lines.join('\r\n');
        },

        init: function () {
            var btn = document.getElementById('btn_filter');
            var form = btn ? btn.form : null;
            if (form) {
                form.addEventListener('submit', function (ev) {
                    if (R.busy) { ev.preventDefault(); return; }
                    R.busy = true;
                    btn.dataset.text = btn.textContent;
                    btn.textContent = 'Consultando…';
                    btn.setAttribute('aria-disabled', 'true');
                    var paper = document.getElementById('section-to-print');
                    if (paper) paper.setAttribute('aria-busy', 'true');
                    document.body.classList.add('rpt-ocupado');
                });
                // Si el navegador vuelve a esta página desde la caché (atrás), se libera
                global.addEventListener('pageshow', function () {
                    R.busy = false;
                    if (btn.dataset.text) btn.textContent = btn.dataset.text;
                    btn.removeAttribute('aria-disabled');
                    document.body.classList.remove('rpt-ocupado');
                });
            }
            document.addEventListener('keydown', function (ev) {
                var k = (ev.key || '').toLowerCase();
                if (ev.ctrlKey && !ev.shiftKey && k === 'p') { ev.preventDefault(); global.print(); }
                if (ev.ctrlKey && ev.shiftKey && k === 'e') {
                    ev.preventDefault();
                    var b = document.getElementById('rpt_csv');
                    if (b) b.click();
                }
            });
        }
    };

    global.V12Report = R;
})(window);
