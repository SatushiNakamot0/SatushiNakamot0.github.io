import { encode, noise, transmit, wrong } from './ldpc.js';
let sent, words, z, count;
onmessage = ({ data }) => {
  if (data.bytes) { sent = data.bytes; count = sent.length / 3; words = encode(sent, count); z = noise(words.length); }
  if (data.fresh) z = noise(words.length);
  if (data.db === undefined) return;
  const { raw, fixed } = transmit(words, z, count, data.db);
  postMessage({ db: data.db, raw, fixed, rawWrong: wrong(raw, sent, count), fixedWrong: wrong(fixed, sent, count) });
};
