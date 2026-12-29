/*
    Páginas de inicio (/!/webshell/cfgfpage/, V12 Mercurio): lo que vista.json no puede declarar.
    Lista: Agregar lleva el tipo elegido en el filtro.
    Formulario:
      - El usuario o el grupo se elige en un buscador que depende del tipo; id viaja en el campo oculto.
      - Destino «Acceso directo»: buscador de atajos, que llena shortcut y href. «URL»: la dirección se escribe.
      - Relevancia: solo para un grupo; en un usuario vale 0.
*/
(function (global) {
    'use strict';
    const form = document.getElementById('mv_form');

    if (!form) {
        const type = new URLSearchParams(global.location.search).get('type');
        const add = document.querySelector('#top_area a[href="./_new/"].btn-main-action');
        if (type && add) add.setAttribute('href', './_new/?type=' + encodeURIComponent(type));
        return;
    }

    const D = global.V12Document;
    const LIST = '/!/webshell/cfgfpage/';
    const field = (n) => document.getElementById('mv_' + n);
    const type = field('type'), id = field('id'), target = field('shortcut_type'), shortcut = field('shortcut');
    const href = field('href'), relevance = field('relevance');
    const block = (c) => c.closest('div');
    let painting = true;        // al abrir se pinta lo guardado: no es un cambio del usuario (el buscador, al crearse, avisa que está
                                // vacío, y eso borraba el usuario y la dirección de la página que se edita)

    // Buscador después del select que lo gobierna; el valor elegido lo recibe onPick
    function lookup(select, ikId, text, captions, onPick) {
        const box = document.createElement('div'), ik = document.createElement('input-key');
        box.className = 'col-md-10 col-sm-9 align-self-end mt-2 mt-sm-0';
        Object.entries({
            id: ikId, 'data-key': 'id', 'data-search': 'id', 'data-text': text, 'data-value': '{}', 'data-source': '@search',
            columns: 'id,' + text, colcaptions: captions, required: 'true', 'hidden-input': String(ikId === 'ik_usrgpo')
        }).forEach(([k, v]) => ik.setAttribute(k, v));
        box.append(ik);
        block(select).after(box);
        ik.change_event = (data) => { if (!painting) { onPick(data || {}); D.dirty = true; } };
        return ik;
    }
    const who = lookup(type, 'ik_usrgpo', 'name', 'ID,Nombre', (r) => { id.value = r.id ?? ''; });
    const where = lookup(target, 'ik_shortcut', 'title', 'ID,Título', (r) => { shortcut.value = r.id ?? ''; href.value = r.src ?? ''; });
    const whoView = () => (type.value === 'groupid' ? 'search-groups' : 'search-users');
    who.onBeforeSearch = (s) => LIST + '?_view=' + whoView() + '&search=' + s;
    where.onBeforeSearch = (s) => LIST + '?_view=search-shortcuts&search=' + s;

    // Lo guardado: el nombre del usuario o grupo y el título del atajo
    async function show(ik, view, key) {
        if (!key) return;
        try {
            const r = await fetch(LIST + '?_view=' + view + '&id=' + encodeURIComponent(key), { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
            const j = await r.json(), found = j && j.id !== undefined ? j : { id: key };
            painting = true;
            ik.setValue(found);
        } catch (e) {
            console.log(e);
        } finally { painting = false; }
    }

    const isGroup = () => type.value === 'groupid';
    const isShortcut = () => target.value !== 'write';
    function refresh() {
        block(relevance).hidden = !isGroup();
        block(where).hidden = !isShortcut();
        // oculto no es obligatorio: con URL detenía el guardado sin que se viera el aviso
        if (isShortcut()) where.setAttribute('required', 'true'); else where.removeAttribute('required');
        block(href).hidden = isShortcut();
        const rule = D.requires.find((r) => r.fields.includes('href'));
        if (rule) rule.message = isShortcut() ? 'Es necesario indicar el acceso' : 'Indique la dirección de la página de inicio.';
    }
    type.addEventListener('change', () => {
        who.clear();
        id.value = '';
        if (!isGroup()) relevance.value = 0;
        refresh();
    });
    target.addEventListener('change', refresh);
    // href es de una línea aunque admita 1024 caracteres: Enter guarda, como en una caja de texto
    href.setAttribute('spellcheck', 'false');
    href.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); D.save(); } });

    const check = D.check;
    D.check = function () {
        if (isShortcut() && !shortcut.value) { alert('Es necesario indicar el acceso'); return false; }
        return check.apply(D, arguments);
    };
    D.extend({
        ready() {
            painting = false;
            refresh();
            show(who, whoView(), id.value);
            if (isShortcut()) show(where, 'search-shortcuts', shortcut.value);
        },
        beforeSave(body) {
            if (!id.value) throw { code: 0, message: 'Indique el usuario o el grupo.' };
            if (isShortcut() && !shortcut.value) throw { code: 0, message: 'Es necesario indicar el acceso' };
            return body;
        }
    });
})(window);
