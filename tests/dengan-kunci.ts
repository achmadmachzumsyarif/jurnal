import { setKey } from '../src/cipher'

await setKey(crypto.getRandomValues(new Uint8Array(32)))
