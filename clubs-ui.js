/* Tournoi Pro — bibliothèque de clubs : moteur de recherche, logos (recherche, collage, fichier). Partagé par l'écran animateur et la page d'inscription. */
(function () {
  'use strict';
  const esc = TP.esc, norm = (v) => String(v == null ? '' : v).replace(/œ/gi, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const kOf = (c) => TP.clubNorm(c.nom) + '|' + TP.clubNorm(c.dep);
  let list = [], loading = null;
  const prep = (c) => { c.k = kOf(c); c.s = ' ' + norm([c.nom, c.ville, c.dep].join(' ')); c.t = c.s.replace(/ /g, ''); return c; };

  function merge(perso) {
    const m = new Map((window.CLUBS_BASE || []).map((r) => prep({ nom: r[0], dep: r[1], niv: r[2], ville: r[3], img: r[4] || '' })).map((c) => [c.k, c]));
    (perso || []).forEach((p) => {
      const o = m.get(kOf(p)), c = prep({ nom: p.nom, dep: p.dep, niv: p.niv || (o && o.niv) || '', ville: p.ville || (o && o.ville) || '', img: p.l ? '/api/clubs/logo/' + p.id + '?v=' + p.l : (o && o.img) || '', id: p.id, base: !!o });
      m.set(c.k, c);
    });
    list = [...m.values()];
  }
  async function reload() {
    if (!window.CLUBS_BASE) await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = '/clubs.js'; s.onload = ok; s.onerror = () => { s.remove(); ko(new Error('clubs')); }; document.head.appendChild(s); });
    let p = []; try { const r = await fetch('/api/clubs', { cache: 'no-store' }); if (r.ok) p = (await r.json()).clubs; } catch (e) { /* hors ligne : liste livrée seulement */ }
    merge(p); return list;
  }
  const load = (force) => { if (force || !loading) { loading = reload(); loading.catch(() => { loading = null; }); } return loading; };

  // Tous les mots saisis doivent être trouvés (début de mot d'abord) ; accents, points et tirets ignorés ; « RC Lens 2 » trouve « RC Lens ».
  function search(q, o) {
    o = o || {}; const nq = norm(q), find = (words) => {
      const out = [];
      for (const c of list) {
        if (o.dep && c.dep !== o.dep) continue; if (o.niv && c.niv !== o.niv) continue; if (o.logo && !c.img) continue; if (o.nologo && c.img) continue;
        let sc = c.img ? 1 : 0, ok = true;
        for (const w of words) { if (c.s.includes(' ' + w)) sc += 3; else if (w.length > 2 && c.t.includes(w)) sc += 1; else { ok = false; break; } }
        if (!ok) continue;
        if (words.length && norm(c.nom).startsWith(words[0])) sc += 2; if (norm(c.nom) === nq) sc += 10;
        out.push([sc, c]);
      }
      return out;
    };
    let w = nq.split(' ').filter(Boolean), r = find(w);
    if (!r.length && w.length > 1 && /^(\d|[a-d])$/.test(w[w.length - 1])) r = find(w.slice(0, -1));
    if (nq) r.sort((a, b) => b[0] - a[0] || a[1].nom.localeCompare(b[1].nom, 'fr'));
    return r.map((x) => x[1]);
  }
  const match = (name, club) => TP.clubFind(list, name, club);

  /* ---- images ---- */
  function shrink(blob, base, maxLen) {
    return new Promise((res, rej) => {
      const img = new Image(), u = URL.createObjectURL(blob);
      img.onload = () => {
        let size = base || 128, out = ''; const W = img.naturalWidth || 256, H = img.naturalHeight || 256;
        for (let i = 0; i < 5; i++) {
          const k = Math.min(1, size / Math.max(W, H)), c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          out = c.toDataURL('image/webp', 0.88); if (!/^data:image\/webp/.test(out)) out = c.toDataURL('image/png');
          if (out.length < (maxLen || 30000)) break; size = Math.round(size * 0.7);
        }
        URL.revokeObjectURL(u); out.length <= (maxLen || 30000) ? res(out) : rej(new Error('image'));
      };
      img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('image')); }; img.src = u;
    });
  }
  // Logo d'un club sous forme de données (il est copié dans le tournoi, qui reste autonome)
  async function logoData(c) {
    if (!c || !c.img) return ''; if (/^data:/.test(c.img)) return c.img;
    try { const r = await fetch(c.img); if (!r.ok) return ''; return await shrink(await r.blob()); } catch (e) { return ''; }
  }
  const webUrl = (nom, dep) => 'https://www.google.com/search?tbm=isch&q=' + encodeURIComponent(['logo', nom, 'football', dep].filter(Boolean).join(' '));

  // Zone « chercher / coller / fichier ». onLogo(dataURI) est appelé dès qu'une image valable arrive.
  const logoBox = (nom, dep) => `<div class="clbox" data-clbox tabindex="0"><a class="btn sm" data-clweb href="${esc(webUrl(nom, dep))}" target="_blank" rel="noopener">🔎 Chercher le logo sur internet</a><button type="button" class="btn sm" data-clpaste>📋 Coller le logo</button><label class="btn sm" style="cursor:pointer">🖼 Fichier<input type="file" accept="image/*" data-clfile hidden></label><small class="mut">Sur l’image trouvée : « Copier l’image », puis revenez ici et collez (Ctrl+V ou le bouton).</small><div class="msg err" data-clerr hidden></div></div>`;
  function wireLogo(root, onLogo) {
    const er = (t) => { const e = root.querySelector('[data-clerr]'); if (e) { e.textContent = t; e.hidden = !t; } };
    const take = async (b) => { er(''); try { const d = await shrink(b); if (!TP.safeLogo(d)) throw new Error('image'); onLogo(d); } catch (x) { er('Cette image ne s’ouvre pas. Essayez-en une autre.'); } };
    root.addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.clfile != null) { e.stopPropagation(); const f = e.target.files[0]; e.target.value = ''; if (f) take(f); } });
    root.addEventListener('click', async (e) => {
      if (!e.target.closest('[data-clpaste]')) return;
      const non = 'Le navigateur n’autorise pas ce bouton : utilisez Ctrl+V, ou enregistrez l’image puis « Fichier ».';
      if (!navigator.clipboard || !navigator.clipboard.read) return er(non);
      try { for (const it of await navigator.clipboard.read()) { const t = it.types.find((x) => /^image\//.test(x)); if (t) return take(await it.getType(t)); } er('Aucune image copiée : utilisez « Copier l’image » (et non « Copier l’adresse »).'); } catch (x) { er(non); }
    });
    const onPaste = (e) => {
      if (!root.isConnected) return document.removeEventListener('paste', onPaste);
      const it = [...((e.clipboardData && e.clipboardData.items) || [])].find((x) => /^image\//.test(x.type)); if (!it) return;
      e.preventDefault(); take(it.getAsFile());
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }

  /* ---- liste de résultats ---- */
  const pic = (c) => (c.img ? `<img src="${esc(c.img)}" alt="" loading="lazy">` : '<i class="nolg" title="Logo à ajouter">🛡️</i>');
  const row = (c, extra) => `<div class="clrow"><button type="button" class="clpick" data-clk="${esc(c.k)}">${pic(c)}<span><b>${esc(c.nom)}</b><small>${esc([c.ville, c.dep, c.niv].filter(Boolean).join(' · '))}</small></span></button>${extra ? extra(c) : ''}</div>`;
  const byKey = (k) => list.find((c) => c.k === k);

  // Suggestions sous un champ : insérées dans la page (elles poussent le contenu, ne masquent rien)
  function suggest(input, onPick, after) {
    const host = after || input; let box = host.nextElementSibling;
    if (!box || !box.classList.contains('clsug')) { box = document.createElement('div'); box.className = 'clsug'; box.hidden = true; host.after(box); }
    const close = () => { box.hidden = true; box.innerHTML = ''; };
    const q = input.value.trim(); if (norm(q).length < 2) return close();
    load().then(() => {
      if (!input.isConnected || input.value.trim() !== q || document.activeElement !== input) return;
      const r = search(q); if (!r.length) return close();
      box.innerHTML = r.slice(0, 8).map((c) => row(c)).join('') + (r.length > 8 ? `<small class="mut">${r.length - 8} autre(s) : précisez votre recherche.</small>` : ''); box.hidden = false;
      box.onmousedown = (e) => e.preventDefault(); // garde le focus dans le champ
      box.onclick = (e) => { const b = e.target.closest('[data-clk]'); if (b) { const c = byKey(b.dataset.clk); close(); onPick(c); } };
    }).catch(() => close());
  }
  window.CLUBS = { load, search, match, shrink, logoData, webUrl, logoBox, wireLogo, row, byKey, suggest, norm, all: () => list };
})();
