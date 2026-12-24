'use strict';
/* Dane połączenia zaszyfrowane hasłem (PBKDF2 + AES-GCM). Wspólne dla panelu na Macu i na telefonie. */
const Szyfr = {
  b64: u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  bin: s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)),
  async klucz(haslo, sol, co) {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(haslo), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt: sol, iterations: 600000}, k, {name: 'AES-GCM', length: 256}, false, [co]);
  },
  async zamknij(o, haslo) {
    const sol = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const c = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, await this.klucz(haslo, sol, 'encrypt'), new TextEncoder().encode(JSON.stringify(o))));
    return this.b64(new Uint8Array([...sol, ...iv, ...c]));
  },
  async otworz(s, haslo) {
    const b = this.bin(s);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: b.slice(16, 28)}, await this.klucz(haslo, b.slice(0, 16), 'decrypt'), b.slice(28))));
  }
};
