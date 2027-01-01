import { encode, noise, receive, repair, wrong } from './ldpc.js';
let sent, words, z, count;
onmessage = ({ data }) => {
  if (data.bytes) { sent = data.bytes; count = sent.length / 3; words = encode(sent, count); z = noise(words.length); }
  if (data.fresh) z = noise(words.length);
  if (data.db === undefined) return;
  // The damage is quick to show, the repair takes longer: send them as they are ready
  const raw = receive(words, z, count, data.db);
  postMessage({ raw, rawWrong: wrong(raw, sent, count) });
  const fixed = repair(words, z, count, data.db);
  postMessage({ fixed, fixedWrong: wrong(fixed, sent, count) });
};
