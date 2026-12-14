import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { utils } = require('ssh2')

const { private: pem } = utils.generateKeyPairSync('ed25519')
process.stdout.write(Buffer.from(pem).toString('base64'))
