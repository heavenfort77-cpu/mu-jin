// Static hot-code check (studio rule 24). Per-frame and per-event code sits between
// "// @hot" and "// @hot-end" lines. Inside, these fail: object creation, closures,
// template strings, array chains and traversals, spread, name/DOM lookups, DOM reads,
// unchecked DOM writes (use the helpers in src/core/dom.ts), audio-node creation, console.

export const RULES = [
  ['object creation (new)', /\bnew\s+[A-Za-z_$]/],
  ['array or object literal', /(^|[=(,:?]|\breturn)\s*[[{](?!\s*\])/],
  ['empty array literal', /\[\s*\]/],
  ['closure (=>)', /=>/],
  ['function expression', /\bfunction\s*\(/],
  ['template string', /`/],
  ['spread', /\.\.\.[A-Za-z_$([]/],
  ['array chain / traversal', /\.(map|filter|reduce|reduceRight|forEach|flatMap|flat|concat|slice|splice|sort|find|findIndex|some|every|traverse|entries|keys|values)\s*\(/],
  ['Object/JSON helper', /\b(Object\.(keys|values|entries|assign)|JSON\.(parse|stringify)|Array\.from)\s*\(/],
  ['string building', /\.(split|join|toFixed|padStart|replace)\s*\(/],
  ['name lookup', /\b(querySelector(All)?|getElementById|getElementsBy\w+|getObjectByName|getObjectById)\s*\(/],
  ['DOM read', /\b(getBoundingClientRect|getComputedStyle|matchMedia)\s*\(|\.(offset|client|scroll)(Width|Height|Top|Left)\b/],
  ['unchecked DOM write', /\.(textContent|innerHTML|innerText|className|outerHTML)\s*=[^=]|\.style\.[A-Za-z]+\s*=[^=]|\.classList\.(add|remove|toggle)\s*\(|\.setAttribute\s*\(/],
  ['audio-node creation', /\.create(Oscillator|Gain|BufferSource|BiquadFilter|Panner|StereoPanner|Delay|Convolver|DynamicsCompressor|WaveShaper|Analyser|Buffer|ConstantSource|MediaElementSource|ChannelMerger|ChannelSplitter|IIRFilter|PeriodicWave)\s*\(/],
  ['console', /\bconsole\./],
];

function stripLine(line) {
  let s = line.replace(/\/\/.*$/, '');
  s = s.replace(/'(?:[^'\\]|\\.)*'/g, "''").replace(/"(?:[^"\\]|\\.)*"/g, '""');
  return s;
}

// Returns { regions, failures: [{ line, rule, code }] }.
export function checkSource(text) {
  const lines = text.split('\n');
  const failures = [];
  let inHot = false;
  let regions = 0;
  let openAt = 0;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const t = raw.trim();
    if (t === '// @hot') {
      if (inHot) failures.push({ line: i + 1, rule: 'nested @hot', code: t });
      inHot = true;
      openAt = i + 1;
      regions++;
      continue;
    }
    if (t === '// @hot-end') {
      if (!inHot) failures.push({ line: i + 1, rule: '@hot-end without @hot', code: t });
      inHot = false;
      continue;
    }
    if (!inHot || t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) continue;
    const s = stripLine(raw);
    for (const [name, re] of RULES) {
      if (re.test(s)) failures.push({ line: i + 1, rule: name, code: t });
    }
  }
  if (inHot) failures.push({ line: openAt, rule: '@hot not closed', code: '' });
  return { regions, failures };
}
