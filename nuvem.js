// Sincroniza com a nuvem (Firebase/Firestore do Google, plano grátis). Sem login o app funciona só no aparelho, como antes.
// Cada dia é um documento users/{uid}/k/{AAAA-MM-DD}; os itens ficam em users/{uid}/k/itens. Documento = { r: JSON ou null (apagado), t: quando mudou }.
// Regra no Firestore: cada conta só lê e escreve em users/{o próprio uid}.
// shortcut: o último a gravar vence; se dois aparelhos mudarem o MESMO dia sem internet, fica a versão que subir por último. Mudar para merge por campo se isso acontecer.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, collection, doc, setDoc, onSnapshot } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

// Configuração pública do app web (não é segredo: o acesso é protegido pela regra acima).
const app = initializeApp({
  apiKey: 'AIzaSyBSVBqK_WVnE2qPaGVQ5QpTS-sfL3Itugk',
  authDomain: 'controle-ganhos-93f70.firebaseapp.com',
  projectId: 'controle-ganhos-93f70',
  storageBucket: 'controle-ganhos-93f70.firebasestorage.app',
  messagingSenderId: '122075150809',
  appId: '1:122075150809:web:498c48a4868e85ac4041c8',
});
const auth = getAuth(app);
const fs = initializeFirestore(app, { localCache: persistentLocalCache() }); // grava sem internet e envia depois

const SK = 'ganhos.sync';
let st = JSON.parse(localStorage.getItem(SK) || 'null'); // { uid, base: {chave: último JSON sincronizado}, mod: {chave: t} }
let parar = null;
const salvarSt = () => st && localStorage.setItem(SK, JSON.stringify(st));
const atual = () => Object.fromEntries([['itens', JSON.stringify(store.db.itens)], ...Object.entries(store.db.dias).map(([d, r]) => [d, JSON.stringify(r)])]);
const local = k => k === 'itens' ? JSON.stringify(store.db.itens) : store.db.dias[k] ? JSON.stringify(store.db.dias[k]) : null;

function status(u, msg) {
  $('#nv-st').textContent = msg || (u ? `Sincronizado com ${u.email}. Os outros aparelhos com essa conta veem os mesmos dias.` : 'Não conectado: os dados ficam só neste aparelho.');
  $('#nv-in').hidden = !!u; $('#nv-out').hidden = !u;
}

// Sobe o que mudou aqui desde a última sincronização (chamado a cada persist).
function enviar() {
  if (!st?.pronto) return;
  const m = atual(), agora = Date.now();
  for (const k of new Set([...Object.keys(m), ...Object.keys(st.base)])) {
    const r = m[k] ?? null;
    if (r === (st.base[k] ?? null)) continue;
    st.base[k] = r; st.mod[k] = agora;
    setDoc(doc(fs, 'users', st.uid, 'k', k), { r, t: agora }).catch(e => status(auth.currentUser, 'Erro ao salvar na nuvem: ' + e.code));
  }
  salvarSt();
}

// Recebe o que mudou em outro aparelho.
function receber(snap) {
  let mudou = false;
  for (const ch of snap.docChanges()) {
    if (ch.type === 'removed' || ch.doc.metadata.hasPendingWrites) continue;
    const k = ch.doc.id, { r = null, t = 0 } = ch.doc.data();
    const l = local(k);
    if (l === r) { st.base[k] = r; st.mod[k] = Math.max(st.mod[k] || 0, t); continue; }
    if (l !== (st.base[k] ?? null) && (st.mod[k] || 0) >= t) continue; // mudança daqui é mais nova: sobe no enviar()
    if (k === 'itens') { if (r) store.db.itens = JSON.parse(r); }
    else if (r) store.db.dias[k] = JSON.parse(r); else delete store.db.dias[k];
    st.base[k] = r; st.mod[k] = t; mudou = true;
  }
  if (!snap.metadata.fromCache) st.pronto = true; // só envia depois de ver a nuvem (aparelho novo não sobrescreve os itens de lá)
  if (mudou) { store.persist(); dispatchEvent(new Event('nuvem')); }
  enviar(); // no primeiro login sobe os dias que só existem aqui
}

onAuthStateChanged(auth, u => {
  parar?.(); parar = null;
  if (!u) return status(null);
  if (st?.uid !== u.uid) st = { uid: u.uid, base: {}, mod: {}, pronto: false };
  salvarSt(); status(u);
  parar = onSnapshot(collection(fs, 'users', u.uid, 'k'), { includeMetadataChanges: true }, receber, e => status(u, 'Erro na nuvem: ' + e.code));
});

$('#nv-in').onclick = async () => {
  const p = new GoogleAuthProvider();
  // Só janela (popup): o login por redirecionamento não funciona com o app no github.io e o login em outro domínio.
  try { await signInWithPopup(auth, p); }
  catch (e) {
    if (e.code === 'auth/popup-blocked') status(null, 'O navegador bloqueou a janela do Google. Permita pop-ups para este site e toque de novo.');
    else if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') status(null, 'Não foi possível entrar: ' + e.code);
  }
};
$('#nv-out').onclick = async () => {
  if (!confirm('Sair da nuvem? Os dados continuam neste aparelho, mas deixam de sincronizar.')) return;
  await signOut(auth); st = null; localStorage.removeItem(SK);
};
store.onPersist = enviar;
