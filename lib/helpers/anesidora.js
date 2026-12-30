'use strict';

// Pandora JSON API client, adapted from anesidora 1.2.1 (https://github.com/wtfaremyinitials/anesidora, MIT license).
// Vendored so that it uses the native fetch API in place of the deprecated request and underscore packages.
// It keeps the callback API of the original: login(callback) and request(method, data, callback).
const crypto = require('crypto');

const ENDPOINT = '://tuner.pandora.com/services/json/';
const PADDING_LENGTH = 16;

const DEFAULT_PARTNER_INFO = {
  username: 'android',
  password: 'AC7IBG09A3DTSYM4R41UJWL07VLN8JI7',
  deviceModel: 'android-generic',
  decryptPassword: 'R=U!LH$O2B#',
  encryptPassword: '6#26FRL$ZWD'
};

function encrypt(password, plain) {
  const cipher = crypto.createCipheriv('bf-ecb', Buffer.from(password), Buffer.alloc(0));
  cipher.setAutoPadding(false);
  const padLength = (PADDING_LENGTH - (plain.length % PADDING_LENGTH)) % PADDING_LENGTH;
  return Buffer.concat([cipher.update(plain + '\0'.repeat(padLength)), cipher.final()]);
}

function decrypt(password, ciphered) {
  const decipher = crypto.createDecipheriv('bf-ecb', Buffer.from(password), Buffer.alloc(0));
  decipher.setAutoPadding(false);
  return Buffer.concat([decipher.update(Buffer.from(ciphered, 'hex')), decipher.final()]);
}

function seconds() {
  return Date.now() / 1000 | 0;
}

function endpoint(secure, query) {
  return `${secure ? 'https' : 'http'}${ENDPOINT}?${new URLSearchParams(query).toString()}`;
}

async function post(secure, query, body) {
  const response = await fetch(endpoint(secure, query), {
    method: 'POST',
    body: body === null ? undefined : body
  });
  const parsed = JSON.parse(await response.text());
  if (parsed.stat === 'fail') {
    throw new Error(`${parsed.message} [${parsed.code}]`);
  }
  if (parsed.stat !== 'ok') {
    throw new Error('Unknown error');
  }
  return parsed.result;
}

function withCallback(promise, callback) {
  promise.then((result) => callback(null, result), (err) => callback(err));
}

class Anesidora {
  constructor(username, password, partnerInfo) {
    this.username = username;
    this.password = password;
    this.partnerInfo = Object.assign({}, partnerInfo || DEFAULT_PARTNER_INFO, { version: '5' });
    this.authData = null;
  }

  async loginAsync() {
    const partnerBody = Object.assign({}, this.partnerInfo);
    delete partnerBody.decryptPassword;
    delete partnerBody.encryptPassword;

    const partner = await post(true, { method: 'auth.partnerLogin' }, JSON.stringify(partnerBody));
    const syncTime = parseInt(decrypt(this.partnerInfo.decryptPassword, partner.syncTime).toString('utf8', 4, 14), 10);
    const syncTimeOffset = syncTime - seconds();

    const user = await post(true, {
      method: 'auth.userLogin',
      auth_token: partner.partnerAuthToken,
      partner_id: partner.partnerId
    }, encrypt(this.partnerInfo.encryptPassword, JSON.stringify({
      loginType: 'user',
      username: this.username,
      password: this.password,
      partnerAuthToken: partner.partnerAuthToken,
      syncTime: syncTimeOffset + seconds()
    })).toString('hex'));

    this.authData = {
      userAuthToken: user.userAuthToken,
      partnerId: partner.partnerId,
      userId: user.userId,
      syncTimeOffset
    };
  }

  async requestAsync(method, data) {
    if (this.authData == null) {
      throw new Error('Not authenticated with Pandora (call login() before request())');
    }

    const body = Object.assign({}, data, {
      userAuthToken: this.authData.userAuthToken,
      syncTime: this.authData.syncTimeOffset + seconds()
    });
    const encryptedBody = method === 'test.checkLicensing'
      ? null
      : encrypt(this.partnerInfo.encryptPassword, JSON.stringify(body)).toString('hex');

    return post(method === 'station.getPlaylist', {
      method,
      auth_token: this.authData.userAuthToken,
      partner_id: this.authData.partnerId,
      user_id: this.authData.userId
    }, encryptedBody);
  }

  login(callback) {
    withCallback(this.loginAsync(), callback);
  }

  request(method, data, callback) {
    if (typeof data === 'function' && callback == null) {
      callback = data;
      data = {};
    }
    withCallback(this.requestAsync(method, data), callback);
  }
}

module.exports = Anesidora;
