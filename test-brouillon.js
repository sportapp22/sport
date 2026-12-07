const { load, test, eq, ok, summary, oldDB } = require('./harness');
console.log('Sauvegarde auto de la séance en cours');

function type(w, el, v) { el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); }
function openSession(w) { w.goToSession(); }
function firstInputs(w) {
  const p = w.document.querySelector('#cardsTrack .set-input[data-field="poids"]');
  const r = w.document.querySelector('#cardsTrack .set-input[data-field="reps"]');
  return { p, r, exo: p.dataset.exo };
}
function draftStore(w) { return JSON.parse(w.localStorage.getItem('wdb_draft')); }

test('chaque frappe crée un brouillon, la base principale ne bouge pas', () => {
  const w = load(oldDB());
  openSession(w); w.goPhase(1);
  const before = w.localStorage.getItem('wdb');
  const { p, r } = firstInputs(w);
  type(w, p, '45'); type(w, r, '8');
  const d = draftStore(w);
  const t = d.tabs[w.get('tab')];
  ok(t, 'brouillon présent');
  eq(Object.values(t.inputs).filter(v => v !== ''), ['45', '8']);
  eq(w.localStorage.getItem('wdb'), before, 'wdb inchangée');
});

test('fermeture puis réouverture : l\'appli rouvre la séance avec les saisies', () => {
  const w = load(oldDB());
  openSession(w); w.goPhase(1);
  const { p, r, exo } = firstInputs(w);
  type(w, p, '45'); type(w, r, '8');
  w.nextCard();
  type(w, w.document.getElementById('sessionComment'), 'bonne séance');
  const tab = w.get('tab');
  const storage = { wdb_draft: w.localStorage.getItem('wdb_draft') };
  const w2 = load(JSON.parse(w.localStorage.getItem('wdb')), storage);
  ok(w2.document.getElementById('page-session').classList.contains('active'), 'onglet séance ouvert');
  eq(w2.get('tab'), tab);
  eq(w2.get('phase'), 1);
  eq(w2.get('card'), 1, 'carte courante reprise');
  eq(w2.document.querySelector(`#cardsTrack [data-exo="${exo}"][data-set="0"][data-field="poids"]`).value, '45');
  eq(w2.document.querySelector(`#cardsTrack [data-exo="${exo}"][data-set="0"][data-field="reps"]`).value, '8');
  eq(w2.document.getElementById('sessionComment').value, 'bonne séance');
  eq(w2.__errors, []);
});

test('Fin → Exercices ne perd plus les saisies', () => {
  const w = load(oldDB());
  openSession(w); w.goPhase(1);
  const { p, exo } = firstInputs(w);
  type(w, p, '50');
  w.goPhase(2); w.goPhase(1);
  eq(w.document.querySelector(`#cardsTrack [data-exo="${exo}"][data-set="0"][data-field="poids"]`).value, '50');
});

test('Sauvegarder enregistre la séance et vide le brouillon, sans brouillon fantôme', () => {
  const w = load(oldDB());
  openSession(w); w.goPhase(1);
  const { p, r } = firstInputs(w);
  type(w, p, '45'); type(w, r, '8');
  const n = w.stored().seances.length;
  w.goPhase(2); w.setRating(4); w.saveSession();
  eq(w.stored().seances.length, n + 1);
  eq(w.stored().seances.at(-1).note_globale, 4);
  eq(w.localStorage.getItem('wdb_draft'), null);
  w.document.dispatchEvent(new w.Event('visibilitychange'));
  w.saveDraft();
  eq(w.localStorage.getItem('wdb_draft'), null, 'pas de brouillon recréé');
  const w2 = load(w.stored(), {});
  ok(w2.document.getElementById('page-dash').classList.contains('active'), 'démarrage normal sur l\'accueil');
});

test('brouillons séparés par séance A/B/C', () => {
  const w = load(oldDB());
  openSession(w);
  const keys = Object.keys(w.get('P'));
  if (keys.length < 2) return;
  w.switchTab(keys[0]); w.goPhase(1);
  type(w, firstInputs(w).p, '30');
  w.switchTab(keys[1]);
  eq(w.get('phase'), 0, 'autre séance vierge');
  w.saveDraft();
  ok(!draftStore(w).tabs[keys[1]], 'pas de copie des saisies vers l\'autre séance');
  w.switchTab(keys[0]);
  eq(w.get('phase'), 1);
  eq(firstInputs(w).p.value, '30');
});

test('brouillon trop ancien (> 36 h) ignoré', () => {
  const w = load(oldDB());
  openSession(w); w.goPhase(1);
  type(w, firstInputs(w).p, '45');
  const d = draftStore(w);
  Object.values(d.tabs).forEach(t => t.ts -= 40 * 3600 * 1000);
  const w2 = load(w.stored(), { wdb_draft: JSON.stringify(d) });
  ok(w2.document.getElementById('page-dash').classList.contains('active'));
});

test('brouillon corrompu : aucun plantage', () => {
  const w = load(oldDB(), { wdb_draft: '{pas du json' });
  eq(w.__errors, []);
  ok(w.document.getElementById('page-dash').classList.contains('active'));
});

summary();
