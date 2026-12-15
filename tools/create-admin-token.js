const crypto = require('node:crypto');
console.log(crypto.randomBytes(48).toString('base64url'));
