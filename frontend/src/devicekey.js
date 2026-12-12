// A signing key that lives only on this phone. The private half is created by the browser as
// non-extractable and kept in IndexedDB, so no one (including us) can copy it out. We send only
// the public half and a signature; the server checks the signature before sealing a handover.
const DB = 'annachakra-keys', STORE = 'keys', ID = 'device'
const b64 = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error)
  })
}
const tx = (db, mode, fn) => new Promise((res, rej) => {
  const t = db.transaction(STORE, mode); const req = fn(t.objectStore(STORE))
  req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error)
})

let cached = null
async function keyPair() {
  if (cached) return cached
  const db = await idb()
  let kp = await tx(db, 'readonly', s => s.get(ID))
  if (!kp) {
    kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify'])
    await tx(db, 'readwrite', s => s.put(kp, ID))
  }
  cached = kp
  return kp
}

// -> { pub, sig } (base64url), or null where WebCrypto/IndexedDB is unavailable (old browsers, http)
export async function signText(text) {
  try {
    if (!crypto?.subtle || !window.indexedDB) return null
    const kp = await keyPair()
    const pub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey))
    const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, new TextEncoder().encode(text)))
    return { pub: b64(pub), sig: b64(sig) }
  } catch { return null }
}

// The same short id the server derives (first 6 bytes of SHA-256 of the public key)
export async function myKeyId() {
  try {
    const kp = await keyPair()
    const pub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey))
    return b64(new Uint8Array(await crypto.subtle.digest('SHA-256', pub)).slice(0, 6))
  } catch { return null }
}

